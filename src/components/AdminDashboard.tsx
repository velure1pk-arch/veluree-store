import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  Edit3,
  Link2,
  MessageSquare,
  Package,
  Plus,
  ShoppingCart,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import {
  AdminNotification,
  CurrencyCode,
  OrderItemRecord,
  OrderRecord,
  OrderStatus,
  Product,
  ProductCategory,
  ProductVariant,
  ReviewRecord,
  ShippingSettings,
  StockStatus,
} from '../types/store';
import { useFirebase } from '../contexts/FirebaseContext';
import { OperationType, db, handleFirestoreError } from '../lib/firebase';
import {
  ADMIN_EMAIL,
  DEFAULT_SHIPPING_SETTINGS,
  VALIDATION_LIMITS,
  compressImageToDataUrl,
  formatCurrency,
  formatDateTime,
  formatShortDate,
  generateSafeId,
  slugifyProductId,
} from '../lib/validation';
import { CATEGORIES, PRODUCTS as DEFAULT_PRODUCTS } from '../data/products';
import { ProductVisual } from './ProductVisual';
import { RatingStars } from './RatingStars';

type AdminTab = 'notifications' | 'orders' | 'products' | 'reviews' | 'shipping';

const PRODUCT_CATEGORIES = CATEGORIES.filter(
  (c): c is ProductCategory => c !== 'All'
);

const ORDER_STATUSES: { value: OrderStatus; label: string }[] = [
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'packed', label: 'Packed' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
];
function openWhatsAppForOrder(
  order: OrderRecord,
  status: OrderStatus,
  trackingNumber: string
) {
  const rawPhone = (order.shippingPhone || '').replace(/\D/g, '');
  if (!rawPhone) return;

  let phone = rawPhone;
  if (phone.startsWith('0')) {
    phone = '92' + phone.slice(1);
  } else if (phone.startsWith('3') && phone.length === 10) {
    phone = '92' + phone;
  }

  const statusLabel =
    ORDER_STATUSES.find((s) => s.value === status)?.label || status;
  const trackingPart = trackingNumber.trim()
    ? ' | Tracking Number: ' + trackingNumber.trim()
    : '';

  const message =
    'Assalam-o-Alaikum ' +
    order.shippingFullName +
    '! Aap ke Veluree order ' +
    order.orderNumber +
    ' ka status update ho gaya hai: ' +
    statusLabel +
    trackingPart +
    '. Kisi bhi sawal ke liye isi chat par reply karein. Shukriya — Veluree (We Value Our Customers)';

  const url = 'https://wa.me/' + phone + '?text=' + encodeURIComponent(message);
  window.open(url, '_blank', 'noopener,noreferrer');
}

const STOCK_STATUSES: StockStatus[] = ['In Stock', 'Limited Run', 'Out of Stock'];

const MATERIAL_OPTIONS = ['Pure Leather', 'Rexin', 'Other / N/A'] as const;
type MaterialOption = (typeof MATERIAL_OPTIONS)[number];

interface ProductFormState {
  id: string;
  isEditing: boolean;
  name: string;
  category: ProductCategory;
  priceDisplay: string;
  tagline: string;
  description: string;
  materialPreset: MaterialOption;
  material: string;
  dimensions: string;
  stockStatus: StockStatus;
  featured: boolean;
  active: boolean;
  image: string;
  specsText: string;
  variants: ProductVariant[];
}

function emptyProductForm(): ProductFormState {
  return {
    id: '',
    isEditing: false,
    name: '',
    category: 'Watches',
    priceDisplay: '100',
    tagline: '',
    description: '',
    materialPreset: 'Other / N/A',
    material: '',
    dimensions: '',
    stockStatus: 'In Stock',
    featured: false,
    active: true,
    image: '',
    specsText: '',
    variants: [{ name: 'Obsidian', swatchHex: '#1C1C1E' }],
  };
}

interface AdminDashboardProps {
  shippingSettings: ShippingSettings;
  onExitAdmin: () => void;
  onCatalogChanged: () => Promise<void>;
}

export function AdminDashboard({
  shippingSettings,
  onExitAdmin,
  onCatalogChanged,
}: AdminDashboardProps) {
  const { user, isAdmin, authReady, authLoading, signInWithGoogle, logOut } =
    useFirebase();
  const [activeTab, setActiveTab] = useState<AdminTab>('notifications');

  // Notifications
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [notifError, setNotifError] = useState<string | null>(null);

  // Orders
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [orderFilterStatus, setOrderFilterStatus] = useState<'all' | OrderStatus>('all');
  const [orderDrafts, setOrderDrafts] = useState<
    Record<string, { status: OrderStatus; trackingNumber: string }>
  >({});
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [orderToast, setOrderToast] = useState<string | null>(null);

  // Products
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormState>(emptyProductForm());
  const [copiedProductId, setCopiedProductId] = useState<string | null>(null);
  const [productSaving, setProductSaving] = useState(false);
  const [productError, setProductError] = useState<string | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  // Reviews
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);

  // Shipping Settings (strictly PKR across Veluree)
  const shipCurrency: CurrencyCode = 'PKR';
  const [shipStandardFee, setShipStandardFee] = useState<string>(
    String(shippingSettings.standardFeeCents / 100)
  );
  const [shipThreshold, setShipThreshold] = useState<string>(
    String(shippingSettings.freeShippingThresholdCents / 100)
  );
  const [shipExpressEnabled, setShipExpressEnabled] = useState<boolean>(
    shippingSettings.expressEnabled
  );
  const [shipExpressFee, setShipExpressFee] = useState<string>(
    String(shippingSettings.expressFeeCents / 100)
  );
  const [shipSaving, setShipSaving] = useState(false);
  const [shipFeedback, setShipFeedback] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    setShipStandardFee(String(shippingSettings.standardFeeCents / 100));
    setShipThreshold(String(shippingSettings.freeShippingThresholdCents / 100));
    setShipExpressEnabled(shippingSettings.expressEnabled);
    setShipExpressFee(String(shippingSettings.expressFeeCents / 100));
  }, [shippingSettings]);

  useEffect(() => {
    if (!orderToast) return;
    const t = window.setTimeout(() => setOrderToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [orderToast]);

  // Real-time admin notifications listener (strictly gated on verified admin)
  useEffect(() => {
    if (!authReady || !isAdmin) return;
    const notifPath = 'adminNotifications';
    const q = query(collection(db, notifPath), limit(50));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: AdminNotification[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            orderId: String(data.orderId || ''),
            orderNumber: String(data.orderNumber || ''),
            userId: String(data.userId || ''),
            customerName: String(data.customerName || 'Customer'),
            eventType: (data.eventType || 'new_order') as AdminNotification['eventType'],
            totalCents: Number(data.totalCents || 0),
            message: String(data.message || ''),
            read: Boolean(data.read),
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : null,
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : null,
          };
        });
        list.sort(
          (a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
        );
        setNotifications(list);
        setNotifError(null);
      },
      (error) => {
        setNotifError('Unable to stream admin notifications.');
        try {
          handleFirestoreError(error, OperationType.LIST, notifPath);
        } catch {
          // Logged
        }
      }
    );
    return unsubscribe;
  }, [authReady, isAdmin]);

  const loadAllOrders = useCallback(async () => {
    if (!isAdmin) return;
    setOrdersLoading(true);
    setOrdersError(null);
    const ordersPath = 'orders';
    try {
      const snap = await getDocs(query(collection(db, ordersPath), limit(100)));
      const list: OrderRecord[] = await Promise.all(
        snap.docs.map(async (d) => {
          const data = d.data();
          let items: OrderItemRecord[] = [];
          try {
            const itemsSnap = await getDocs(
              query(collection(db, `orders/${d.id}/items`), limit(50))
            );
            items = itemsSnap.docs.map((it) => {
              const idata = it.data();
              return {
                id: it.id,
                productId: String(idata.productId || ''),
                productName: String(idata.productName || ''),
                category: String(idata.category || ''),
                variant: String(idata.variant || ''),
                unitPriceCents: Number(idata.unitPriceCents || 0),
                quantity: Number(idata.quantity || 1),
                lineTotalCents: Number(idata.lineTotalCents || 0),
              };
            });
          } catch {
            // Continue showing order header even if subcollection read hits error
          }
          return {
            id: d.id,
            orderNumber: String(data.orderNumber || ''),
            userId: String(data.userId || ''),
            status: (data.status || 'confirmed') as OrderStatus,
            trackingNumber: String(data.trackingNumber || ''),
            shippingFullName: String(data.shippingFullName || ''),
            shippingEmail: String(data.shippingEmail || ''),
            shippingPhone: String(data.shippingPhone || ''),
            shippingAddress: String(data.shippingAddress || ''),
            shippingCity: String(data.shippingCity || ''),
            shippingPostalCode: String(data.shippingPostalCode || ''),
            shippingCountry: String(data.shippingCountry || ''),
            deliveryMethod: (data.deliveryMethod || 'standard') as OrderRecord['deliveryMethod'],
            paymentMethod: (data.paymentMethod || 'cod') as OrderRecord['paymentMethod'],
            cardBrand: String(data.cardBrand || ''),
            cardLast4: String(data.cardLast4 || ''),
            promoCode: String(data.promoCode || ''),
            subtotalCents: Number(data.subtotalCents || 0),
            discountCents: Number(data.discountCents || 0),
            shippingCents: Number(data.shippingCents || 0),
            taxCents: Number(data.taxCents || 0),
            totalCents: Number(data.totalCents || 0),
            itemCount: Number(data.itemCount || 0),
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : null,
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : null,
            items,
          };
        })
      );
      list.sort(
        (a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
      );
      setOrders(list);
      const nextDrafts: Record<string, { status: OrderStatus; trackingNumber: string }> =
        {};
      list.forEach((ord) => {
        nextDrafts[ord.id] = {
          status: ord.status,
          trackingNumber: ord.trackingNumber || '',
        };
      });
      setOrderDrafts(nextDrafts);
    } catch (error) {
      setOrdersError('Unable to load customer orders.');
      try {
        handleFirestoreError(error, OperationType.LIST, ordersPath);
      } catch {
        // Logged
      }
    } finally {
      setOrdersLoading(false);
    }
  }, [isAdmin]);

  const loadAdminProducts = useCallback(async () => {
    if (!isAdmin) return;
    setProductsLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'products'), limit(100)));
      const list: Product[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          name: String(data.name || ''),
          category: (data.category || 'Accessories') as ProductCategory,
          priceCents: Number(data.priceCents || 0),
          tagline: String(data.tagline || ''),
          description: String(data.description || ''),
          material: String(data.material || ''),
          dimensions: String(data.dimensions || ''),
          stockStatus: (data.stockStatus || 'In Stock') as StockStatus,
          featured: Boolean(data.featured),
          active: data.active !== false,
          image: String(data.image || ''),
          imagePosition: String(data.imagePosition || 'center center'),
          imageScale: Number(data.imageScale || 1),
          baseRating: 0,
          baseReviewCount: 0,
          variants: Array.isArray(data.variants) && data.variants.length > 0
            ? data.variants
            : [{ name: 'Obsidian', swatchHex: '#1C1C1E' }],
          specs: Array.isArray(data.specs) ? data.specs : [],
        };
      });
      list.sort((a, b) => a.name.localeCompare(b.name));
      setProducts(list);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'products');
      } catch {
        // Logged
      }
    } finally {
      setProductsLoading(false);
    }
  }, [isAdmin]);

  const loadAdminReviews = useCallback(async () => {
    if (!isAdmin) return;
    setReviewsLoading(true);
    try {
      const snap = await getDocs(query(collection(db, 'reviews'), limit(100)));
      const list: ReviewRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          productId: String(data.productId || ''),
          productName: String(data.productName || ''),
          userId: String(data.userId || ''),
          authorName: String(data.authorName || 'Customer'),
          rating: Number(data.rating || 5),
          title: String(data.title || ''),
          comment: String(data.comment || ''),
          verifiedPurchase: Boolean(data.verifiedPurchase),
          orderId: String(data.orderId || ''),
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : null,
          updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : null,
        };
      });
      list.sort(
        (a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
      );
      setReviews(list);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'reviews');
      } catch {
        // Logged
      }
    } finally {
      setReviewsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!authReady || !isAdmin) return;
    void loadAllOrders();
    void loadAdminProducts();
    void loadAdminReviews();
  }, [authReady, isAdmin, loadAllOrders, loadAdminProducts, loadAdminReviews]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredOrders = useMemo(() => {
    if (orderFilterStatus === 'all') return orders;
    return orders.filter((ord) => ord.status === orderFilterStatus);
  }, [orders, orderFilterStatus]);

  const handleMarkNotificationRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'adminNotifications', notifId), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `adminNotifications/${notifId}`);
    }
  };

  const handleMarkAllRead = async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, 'adminNotifications', n.id), {
          read: true,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'adminNotifications');
    }
  };

  const handleOpenNotificationOrder = (notif: AdminNotification) => {
    if (!notif.read) void handleMarkNotificationRead(notif.id);
    setSelectedOrderId(notif.orderId);
    setOrderFilterStatus('all');
    setActiveTab('orders');
    void loadAllOrders();
  };

  const handleSaveOrderStatus = async (order: OrderRecord) => {
    const draft = orderDrafts[order.id];
    if (!draft) return;
    const cleanTracking = draft.trackingNumber
      .trim()
      .slice(0, VALIDATION_LIMITS.trackingNumber.max);
    setSavingOrderId(order.id);
    try {
      openWhatsAppForOrder(order, draft.status, cleanTracking);

      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        status: draft.status,
        trackingNumber: cleanTracking,
        updatedAt: serverTimestamp(),
      });

      const statusLabel =
        ORDER_STATUSES.find((s) => s.value === draft.status)?.label || draft.status;
      const notifId = generateSafeId('unotif');
      const alertMessage = cleanTracking
        ? `Your order ${order.orderNumber} is now ${statusLabel}. Courier tracking: ${cleanTracking}`
        : `Your order ${order.orderNumber} has been updated to ${statusLabel}.`;

      batch.set(doc(db, 'userNotifications', notifId), {
        userId: order.userId,
        orderId: order.id,
        orderNumber: order.orderNumber,
        status: draft.status,
        trackingNumber: cleanTracking,
        message: alertMessage.slice(0, 280),
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: draft.status,
                trackingNumber: cleanTracking,
                updatedAt: new Date(),
              }
            : o
        )
      );
      setOrderToast(`Updated ${order.orderNumber} to ${statusLabel} & notified shopper.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
    } finally {
      setSavingOrderId(null);
    }
  };

  const handleSeedDefaultCatalog = async () => {
    setSeeding(true);
    setProductError(null);
    try {
      const batch = writeBatch(db);
      DEFAULT_PRODUCTS.slice(0, 16).forEach((item) => {
        batch.set(doc(db, 'products', item.id), {
          name: item.name,
          category: item.category,
          priceCents: item.priceCents,
          tagline: item.tagline,
          description: item.description,
          material: item.material,
          dimensions: item.dimensions,
          stockStatus: item.stockStatus,
          featured: Boolean(item.featured),
          active: true,
          image: item.image || '',
          imagePosition: item.imagePosition || 'center center',
          imageScale: item.imageScale || 1,
          baseRating: 0,
          baseReviewCount: 0,
          variants: item.variants,
          specs: item.specs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      await loadAdminProducts();
      await onCatalogChanged();
      setOrderToast('Starter Veluree catalog imported to Firestore.');
    } catch (error) {
      setProductError('Could not import starter catalog.');
      try {
        handleFirestoreError(error, OperationType.WRITE, 'products');
      } catch {
        // Logged
      }
    } finally {
      setSeeding(false);
    }
  };

  const handleOpenEditProduct = (prod: Product) => {
    setProductError(null);
    setProductForm({
      id: prod.id,
      isEditing: true,
      name: prod.name,
      category: prod.category,
      priceDisplay: String(prod.priceCents / 100),
      tagline: prod.tagline,
      description: prod.description,
      materialPreset:
        prod.material === 'Pure Leather'
          ? 'Pure Leather'
          : prod.material === 'Rexin'
            ? 'Rexin'
            : 'Other / N/A',
      material: prod.material,
      dimensions: prod.dimensions,
      stockStatus: prod.stockStatus,
      featured: Boolean(prod.featured),
      active: prod.active !== false,
      image: prod.image || '',
      specsText: prod.specs.join('\n'),
      variants:
        prod.variants.length > 0
          ? prod.variants
          : [{ name: 'Obsidian', swatchHex: '#1C1C1E' }],
    });
    setProductFormOpen(true);
  };

  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageUploading(true);
    setProductError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setProductForm((prev) => ({ ...prev, image: dataUrl }));
    } catch (err) {
      setProductError(err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      setImageUploading(false);
      e.target.value = '';
    }
  };

  const handleCopyProductLink = async (prod: Product) => {
    const shareUrl = `${window.location.origin}/product/${encodeURIComponent(prod.id)}`;
    let copied = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
        copied = true;
      }
    } catch {
      // Fallback below
    }
    if (!copied) {
      try {
        const textarea = document.createElement('textarea');
        textarea.value = shareUrl;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand('copy');
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedProductId(prod.id);
      setOrderToast(`Copied link for ${prod.name}: ${shareUrl}`);
      window.setTimeout(() => {
        setCopiedProductId((curr) => (curr === prod.id ? null : curr));
      }, 2500);
    } else {
      setProductError(`Could not copy automatically. Link: ${shareUrl}`);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProductError(null);
    const trimmedName = productForm.name.trim();
    const trimmedDesc = productForm.description.trim();
    const priceNumber = Number(productForm.priceDisplay);
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setProductError('Product name must be 2 to 100 characters.');
      return;
    }
    if (!Number.isFinite(priceNumber) || priceNumber <= 0) {
      setProductError('Please enter a valid positive price.');
      return;
    }
    if (trimmedDesc.length < 2) {
      setProductError('Please enter a product description.');
      return;
    }
    const cleanVariants = productForm.variants
      .map((v) => ({
        name: v.name.trim().slice(0, 40),
        swatchHex: /^#[0-9a-fA-F]{6}$/.test(v.swatchHex) ? v.swatchHex : '#1C1C1E',
      }))
      .filter((v) => v.name.length > 0);
    if (cleanVariants.length === 0) {
      setProductError('Please add at least one finish/variant option.');
      return;
    }

    const specs = productForm.specsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 15);

    const productId = productForm.isEditing
      ? productForm.id
      : slugifyProductId(trimmedName);
    const existingProd = products.find((p) => p.id === productId);

    setProductSaving(true);
    try {
      const ref = doc(db, 'products', productId);
      const baseData = {
        name: trimmedName,
        category: productForm.category,
        priceCents: Math.round(priceNumber * 100),
        tagline: productForm.tagline.trim().slice(0, 200),
        description: trimmedDesc.slice(0, 2000),
        material: (
          productForm.materialPreset === 'Other / N/A'
            ? productForm.material.trim() || 'Other / N/A'
            : productForm.materialPreset
        ).slice(0, 140),
        dimensions: productForm.dimensions.trim().slice(0, 140),
        stockStatus: productForm.stockStatus,
        featured: productForm.featured,
        active: productForm.active,
        image: productForm.image.trim(),
        imagePosition: existingProd?.imagePosition || 'center center',
        imageScale: existingProd?.imageScale || 1,
        baseRating: 0,
        baseReviewCount: 0,
        variants: cleanVariants,
        specs,
        updatedAt: serverTimestamp(),
      };

      if (productForm.isEditing) {
        await updateDoc(ref, baseData);
      } else {
        await setDoc(ref, {
          ...baseData,
          createdAt: serverTimestamp(),
        });
      }

      setProductFormOpen(false);
      setProductForm(emptyProductForm());
      await loadAdminProducts();
      await onCatalogChanged();
      setOrderToast(`Saved product "${trimmedName}".`);
    } catch (error) {
      setProductError(
        'Could not save product. Ensure the image URL or uploaded image is compact.'
      );
      try {
        handleFirestoreError(error, OperationType.WRITE, `products/${productId}`);
      } catch {
        // Logged
      }
    } finally {
      setProductSaving(false);
    }
  };

  const handleDeleteProduct = async (productId: string, name: string) => {
    try {
      await deleteDoc(doc(db, 'products', productId));
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      await onCatalogChanged();
      setOrderToast(`Deleted "${name}".`);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `products/${productId}`);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    setDeletingReviewId(reviewId);
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
    } finally {
      setDeletingReviewId(null);
    }
  };

  const handleSaveShippingSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setShipFeedback(null);
    const std = Math.max(0, Math.round(Number(shipStandardFee || 0) * 100));
    const thr = Math.max(0, Math.round(Number(shipThreshold || 0) * 100));
    const exp = Math.max(0, Math.round(Number(shipExpressFee || 0) * 100));

    setShipSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'shipping'), {
        currency: shipCurrency,
        standardFeeCents: Number.isFinite(std) ? std : DEFAULT_SHIPPING_SETTINGS.standardFeeCents,
        freeShippingThresholdCents: Number.isFinite(thr) ? thr : 0,
        expressEnabled: shipExpressEnabled,
        expressFeeCents: Number.isFinite(exp) ? exp : DEFAULT_SHIPPING_SETTINGS.expressFeeCents,
        updatedAt: serverTimestamp(),
      });
      setShipFeedback('Shipping settings saved and live across checkout.');
    } catch (error) {
      setShipFeedback('Failed to update shipping settings.');
      try {
        handleFirestoreError(error, OperationType.WRITE, 'settings/shipping');
      } catch {
        // Logged
      }
    } finally {
      setShipSaving(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] flex items-center justify-center p-6 text-sm text-[var(--color-ink-muted)]">
        Verifying admin access...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen bg-[var(--color-canvas)] flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-[var(--color-hairline)] p-8 space-y-5">
          <div className="space-y-1.5">
            <p className="text-xs text-[var(--color-ink-subtle)] tracking-wide">
              Veluree Management
            </p>
            <h1 className="font-display text-3xl text-[var(--color-ink)]">
              Admin Sign-In Required
            </h1>
            <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
              This portal is restricted to the authorized administrator account ({ADMIN_EMAIL}).
            </p>
          </div>

          {user && !isAdmin && (
            <div className="p-3.5 bg-[var(--color-surface)] border border-[var(--color-hairline)] text-xs text-[#9B2C2C]">
              Signed in as <span className="font-medium">{user.email}</span>, which does not have administrator permission.
            </div>
          )}

          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={authLoading}
              className="w-full py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              {authLoading ? 'Signing in...' : 'Sign in with Google'}
            </button>
            {user && (
              <button
                type="button"
                onClick={() => void logOut()}
                className="w-full py-2.5 border border-[var(--color-hairline)] text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                Sign out
              </button>
            )}
            <button
              type="button"
              onClick={onExitAdmin}
              className="w-full py-2 text-xs text-[var(--color-ink-subtle)] hover:text-[var(--color-ink)] underline underline-offset-4 cursor-pointer"
            >
              Return to storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--color-canvas)] text-[var(--color-ink)]">
      {/* Admin Top Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-[var(--color-hairline)]">
        <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft size={14} />
              Storefront
            </button>
            <span aria-hidden="true" className="text-[var(--color-hairline-strong)]">
              /
            </span>
            <h1 className="font-display text-2xl font-semibold text-[var(--color-ink)] whitespace-nowrap shrink-0">
              Veluree Admin
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label={`Admin notifications (${unreadCount} unread)`}
              className="relative w-10 h-10 flex items-center justify-center border border-[var(--color-hairline)] hover:bg-[var(--color-surface)] cursor-pointer"
            >
              <Bell size={16} />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-semibold leading-none flex items-center justify-center tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            <span className="hidden sm:inline text-xs text-[var(--color-ink-muted)] truncate max-w-[180px]">
              {user.email}
            </span>
            <button
              type="button"
              onClick={() => void logOut()}
              className="text-xs underline underline-offset-4 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer whitespace-nowrap"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-[1320px] mx-auto px-6 py-8">
        {/* Tabs Navigation */}
        <nav
          aria-label="Admin sections"
          className="flex items-center gap-1.5 overflow-x-auto pb-4 mb-8 border-b border-[var(--color-hairline)]"
        >
          {[
            {
              id: 'notifications' as AdminTab,
              label: 'Notifications',
              icon: Bell,
              badge: unreadCount,
            },
            {
              id: 'orders' as AdminTab,
              label: `Orders (${orders.length})`,
              icon: ShoppingCart,
              badge: 0,
            },
            {
              id: 'products' as AdminTab,
              label: `Products (${products.length})`,
              icon: Package,
              badge: 0,
            },
            {
              id: 'reviews' as AdminTab,
              label: `Reviews (${reviews.length})`,
              icon: MessageSquare,
              badge: 0,
            },
            {
              id: 'shipping' as AdminTab,
              label: 'Shipping Settings',
              icon: Truck,
              badge: 0,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[var(--color-ink)] text-white'
                    : 'bg-transparent text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-ink)]'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {orderToast && (
          <div
            role="status"
            className="mb-6 p-3.5 bg-white border border-[var(--color-ink)] text-xs font-medium text-[var(--color-ink)] flex items-center justify-between gap-4"
          >
            <span>{orderToast}</span>
            <button
              type="button"
              onClick={() => setOrderToast(null)}
              className="text-[var(--color-ink-subtle)] hover:text-[var(--color-ink)] cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* TAB 1: REAL-TIME NOTIFICATIONS */}
        {activeTab === 'notifications' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl text-[var(--color-ink)]">
                  Order Notifications
                </h2>
                <p className="text-sm text-[var(--color-ink-muted)] mt-1">
                  Real-time alerts whenever a customer places a new order or cancels prior to shipment.
                </p>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <CheckCheck size={14} />
                  Mark All as Read
                </button>
              )}
            </div>

            {notifError && (
              <p className="text-sm text-[#9B2C2C]">{notifError}</p>
            )}

            {notifications.length === 0 ? (
              <div className="py-16 text-center border border-[var(--color-hairline)] bg-white">
                <p className="text-sm font-medium text-[var(--color-ink)] mb-1">
                  No order notifications yet
                </p>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Incoming customer orders and cancellations will stream here live.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-hairline)] border border-[var(--color-hairline)] bg-white">
                {notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                      notif.read ? 'bg-white' : 'bg-[var(--color-surface)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenNotificationOrder(notif)}
                      className="text-left space-y-1 flex-1 min-w-0 cursor-pointer"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {!notif.read && (
                          <span className="font-semibold text-[#B91C1C]">Unread</span>
                        )}
                        <span className="font-mono font-medium text-[var(--color-ink)]">
                          {notif.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--color-ink-muted)]">
                          {notif.eventType === 'order_cancelled'
                            ? 'Order Cancelled'
                            : 'New Order'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[var(--color-ink-subtle)]">
                          {formatDateTime(notif.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm text-[var(--color-ink)]">
                        {notif.customerName} —{' '}
                        <span className="font-semibold tabular-nums">
                          {formatCurrency(notif.totalCents, shippingSettings.currency)}
                        </span>
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)]">{notif.message}</p>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenNotificationOrder(notif)}
                        className="px-3 py-1.5 text-xs border border-[var(--color-hairline-strong)] bg-white hover:bg-[var(--color-ink)] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Open Order
                      </button>
                      {!notif.read && (
                        <button
                          type="button"
                          onClick={() => void handleMarkNotificationRead(notif.id)}
                          className="inline-flex items-center gap-1 text-xs text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer whitespace-nowrap"
                        >
                          <Check size={13} />
                          Mark as Read
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: ORDERS */}
        {activeTab === 'orders' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl text-[var(--color-ink)]">
                  Customer Orders
                </h2>
                <p className="text-sm text-[var(--color-ink-muted)] mt-1">
                  Update fulfillment status and attach courier tracking numbers. Shoppers receive a live alert automatically.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="Filter orders by status"
                  value={orderFilterStatus}
                  onChange={(e) =>
                    setOrderFilterStatus(e.target.value as 'all' | OrderStatus)
                  }
                  className="px-3 py-2 text-xs bg-white border border-[var(--color-hairline)] min-h-[38px]"
                >
                  <option value="all">All Statuses</option>
                  {ORDER_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void loadAllOrders()}
                  className="px-3 py-2 text-xs border border-[var(--color-hairline)] bg-white hover:bg-[var(--color-surface)] cursor-pointer min-h-[38px]"
                >
                  Refresh
                </button>
              </div>
            </div>

            {ordersError && <p className="text-sm text-[#9B2C2C]">{ordersError}</p>}

            {ordersLoading ? (
              <div className="py-12 text-center text-sm text-[var(--color-ink-muted)]">
                Loading orders...
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="py-16 text-center border border-[var(--color-hairline)] bg-white">
                <p className="text-sm text-[var(--color-ink-muted)]">
                  No orders found for this filter.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {filteredOrders.map((order) => {
                  const draft = orderDrafts[order.id] || {
                    status: order.status,
                    trackingNumber: order.trackingNumber || '',
                  };
                  const highlighted = selectedOrderId === order.id;

                  return (
                    <article
                      key={order.id}
                      className={`bg-white border p-6 space-y-5 ${
                        highlighted
                          ? 'border-[var(--color-ink)] ring-1 ring-[var(--color-ink)]'
                          : 'border-[var(--color-hairline)]'
                      }`}
                    >
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[var(--color-hairline)] pb-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-subtle)]">
                            <span className="font-mono text-sm font-semibold text-[var(--color-ink)]">
                              {order.orderNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDateTime(order.createdAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {order.paymentMethod === 'cod'
                                ? 'Cash on Delivery (COD)'
                                : `Card ···· ${order.cardLast4}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">
                              {order.deliveryMethod} delivery
                            </span>
                          </div>
                          <p className="text-sm font-medium text-[var(--color-ink)]">
                            {order.shippingFullName} · {order.shippingPhone} ·{' '}
                            <span className="font-normal text-[var(--color-ink-muted)]">
                              {order.shippingEmail}
                            </span>
                          </p>
                          <p className="text-xs text-[var(--color-ink-muted)]">
                            {order.shippingAddress}, {order.shippingCity}{' '}
                            {order.shippingPostalCode}, {order.shippingCountry}
                          </p>
                        </div>

                        <div className="text-left lg:text-right shrink-0">
                          <p className="text-lg font-semibold text-[var(--color-ink)] tabular-nums">
                            {formatCurrency(order.totalCents, shippingSettings.currency)}
                          </p>
                          <p className="text-xs text-[var(--color-ink-subtle)] tabular-nums">
                            Subtotal{' '}
                            {formatCurrency(order.subtotalCents, shippingSettings.currency)}{' '}
                            · Delivery{' '}
                            {order.shippingCents === 0
                              ? 'FREE'
                              : formatCurrency(order.shippingCents, shippingSettings.currency)}
                          </p>
                        </div>
                      </div>

                      {order.items && order.items.length > 0 && (
                        <div className="bg-[var(--color-surface)] p-4 space-y-1.5 text-xs">
                          {order.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between gap-4"
                            >
                              <span>
                                <strong className="font-medium text-[var(--color-ink)]">
                                  {item.productName}
                                </strong>{' '}
                                <span className="text-[var(--color-ink-subtle)]">
                                  ({item.variant}) × {item.quantity}
                                </span>
                              </span>
                              <span className="tabular-nums text-[var(--color-ink-muted)]">
                                {formatCurrency(
                                  item.lineTotalCents,
                                  shippingSettings.currency
                                )}
                              </span>
                            </div>
                          ))}
                          {order.discountCents > 0 && (
                            <div className="flex items-center justify-between text-[#2B593F] pt-1.5 border-t border-[var(--color-hairline)]">
                              <span>Promo ({order.promoCode})</span>
                              <span className="tabular-nums">
                                −
                                {formatCurrency(
                                  order.discountCents,
                                  shippingSettings.currency
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-1">
                        <div className="md:col-span-3">
                          <label className="block text-[11px] font-medium text-[var(--color-ink-muted)] mb-1">
                            Order status
                          </label>
                          <select
                            value={draft.status}
                            onChange={(e) =>
                              setOrderDrafts((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...draft,
                                  status: e.target.value as OrderStatus,
                                },
                              }))
                            }
                            className="w-full px-3 py-2 text-sm bg-white border border-[var(--color-hairline)]"
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s.value} value={s.value}>
                                {s.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="md:col-span-6">
                          <label className="block text-[11px] font-medium text-[var(--color-ink-muted)] mb-1">
                            Courier tracking number (optional)
                          </label>
                          <input
                            type="text"
                            maxLength={VALIDATION_LIMITS.trackingNumber.max}
                            value={draft.trackingNumber}
                            onChange={(e) =>
                              setOrderDrafts((prev) => ({
                                ...prev,
                                [order.id]: {
                                  ...draft,
                                  trackingNumber: e.target.value,
                                },
                              }))
                            }
                            placeholder="e.g., TCS-7845120934"
                            className="w-full px-3 py-2 text-sm bg-white border border-[var(--color-hairline)] font-mono"
                          />
                        </div>
                        <div className="md:col-span-3">
                          <button
                            type="button"
                            disabled={savingOrderId === order.id}
                            onClick={() => void handleSaveOrderStatus(order)}
                            className="w-full py-2.5 px-4 bg-[var(--color-ink)] text-white text-xs font-medium hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
                          >
                            {savingOrderId === order.id
                              ? 'Saving...'
                              : 'Update & Notify'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: PRODUCTS */}
        {activeTab === 'products' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-3xl text-[var(--color-ink)]">
                  Product Catalog
                </h2>
                <p className="text-sm text-[var(--color-ink-muted)] mt-1">
                  Add, edit, or delete Veluree products. Paste image URLs or upload photos directly.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {products.length === 0 && (
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={() => void handleSeedDefaultCatalog()}
                    className="px-4 py-2.5 text-xs font-medium border border-[var(--color-ink)] bg-white hover:bg-[var(--color-surface)] cursor-pointer whitespace-nowrap"
                  >
                    {seeding ? 'Importing...' : 'Import Starter Catalog (16)'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setProductError(null);
                    setProductForm(emptyProductForm());
                    setProductFormOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[var(--color-ink)] text-white text-xs font-medium hover:opacity-90 cursor-pointer whitespace-nowrap"
                >
                  <Plus size={14} />
                  Add Product
                </button>
              </div>
            </div>

            {productFormOpen && (
              <form
                onSubmit={(e) => void handleSaveProduct(e)}
                className="bg-white border border-[var(--color-ink)] p-6 md:p-8 space-y-5"
              >
                <div className="flex items-center justify-between border-b border-[var(--color-hairline)] pb-4">
                  <h3 className="text-base font-semibold text-[var(--color-ink)]">
                    {productForm.isEditing ? 'Edit Product' : 'New Product'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setProductFormOpen(false)}
                    className="p-1 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
                  <div className="md:col-span-6">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Product name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={VALIDATION_LIMITS.productName.max}
                      value={productForm.name}
                      onChange={(e) =>
                        setProductForm((prev) => ({ ...prev, name: e.target.value }))
                      }
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)]"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Category
                    </label>
                    <select
                      value={productForm.category}
                      onChange={(e) =>
                        setProductForm((prev) => ({
                          ...prev,
                          category: e.target.value as ProductCategory,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)] bg-white"
                    >
                      {PRODUCT_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Price ({shippingSettings.currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      required
                      value={productForm.priceDisplay}
                      onChange={(e) =>
                        setProductForm((prev) => ({
                          ...prev,
                          priceDisplay: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)] tabular-nums"
                    />
                  </div>

                  <div className="md:col-span-8">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Short tagline
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.productTagline.max}
                      value={productForm.tagline}
                      onChange={(e) =>
                        setProductForm((prev) => ({ ...prev, tagline: e.target.value }))
                      }
                      placeholder="Concise one-line card summary"
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)]"
                    />
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Stock status
                    </label>
                    <select
                      value={productForm.stockStatus}
                      onChange={(e) =>
                        setProductForm((prev) => ({
                          ...prev,
                          stockStatus: e.target.value as StockStatus,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)] bg-white"
                    >
                      {STOCK_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-12">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Full description
                    </label>
                    <textarea
                      rows={3}
                      required
                      maxLength={VALIDATION_LIMITS.productDescription.max}
                      value={productForm.description}
                      onChange={(e) =>
                        setProductForm((prev) => ({
                          ...prev,
                          description: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)]"
                    />
                  </div>

                  <div className="md:col-span-6 space-y-2">
                    <label
                      htmlFor="product-material-select"
                      className="block text-xs font-medium text-[var(--color-ink-muted)]"
                    >
                      Material
                    </label>
                    <select
                      id="product-material-select"
                      value={productForm.materialPreset}
                      onChange={(e) => {
                        const preset = e.target.value as MaterialOption;
                        setProductForm((prev) => ({
                          ...prev,
                          materialPreset: preset,
                          material:
                            preset === 'Other / N/A'
                              ? prev.material === 'Pure Leather' ||
                                prev.material === 'Rexin'
                                ? ''
                                : prev.material
                              : preset,
                        }));
                      }}
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)] bg-white"
                    >
                      {MATERIAL_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {productForm.materialPreset === 'Other / N/A' && (
                      <input
                        type="text"
                        maxLength={VALIDATION_LIMITS.productMaterial.max}
                        value={productForm.material}
                        onChange={(e) =>
                          setProductForm((prev) => ({
                            ...prev,
                            material: e.target.value,
                          }))
                        }
                        placeholder="Optional custom material (e.g., 316L Stainless Steel)"
                        className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)] bg-white"
                      />
                    )}
                  </div>

                  <div className="md:col-span-6">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Dimensions
                    </label>
                    <input
                      type="text"
                      maxLength={VALIDATION_LIMITS.productDimensions.max}
                      value={productForm.dimensions}
                      onChange={(e) =>
                        setProductForm((prev) => ({
                          ...prev,
                          dimensions: e.target.value,
                        }))
                      }
                      placeholder="40 mm case · 10.8 mm thin"
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)]"
                    />
                  </div>

                  {/* Image URL OR Direct Upload with Live Preview */}
                  <div className="md:col-span-8 space-y-3">
                    <label
                      htmlFor="product-image-url"
                      className="block text-xs font-medium text-[var(--color-ink-muted)]"
                    >
                      Product photo — paste image URL or upload directly
                    </label>
                    <input
                      id="product-image-url"
                      type="text"
                      value={productForm.image}
                      onChange={(e) =>
                        setProductForm((prev) => ({ ...prev, image: e.target.value }))
                      }
                      placeholder="https://example.com/photo.jpg"
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)] bg-white"
                    />
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragActive(true);
                      }}
                      onDragLeave={() => setDragActive(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragActive(false);
                        const dropped = e.dataTransfer.files?.[0];
                        if (!dropped) return;
                        setImageUploading(true);
                        setProductError(null);
                        void compressImageToDataUrl(dropped)
                          .then((dataUrl) => {
                            setProductForm((prev) => ({ ...prev, image: dataUrl }));
                          })
                          .catch((err) => {
                            setProductError(
                              err instanceof Error
                                ? err.message
                                : 'Failed to process image.'
                            );
                          })
                          .finally(() => setImageUploading(false));
                      }}
                      className={`p-4 border border-dashed transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        dragActive
                          ? 'border-[var(--color-ink)] bg-[var(--color-surface)]'
                          : 'border-[var(--color-hairline-strong)] bg-[var(--color-canvas)]'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <p className="text-xs font-medium text-[var(--color-ink)]">
                          Upload from phone or computer
                        </p>
                        <p className="text-[11px] text-[var(--color-ink-subtle)]">
                          Auto-resized &amp; compressed (JPG, PNG, WebP) for fast loading.
                        </p>
                      </div>
                      <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium bg-white border border-[var(--color-ink)] text-[var(--color-ink)] hover:bg-[var(--color-ink)] hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0">
                        <Upload size={13} />
                        {imageUploading ? 'Optimizing...' : 'Choose Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleImageFileUpload(e)}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="md:col-span-4 space-y-2">
                    <div className="aspect-[4/3] bg-[var(--color-surface)] border border-[var(--color-hairline)] overflow-hidden">
                      <ProductVisual
                        image={productForm.image || undefined}
                        alt={productForm.name || 'Product preview'}
                        accentHex={productForm.variants[0]?.swatchHex}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--color-ink-subtle)]">
                      <span>
                        {!productForm.image
                          ? 'Live preview (no photo yet)'
                          : productForm.image.startsWith('data:image/')
                            ? `Uploaded · ${Math.round(
                                (productForm.image.length * 0.75) / 1024
                              )} KB`
                            : 'Live preview (URL)'}
                      </span>
                      {productForm.image && (
                        <button
                          type="button"
                          onClick={() =>
                            setProductForm((prev) => ({ ...prev, image: '' }))
                          }
                          className="text-[#9B2C2C] hover:underline cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Finish / Variants */}
                  <div className="md:col-span-12 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                        Finish options
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setProductForm((prev) => ({
                            ...prev,
                            variants: [
                              ...prev.variants,
                              { name: '', swatchHex: '#4A3628' },
                            ],
                          }))
                        }
                        className="text-xs underline underline-offset-4 cursor-pointer"
                      >
                        Add finish
                      </button>
                    </div>
                    <div className="space-y-2">
                      {productForm.variants.map((variant, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="color"
                            aria-label="Swatch color"
                            value={variant.swatchHex}
                            onChange={(e) =>
                              setProductForm((prev) => ({
                                ...prev,
                                variants: prev.variants.map((v, i) =>
                                  i === idx ? { ...v, swatchHex: e.target.value } : v
                                ),
                              }))
                            }
                            className="w-10 h-9 border border-[var(--color-hairline)] p-0.5 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={variant.name}
                            onChange={(e) =>
                              setProductForm((prev) => ({
                                ...prev,
                                variants: prev.variants.map((v, i) =>
                                  i === idx ? { ...v, name: e.target.value } : v
                                ),
                              }))
                            }
                            placeholder="e.g., Espresso Leather"
                            className="flex-1 px-3 py-2 text-sm border border-[var(--color-hairline)]"
                          />
                          {productForm.variants.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setProductForm((prev) => ({
                                  ...prev,
                                  variants: prev.variants.filter((_, i) => i !== idx),
                                }))
                              }
                              aria-label="Remove finish option"
                              className="p-2 text-[var(--color-ink-subtle)] hover:text-[#9B2C2C] cursor-pointer"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="md:col-span-12">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1">
                      Specifications (one per line)
                    </label>
                    <textarea
                      rows={3}
                      value={productForm.specsText}
                      onChange={(e) =>
                        setProductForm((prev) => ({ ...prev, specsText: e.target.value }))
                      }
                      placeholder={'Sapphire crystal\n5 ATM water resistance'}
                      className="w-full px-3 py-2 text-sm border border-[var(--color-hairline)]"
                    />
                  </div>

                  <div className="md:col-span-12 flex flex-wrap gap-6 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={productForm.active}
                        onChange={(e) =>
                          setProductForm((prev) => ({ ...prev, active: e.target.checked }))
                        }
                        className="accent-[var(--color-ink)]"
                      />
                      Visible in public storefront
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={productForm.featured}
                        onChange={(e) =>
                          setProductForm((prev) => ({
                            ...prev,
                            featured: e.target.checked,
                          }))
                        }
                        className="accent-[var(--color-ink)]"
                      />
                      Featured item
                    </label>
                  </div>
                </div>

                {productError && (
                  <p role="alert" className="text-xs text-[#9B2C2C]">
                    {productError}
                  </p>
                )}

                <div className="flex justify-end gap-3 pt-2 border-t border-[var(--color-hairline)]">
                  <button
                    type="button"
                    onClick={() => setProductFormOpen(false)}
                    className="px-4 py-2.5 text-xs border border-[var(--color-hairline)] hover:bg-[var(--color-surface)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={productSaving}
                    className="px-6 py-2.5 text-xs font-medium bg-[var(--color-ink)] text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {productSaving ? 'Saving...' : 'Save Product'}
                  </button>
                </div>
              </form>
            )}

            {productsLoading ? (
              <div className="py-12 text-center text-sm text-[var(--color-ink-muted)]">
                Loading catalog...
              </div>
            ) : products.length === 0 ? (
              <div className="py-12 px-6 text-center border border-[var(--color-hairline)] bg-white space-y-2">
                <p className="text-sm font-medium text-[var(--color-ink)]">
                  No products stored in Firestore yet
                </p>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Click “Import Starter Catalog (16)” to migrate all default Veluree products into your editable database, or add a new product manually.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.map((prod) => (
                  <div
                    key={prod.id}
                    className="bg-white border border-[var(--color-hairline)] flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-[var(--color-surface)] overflow-hidden">
                      <ProductVisual
                        image={prod.image}
                        imagePosition={prod.imagePosition}
                        imageScale={prod.imageScale}
                        alt={prod.name}
                        accentHex={prod.variants[0]?.swatchHex}
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <p className="text-[11px] text-[var(--color-ink-subtle)]">
                          {prod.category} · {prod.stockStatus}
                          {!prod.active ? ' · Hidden' : ''}
                        </p>
                        <h3 className="text-sm font-semibold text-[var(--color-ink)] mt-0.5">
                          {prod.name}
                        </h3>
                        <p className="text-sm tabular-nums text-[var(--color-ink-muted)] mt-1">
                          {formatCurrency(prod.priceCents, shippingSettings.currency)}
                        </p>
                        <p className="text-[11px] font-mono text-[var(--color-ink-subtle)] mt-1 truncate">
                          /product/{prod.id}
                        </p>
                      </div>
                      <div className="space-y-2 pt-3 border-t border-[var(--color-hairline)]">
                        <button
                          type="button"
                          onClick={() => void handleCopyProductLink(prod)}
                          className={`w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium border transition-colors cursor-pointer ${
                            copiedProductId === prod.id
                              ? 'border-[#2B593F] bg-[#F2F7F4] text-[#2B593F]'
                              : 'border-[var(--color-hairline-strong)] bg-white text-[var(--color-ink)] hover:bg-[var(--color-surface)]'
                          }`}
                        >
                          {copiedProductId === prod.id ? (
                            <>
                              <Check size={13} />
                              Link Copied for Ads
                            </>
                          ) : (
                            <>
                              <Link2 size={13} />
                              Copy Product Link
                            </>
                          )}
                        </button>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenEditProduct(prod)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 text-xs border border-[var(--color-hairline-strong)] hover:bg-[var(--color-surface)] cursor-pointer"
                          >
                            <Edit3 size={13} />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteProduct(prod.id, prod.name)}
                            aria-label={`Delete ${prod.name}`}
                            className="px-3 py-2 text-xs border border-[var(--color-hairline)] text-[var(--color-ink-subtle)] hover:text-[#9B2C2C] hover:border-[#9B2C2C] cursor-pointer"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 4: REVIEWS */}
        {activeTab === 'reviews' && (
          <section className="space-y-6">
            <div>
              <h2 className="font-display text-3xl text-[var(--color-ink)]">
                Customer Reviews
              </h2>
              <p className="text-sm text-[var(--color-ink-muted)] mt-1">
                Moderate public product reviews posted by Veluree customers.
              </p>
            </div>

            {reviewsLoading ? (
              <div className="py-12 text-center text-sm text-[var(--color-ink-muted)]">
                Loading reviews...
              </div>
            ) : reviews.length === 0 ? (
              <div className="py-16 text-center border border-[var(--color-hairline)] bg-white text-sm text-[var(--color-ink-muted)]">
                No customer reviews submitted yet.
              </div>
            ) : (
              <div className="divide-y divide-[var(--color-hairline)] border border-[var(--color-hairline)] bg-white">
                {reviews.map((review) => (
                  <div
                    key={review.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-subtle)]">
                        <RatingStars rating={review.rating} size={13} />
                        <span>{review.productName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{review.authorName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatShortDate(review.createdAt)}</span>
                        {review.verifiedPurchase && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--color-bronze)]">
                              Verified Buyer
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                        {review.title}
                      </h3>
                      <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                        {review.comment}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={deletingReviewId === review.id}
                      onClick={() => void handleDeleteReview(review.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--color-hairline)] text-[var(--color-ink-subtle)] hover:text-[#9B2C2C] hover:border-[#9B2C2C] cursor-pointer shrink-0"
                    >
                      <Trash2 size={13} />
                      {deletingReviewId === review.id ? 'Removing...' : 'Delete'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 5: SHIPPING SETTINGS */}
        {activeTab === 'shipping' && (
          <section className="max-w-2xl space-y-6">
            <div>
              <h2 className="font-display text-3xl text-[var(--color-ink)]">
                Shipping Settings
              </h2>
              <p className="text-sm text-[var(--color-ink-muted)] mt-1">
                Configure store currency, standard delivery fee, free-shipping threshold, and express courier option. Changes apply to checkout immediately.
              </p>
            </div>

            <form
              onSubmit={(e) => void handleSaveShippingSettings(e)}
              className="bg-white border border-[var(--color-hairline)] p-6 md:p-8 space-y-5"
            >
              <div className="p-3.5 bg-[var(--color-surface)] border border-[var(--color-hairline)] text-xs text-[var(--color-ink-muted)]">
                Store currency is locked to <span className="font-semibold text-[var(--color-ink)]">PKR (Pakistani Rupees)</span> across the storefront, cart, checkout, receipts, and admin dashboard.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                    Flat standard delivery fee (PKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={shipStandardFee}
                    onChange={(e) => setShipStandardFee(e.target.value)}
                    placeholder="250"
                    className="w-full px-3 py-2.5 text-sm border border-[var(--color-hairline)] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                    Free-shipping threshold (PKR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={shipThreshold}
                    onChange={(e) => setShipThreshold(e.target.value)}
                    placeholder="5000"
                    className="w-full px-3 py-2.5 text-sm border border-[var(--color-hairline)] tabular-nums"
                  />
                  <p className="text-[11px] text-[var(--color-ink-subtle)] mt-1">
                    Set to 0 to disable free shipping.
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-[var(--color-hairline)] space-y-4">
                <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shipExpressEnabled}
                    onChange={(e) => setShipExpressEnabled(e.target.checked)}
                    className="accent-[var(--color-ink)]"
                  />
                  Enable Express Delivery option at checkout
                </label>

                {shipExpressEnabled && (
                  <div className="max-w-xs">
                    <label className="block text-xs font-medium text-[var(--color-ink-muted)] mb-1.5">
                      Express delivery fee (PKR)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={shipExpressFee}
                      onChange={(e) => setShipExpressFee(e.target.value)}
                      placeholder="500"
                      className="w-full px-3 py-2.5 text-sm border border-[var(--color-hairline)] tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div className="bg-[var(--color-surface)] p-4 text-xs text-[var(--color-ink-muted)] space-y-1">
                <p className="font-medium text-[var(--color-ink)]">Checkout Preview</p>
                <p>
                  Standard Delivery:{' '}
                  {Number(shipStandardFee) === 0
                    ? 'FREE'
                    : formatCurrency(Math.round(Number(shipStandardFee || 0) * 100), shipCurrency)}
                  {Number(shipThreshold) > 0 &&
                    ` (FREE on orders over ${formatCurrency(
                      Math.round(Number(shipThreshold || 0) * 100),
                      shipCurrency
                    )})`}
                </p>
                {shipExpressEnabled && (
                  <p>
                    Express Delivery:{' '}
                    {formatCurrency(Math.round(Number(shipExpressFee || 0) * 100), shipCurrency)}
                  </p>
                )}
              </div>

              {shipFeedback && (
                <p role="status" className="text-xs text-[#2B593F]">
                  {shipFeedback}
                </p>
              )}

              <button
                type="submit"
                disabled={shipSaving}
                className="px-6 py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {shipSaving ? 'Saving...' : 'Save Shipping Settings'}
              </button>
            </form>
          </section>
        )}
      </div>
    </div>
  );
}
