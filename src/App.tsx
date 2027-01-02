import { getAuth } from 'firebase/auth';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ArrowRight, Search, ShoppingBag } from 'lucide-react';
import {
  CATEGORIES,
  EDITORIAL_TESTIMONIALS,
  HERO_IMAGE,
  PRODUCTS as DEFAULT_PRODUCTS,
} from './data/products';
import {
  CartItem,
  DeliveryMethod,
  OrderItemRecord,
  OrderRecord,
  PaymentMethod,
  Product,
  ProductCategory,
  ReviewRecord,
  ShippingSettings,
  StockStatus,
  UserNotification,
} from './types/store';
import { useFirebase } from './contexts/FirebaseContext';
import { OperationType, db, handleFirestoreError } from './lib/firebase';
import {
  DEFAULT_SHIPPING_SETTINGS,
  PROMO_CODE,
  formatCurrency,
  generateSafeId,
} from './lib/validation';
import { ProductVisual } from './components/ProductVisual';
import { RatingStars } from './components/RatingStars';
import { ProductPage } from './components/ProductPage';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { ReviewSection } from './components/ReviewSection';
import { OrdersPanel } from './components/OrdersPanel';
import { ShopperNotificationsBell } from './components/ShopperNotificationsBell';
import { AdminDashboard } from './components/AdminDashboard';

const CART_STORAGE_KEY = 'veluree_cart_v1';

type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'rating';

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.replace(/\/+$/, '');
  return path === '/admin' || window.location.hash === '#/admin';
}

function safePushState(url: string): void {
  try {
    if (typeof window !== 'undefined' && window.history && typeof window.history.pushState === 'function') {
      window.history.pushState({}, '', url);
    }
  } catch {
    // Ignore history API restrictions in sandboxed iframes
  }
}

function parseProductSlugFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const pathname = (window.location.pathname || '').replace(/\/+$/, '');
    const pathMatch = pathname.match(/^\/product\/([^/]+)$/);
    if (pathMatch) {
      try {
        return decodeURIComponent(pathMatch[1]);
      } catch {
        return pathMatch[1];
      }
    }
    const hashMatch = (window.location.hash || '').match(/^#\/product\/([^/?#]+)$/);
    if (hashMatch) {
      try {
        return decodeURIComponent(hashMatch[1]);
      } catch {
        return hashMatch[1];
      }
    }
    const querySlug = new URLSearchParams(window.location.search || '').get('product');
    return querySlug ? querySlug.trim() || null : null;
  } catch {
    return null;
  }
}

const DEFAULT_TITLE = 'Veluree — Watches, Wallets, Eyewear, Caps & Carry';
const DEFAULT_DESCRIPTION =
  'Veluree curates watches, Pure Leather and Rexin wallets and card holders, eyewear, caps, travel bags, and laptop briefs with Cash on Delivery.';

export default function App() {
  const { user, authReady, authError, clearAuthError, signInWithGoogle, logOut } =
    useFirebase();

  const [inAdminRoute, setInAdminRoute] = useState<boolean>(() => isAdminPath());
  const [activeProductId, setActiveProductId] = useState<string | null>(() =>
    parseProductSlugFromLocation()
  );
  const [catalogLoaded, setCatalogLoaded] = useState<boolean>(false);
  const [shippingSettings, setShippingSettings] = useState<ShippingSettings>(
    DEFAULT_SHIPPING_SETTINGS
  );
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(DEFAULT_PRODUCTS);

  const [selectedCategory, setSelectedCategory] = useState<'All' | ProductCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [cartOpen, setCartOpen] = useState(false);
  const [cartOpenStep, setCartOpenStep] = useState<'bag' | 'shipping'>('bag');
  const [bagNotice, setBagNotice] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved =
        localStorage.getItem(CART_STORAGE_KEY) || localStorage.getItem('velure_cart_v1');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is CartItem =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof item.key === 'string' &&
          typeof item.productId === 'string' &&
          typeof item.productName === 'string' &&
          typeof item.unitPriceCents === 'number' &&
          Number.isFinite(item.unitPriceCents) &&
          typeof item.quantity === 'number' &&
          item.quantity > 0
      );
    } catch {
      return [];
    }
  });

  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState<string | null>(null);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  const [userNotifications, setUserNotifications] = useState<UserNotification[]>([]);

  // Listen to browser navigation for hidden /admin and shareable /product/{id} routes
  useEffect(() => {
    const syncRoute = () => {
      setInAdminRoute(isAdminPath());
      setActiveProductId(parseProductSlugFromLocation());
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const exitAdminRoute = () => {
    safePushState('/');
    setInAdminRoute(false);
    setActiveProductId(null);
  };

  const openProductRoute = useCallback((product: Product) => {
    const nextPath = `/product/${encodeURIComponent(product.id)}`;
    if (window.location.pathname !== nextPath) {
      safePushState(nextPath);
    }
    setInAdminRoute(false);
    setActiveProductId(product.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const closeProductRoute = useCallback((scrollToId?: string) => {
    if (window.location.pathname !== '/') {
      safePushState('/');
    }
    setActiveProductId(null);
    if (scrollToId) {
      window.setTimeout(() => {
        const el = document.getElementById(scrollToId);
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  // Real-time Shipping Settings listener (applies immediately without redeploying)
  useEffect(() => {
    const settingsRef = doc(db, 'settings', 'shipping');
    const unsubscribe = onSnapshot(
      settingsRef,
      (snap) => {
        if (!snap.exists()) {
          setShippingSettings(DEFAULT_SHIPPING_SETTINGS);
          return;
        }
        const data = snap.data();
        setShippingSettings({
          currency: 'PKR',
          standardFeeCents: Number(
            data.standardFeeCents ?? DEFAULT_SHIPPING_SETTINGS.standardFeeCents
          ),
          freeShippingThresholdCents: Number(
            data.freeShippingThresholdCents ??
              DEFAULT_SHIPPING_SETTINGS.freeShippingThresholdCents
          ),
          expressEnabled: Boolean(
            data.expressEnabled ?? DEFAULT_SHIPPING_SETTINGS.expressEnabled
          ),
          expressFeeCents: Number(
            data.expressFeeCents ?? DEFAULT_SHIPPING_SETTINGS.expressFeeCents
          ),
          updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : null,
        });
      },
      () => {
        // Keep safe defaults if settings doc is not initialized yet
      }
    );
    return unsubscribe;
  }, []);

  // Load catalog products from Firestore (falls back to bundled starter catalog when empty)
  const loadCatalogProducts = useCallback(async () => {
    try {
      const q = query(
        collection(db, 'products'),
        where('active', '==', true),
        limit(100)
      );
      const snap = await getDocs(q);
      if (snap.empty) {
        setCatalogProducts(DEFAULT_PRODUCTS);
        return;
      }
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
          active: true,
          image: data.image ? String(data.image) : undefined,
          imagePosition: String(data.imagePosition || 'center center'),
          imageScale: Number(data.imageScale || 1),
          baseRating: 0,
          baseReviewCount: 0,
          variants:
            Array.isArray(data.variants) && data.variants.length > 0
              ? data.variants
              : [{ name: 'Standard', swatchHex: '#1C1C1E' }],
          specs: Array.isArray(data.specs) ? data.specs : [],
        };
      });
      setCatalogProducts([
  ...list,
  ...DEFAULT_PRODUCTS.filter((oldItem) => !list.some((newItem) => newItem.id === oldItem.id)),
]);
    } catch {
      setCatalogProducts(DEFAULT_PRODUCTS);
    } finally {
      setCatalogLoaded(true);
    }
  }, []);

  useEffect(() => {
    void loadCatalogProducts();
  }, [loadCatalogProducts]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors silently
    }
  }, [cart]);

  useEffect(() => {
    if (!bagNotice) return;
    const timer = window.setTimeout(() => setBagNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [bagNotice]);

  // Real-time shopper notifications listener
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) {
      setUserNotifications([]);
      return;
    }
    const path = 'userNotifications';
    const q = query(collection(db, path), where('userId', '==', uid), limit(30));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: UserNotification[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            userId: String(data.userId || ''),
            orderId: String(data.orderId || ''),
            orderNumber: String(data.orderNumber || ''),
            status: (data.status || 'confirmed') as OrderRecord['status'],
            trackingNumber: String(data.trackingNumber || ''),
            message: String(data.message || ''),
            read: Boolean(data.read),
            createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : null,
            updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : null,
          };
        });
        list.sort(
          (a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
        );
        setUserNotifications(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Logged
        }
      }
    );
    return unsubscribe;
  }, [authReady, uid]);

  const loadReviews = useCallback(async () => {
    setReviewsLoading(true);
    setReviewsError(null);
    const reviewsPath = 'reviews';
    try {
      const q = query(
        collection(db, reviewsPath),
        where('rating', '>=', 1),
        where('rating', '<=', 5),
        limit(50)
      );
      const snap = await getDocs(q);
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
      setReviewsError('Unable to load community reviews right now.');
      try {
        handleFirestoreError(error, OperationType.LIST, reviewsPath);
      } catch {
        // Logged via handleFirestoreError
      }
    } finally {
      setReviewsLoading(false);
    }
  }, []);

  const loadOrders = useCallback(async (userId: string) => {
    setOrdersLoading(true);
    setOrdersError(null);
    const ordersPath = 'orders';
    try {
      const isAdmin =
        getAuth().currentUser?.email?.toLowerCase() === 'velure1.pk@gmail.com';
      const q = isAdmin
        ? query(collection(db, ordersPath), limit(100))
        : query(
            collection(db, ordersPath),
            where('shippingEmail', '==', getAuth().currentUser?.email?.toLowerCase() || ''),
            limit(30)
          );
      const snap = await getDocs(q);
      const fetched: OrderRecord[] = await Promise.all(
        snap.docs.map(async (d) => {
          const data = d.data();
          const itemsPath = `orders/${d.id}/items`;
          let orderItems: OrderItemRecord[] = [];
          try {
            const itemsSnap = await getDocs(query(collection(db, itemsPath), limit(50)));
            orderItems = itemsSnap.docs.map((itemDoc) => {
              const itemData = itemDoc.data();
              return {
                id: itemDoc.id,
                productId: String(itemData.productId || ''),
                productName: String(itemData.productName || ''),
                category: String(itemData.category || ''),
                variant: String(itemData.variant || ''),
                unitPriceCents: Number(itemData.unitPriceCents || 0),
                quantity: Number(itemData.quantity || 1),
                lineTotalCents: Number(itemData.lineTotalCents || 0),
              };
            });
          } catch (itemError) {
            try {
              handleFirestoreError(itemError, OperationType.LIST, itemsPath);
            } catch {
              // Logged
            }
          }
          const rawStatus = String(data.status || 'confirmed');
          const normalizedStatus = (
            rawStatus === 'preparing' ? 'packed' : rawStatus
          ) as OrderRecord['status'];
          return {
            id: d.id,
            orderNumber: String(data.orderNumber || ''),
            userId: String(data.userId || ''),
            status: normalizedStatus,
            trackingNumber: String(data.trackingNumber || ''),
            shippingFullName: String(data.shippingFullName || ''),
            shippingEmail: String(data.shippingEmail || ''),
            shippingPhone: String(data.shippingPhone || ''),
            shippingAddress: String(data.shippingAddress || ''),
            shippingCity: String(data.shippingCity || ''),
            shippingPostalCode: String(data.shippingPostalCode || ''),
            shippingCountry: String(data.shippingCountry || ''),
            deliveryMethod: (data.deliveryMethod || 'standard') as DeliveryMethod,
            paymentMethod: (data.paymentMethod || 'cod') as PaymentMethod,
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
            items: orderItems,
          };
        })
      );
      fetched.sort(
        (a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
      );
      setOrders(fetched);
    } catch (error) {
      setOrdersError('Unable to load your order history right now.');
      try {
        handleFirestoreError(error, OperationType.LIST, ordersPath);
      } catch {
        // Logged
      }
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    if (!authReady) return;
    if (user) {
      void loadOrders(user.uid);
    } else {
      setOrders([]);
      setOrdersError(null);
    }
  }, [authReady, user, loadOrders]);

  const handleMarkUserNotifRead = async (notifId: string) => {
    try {
      await updateDoc(doc(db, 'userNotifications', notifId), {
        read: true,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `userNotifications/${notifId}`);
    }
  };

  const handleMarkAllUserNotifsRead = async () => {
    const unread = userNotifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    try {
      const batch = writeBatch(db);
      unread.forEach((n) => {
        batch.update(doc(db, 'userNotifications', n.id), {
          read: true,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'userNotifications');
    }
  };

  const handleAddToCart = (product: Product, variant: string, quantity = 1) => {
    if (product.stockStatus === 'Out of Stock') return;
    const key = `${product.id}::${variant}`;
    setCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key
            ? { ...item, quantity: Math.min(20, item.quantity + quantity) }
            : item
        );
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          productName: product.name,
          category: product.category,
          variant,
          unitPriceCents: product.priceCents,
          quantity,
          image: product.image,
          imagePosition: product.imagePosition,
          motif: product.motif,
        },
      ];
    });
    setBagNotice(`Added ${product.name} to bag`);
  };

  const handleBuyNow = (product: Product, variant: string, quantity = 1) => {
    if (product.stockStatus === 'Out of Stock') return;
    handleAddToCart(product, variant, quantity);
    setBagNotice(null);
    setCartOpenStep('shipping');
    setCartOpen(true);
  };

  const handleUpdateQty = (key: string, quantity: number) => {
    setCart((prev) =>
      prev.map((item) => (item.key === key ? { ...item, quantity } : item))
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleSubmitReview = async (payload: {
    productId: string;
    productName: string;
    authorName: string;
    rating: number;
    title: string;
    comment: string;
    verifiedPurchase: boolean;
    orderId: string;
  }) => {
    if (!user) throw new Error('Authentication required');
    const reviewId = generateSafeId('rev');
    const reviewPath = `reviews/${reviewId}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'reviews', reviewId), {
        productId: payload.productId,
        productName: payload.productName,
        userId: user.uid,
        authorName: payload.authorName,
        rating: payload.rating,
        title: payload.title,
        comment: payload.comment,
        verifiedPurchase: payload.verifiedPurchase,
        orderId: payload.verifiedPurchase ? payload.orderId : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await loadReviews();
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, reviewPath);
    }
  };

  const handleDeleteReview = async (reviewId: string) => {
    const reviewPath = `reviews/${reviewId}`;
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      setReviews((prev) => prev.filter((r) => r.id !== reviewId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, reviewPath);
    }
  };

  const handlePlaceOrder = async (payload: {
    orderId: string;
    orderNumber: string;
    shippingFullName: string;
    shippingEmail: string;
    shippingPhone: string;
    shippingAddress: string;
    shippingCity: string;
    shippingPostalCode: string;
    shippingCountry: string;
    deliveryMethod: DeliveryMethod;
    paymentMethod: 'cod';
    cardBrand: '';
    cardLast4: '';
    promoCode: string;
    subtotalCents: number;
    discountCents: number;
    shippingCents: number;
    taxCents: number;
    totalCents: number;
    items: CartItem[];
  }): Promise<OrderRecord> => {
    const orderPath = `orders/${payload.orderId}`;
    const itemCount = payload.items.reduce((sum, item) => sum + item.quantity, 0);

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', payload.orderId), {
        orderNumber: payload.orderNumber,
        userId: user?.uid || 'guest',
        status: 'confirmed',
        trackingNumber: '',
        shippingFullName: payload.shippingFullName,
        shippingEmail: payload.shippingEmail,
        shippingPhone: payload.shippingPhone,
        shippingAddress: payload.shippingAddress,
        shippingCity: payload.shippingCity,
        shippingPostalCode: payload.shippingPostalCode,
        shippingCountry: payload.shippingCountry,
        deliveryMethod: payload.deliveryMethod,
        paymentMethod: 'cod',
        cardBrand: '',
        cardLast4: '',
        promoCode: payload.promoCode,
        subtotalCents: payload.subtotalCents,
        discountCents: payload.discountCents,
        shippingCents: payload.shippingCents,
        taxCents: payload.taxCents,
        totalCents: payload.totalCents,
        itemCount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const localItems: OrderItemRecord[] = [];
      payload.items.forEach((item, index) => {
        const itemId = `item-${index + 1}-${item.productId.slice(0, 12)}`;
        const lineTotalCents = item.unitPriceCents * item.quantity;
        batch.set(doc(db, 'orders', payload.orderId, 'items', itemId), {
          productId: item.productId,
          productName: item.productName,
          category: item.category,
          variant: item.variant,
          unitPriceCents: item.unitPriceCents,
          quantity: item.quantity,
          lineTotalCents,
        });
        localItems.push({
          id: itemId,
          productId: item.productId,
          productName: item.productName,
          category: item.category,
          variant: item.variant,
          unitPriceCents: item.unitPriceCents,
          quantity: item.quantity,
          lineTotalCents,
        });
      });

      // Emit real-time admin notification atomically with the new order
      const notifId = generateSafeId('anotif');
      batch.set(doc(db, 'adminNotifications', notifId), {
        orderId: payload.orderId,
        orderNumber: payload.orderNumber,
       userId: user?.uid || 'guest',
        customerName: payload.shippingFullName,
        eventType: 'new_order',
        totalCents: payload.totalCents,
        message: `New Cash on Delivery order placed (${itemCount} ${
          itemCount === 1 ? 'item' : 'items'
        }) to ${payload.shippingCity}.`.slice(0, 240),
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();

      const createdRecord: OrderRecord = {
        id: payload.orderId,
        orderNumber: payload.orderNumber,
        userId: user?.uid || 'guest',
        status: 'confirmed',
        trackingNumber: '',
        shippingFullName: payload.shippingFullName,
        shippingEmail: payload.shippingEmail,
        shippingPhone: payload.shippingPhone,
        shippingAddress: payload.shippingAddress,
        shippingCity: payload.shippingCity,
        shippingPostalCode: payload.shippingPostalCode,
        shippingCountry: payload.shippingCountry,
        deliveryMethod: payload.deliveryMethod,
        paymentMethod: 'cod',
        cardBrand: '',
        cardLast4: '',
        promoCode: payload.promoCode,
        subtotalCents: payload.subtotalCents,
        discountCents: payload.discountCents,
        shippingCents: payload.shippingCents,
        taxCents: payload.taxCents,
        totalCents: payload.totalCents,
        itemCount,
        createdAt: new Date(),
        updatedAt: new Date(),
        items: localItems,
      };

      setOrders((prev) => [createdRecord, ...prev]);
      return createdRecord;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, orderPath);
    }
  };
const handleDeliverOrder = async (order: OrderRecord) => {
    if (!user) return;
    const isAdmin =
      getAuth().currentUser?.email?.toLowerCase() === 'velure1.pk@gmail.com';
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'delivered',
        updatedAt: serverTimestamp(),
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status: 'delivered' } : o))
      );
    } catch (error) {
   handleFirestoreError(error, OperationType.WRITE, 'orders/' + order.id);
    }
  };
  const handleCancelOrder = async (order: OrderRecord) => {
    if (!user) return;
    const orderPath = `orders/${order.id}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.id), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      });
      const notifId = generateSafeId('anotif');
      batch.set(doc(db, 'adminNotifications', notifId), {
        orderId: order.id,
        orderNumber: order.orderNumber,
       userId: user?.uid || 'guest',
        customerName: order.shippingFullName,
        eventType: 'order_cancelled',
        totalCents: order.totalCents,
        message: `Customer cancelled order ${order.orderNumber} prior to shipment.`.slice(
          0,
          240
        ),
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setOrders((prev) =>
        prev.map((ord) =>
          ord.id === order.id
            ? { ...ord, status: 'cancelled', updatedAt: new Date() }
            : ord
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, orderPath);
    }
  };

  const productRatingsMap = useMemo(() => {
    const map = new Map<string, { avg: number; count: number }>();
    for (const product of catalogProducts) {
      const pReviews = reviews.filter((r) => r.productId === product.id);
      if (pReviews.length > 0) {
        const avg = pReviews.reduce((sum, r) => sum + r.rating, 0) / pReviews.length;
        map.set(product.id, { avg, count: pReviews.length });
      }
    }
    return map;
  }, [catalogProducts, reviews]);

  const storeRatingSummary = useMemo(() => {
    if (reviews.length === 0) return { avg: 0, count: 0 };
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return { avg: sum / reviews.length, count: reviews.length };
  }, [reviews]);

  const filteredProducts = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    const list = catalogProducts.filter((product) => {
      if (selectedCategory !== 'All' && product.category !== selectedCategory) {
        return false;
      }
      if (!needle) return true;
      return (
        product.name.toLowerCase().includes(needle) ||
        product.category.toLowerCase().includes(needle) ||
        product.material.toLowerCase().includes(needle) ||
        product.tagline.toLowerCase().includes(needle)
      );
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.priceCents - b.priceCents);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.priceCents - a.priceCents);
    }
    if (sortBy === 'rating') {
      return [...list].sort((a, b) => {
        const ra = productRatingsMap.get(a.id)?.avg ?? -1;
        const rb = productRatingsMap.get(b.id)?.avg ?? -1;
        return rb - ra;
      });
    }
    return list;
  }, [catalogProducts, selectedCategory, searchQuery, sortBy, productRatingsMap]);

  const activeProduct = useMemo(() => {
    if (!activeProductId) return null;
    return catalogProducts.find((p) => p.id === activeProductId) || null;
  }, [activeProductId, catalogProducts]);

  // Sync browser tab title & description for shareable product URLs
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const descMeta = document.querySelector('meta[name="description"]');
    if (activeProduct) {
      document.title = `${activeProduct.name} — Veluree`;
      if (descMeta) {
        descMeta.setAttribute(
          'content',
          activeProduct.tagline || activeProduct.description.slice(0, 155)
        );
      }
    } else if (!inAdminRoute) {
      document.title = DEFAULT_TITLE;
      if (descMeta) {
        descMeta.setAttribute('content', DEFAULT_DESCRIPTION);
      }
    }
  }, [activeProduct, inAdminRoute]);

  const bagCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const currency = shippingSettings.currency;

  const scrollToSection = (id: string) => {
    if (activeProductId) {
      closeProductRoute(id);
      return;
    }
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  // Hidden /admin dashboard (never linked from public storefront)
  if (inAdminRoute) {
    return (
      <AdminDashboard
        shippingSettings={shippingSettings}
        onExitAdmin={exitAdminRoute}
        onCatalogChanged={loadCatalogProducts}
      />
    );
  }

  const freeShippingText =
    shippingSettings.freeShippingThresholdCents > 0
      ? `Free Over ${formatCurrency(
          shippingSettings.freeShippingThresholdCents,
          currency
        )}`
      : 'Cash on Delivery';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-canvas)] text-[var(--color-ink)]">
      {/* Top Bar Contract: Zone 1 Brand — Zone 2 4 Nav Links — Zone 3 Bag (+ shopper bell when signed in) */}
      <div className="bg-[var(--color-ink)] text-white text-xs sm:text-sm text-center py-2 px-4">
        Shop Visit krny k liye ya dekhny k liye Scroll down kr k Website k end par Jayen
      </div>
      <header className="sticky top-0 z-40 bg-[var(--color-canvas)]/95 backdrop-blur-sm border-b border-[var(--color-hairline)]">
        <div className="max-w-[1280px] mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              if (activeProductId) {
                e.preventDefault();
                closeProductRoute();
              }
            }}
            className="font-display text-2xl font-semibold tracking-tight text-[var(--color-ink)] whitespace-nowrap shrink-0"
          >
            Veluree
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-8 text-sm text-[var(--color-ink-muted)]"
          >
            <a
              href="/#collection"
              onClick={(e) => {
                if (activeProductId) {
                  e.preventDefault();
                  closeProductRoute('collection');
                }
              }}
              className="hover:text-[var(--color-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Collection
            </a>
            <a
              href="/#reviews"
              onClick={(e) => {
                if (activeProductId) {
                  e.preventDefault();
                  closeProductRoute('reviews');
                }
              }}
              className="hover:text-[var(--color-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Reviews
            </a>
            <a
              href="/#craft"
              onClick={(e) => {
                if (activeProductId) {
                  e.preventDefault();
                  closeProductRoute('craft');
                }
              }}
              className="hover:text-[var(--color-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Craft
            </a>
            <a
              href="/#orders"
              onClick={(e) => {
                if (activeProductId) {
                  e.preventDefault();
                  closeProductRoute('orders');
                }
              }}
              className="hover:text-[var(--color-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Orders
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
          href="/#orders"
          onClick={(e) => {
            if (activeProductId) {
              e.preventDefault();
              closeProductRoute('orders');
            }
          }}
          className="md:hidden text-xs font-medium text-[var(--color-ink)] underline underline-offset-4 whitespace-nowrap shrink-0"
        >
          Orders
        </a>
            {user && (
              <ShopperNotificationsBell
                notifications={userNotifications}
                onMarkRead={handleMarkUserNotifRead}
                onMarkAllRead={handleMarkAllUserNotifsRead}
                onOpenOrders={() => scrollToSection('orders')}
              />
            )}
            <button
              type="button"
              onClick={() => {
                setCartOpenStep('bag');
                setCartOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--color-ink)] text-white text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <ShoppingBag size={14} />
              <span className="tabular-nums">Bag ({bagCount})</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {authError && (
          <div className="max-w-[1280px] mx-auto px-6 md:px-10 pt-4">
            <div className="flex items-center justify-between gap-4 p-3 bg-[var(--color-surface)] border border-[var(--color-hairline)] text-xs text-[#9B2C2C]">
              <span>{authError}</span>
              <button
                type="button"
                onClick={clearAuthError}
                className="underline cursor-pointer shrink-0"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {activeProductId ? (
          activeProduct ? (
            <ProductPage
              product={activeProduct}
              allProducts={catalogProducts}
              currency={currency}
              reviews={reviews}
              orders={orders}
              reviewsLoading={reviewsLoading}
              reviewsError={reviewsError}
              onBack={() => closeProductRoute('collection')}
              onSelectProduct={openProductRoute}
              onAddToCart={handleAddToCart}
              onBuyNow={handleBuyNow}
              onSubmitReview={handleSubmitReview}
              onDeleteReview={handleDeleteReview}
            />
          ) : !catalogLoaded ? (
            <div className="max-w-[1280px] mx-auto px-6 md:px-10 py-28 text-center">
              <p className="text-sm text-[var(--color-ink-muted)]">
                Loading product...
              </p>
            </div>
          ) : (
            <div className="max-w-[1280px] mx-auto px-6 md:px-10 py-24 text-center space-y-5">
              <h1 className="font-display text-4xl text-[var(--color-ink)]">
                Product not found
              </h1>
              <p className="text-sm text-[var(--color-ink-muted)] max-w-md mx-auto">
                This item may have been removed or the link may be outdated. Browse our full collection to discover available pieces.
              </p>
              <button
                type="button"
                onClick={() => closeProductRoute('collection')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                Explore Veluree Collection
              </button>
            </div>
          )
        ) : (
        <>
        {/* Section 1: Asymmetric Editorial Hero */}
        <section className="max-w-[1280px] mx-auto px-6 md:px-10 pt-8 pb-10 md:pt-12 md:pb-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between py-4 lg:py-8">
              <div className="space-y-6">
                <p className="text-xs text-[var(--color-ink-subtle)] tracking-wide">
                  Timepieces · Wallets · Optical · Carry
                </p>
                <h1 className="font-display text-[clamp(2.6rem,4.4vw,4.1rem)] leading-[1.06] text-[var(--color-ink)] text-balance">
                  Objects engineered for the daily carry.
                </h1>
                <p className="text-xs uppercase tracking-[0.18em] text-[var(--color-bronze)] font-medium">
                  We Value Our Customers
                </p>
                <p className="text-base text-[var(--color-ink-muted)] leading-relaxed max-w-md">
                  Architectural watches, Pure Leather and Rexin wallets and card holders, polarized eyewear, brushed caps, and structured travel bags from Veluree — built for quiet everyday reliability.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-6 pt-8">
                <button
                  type="button"
                  onClick={() => scrollToSection('collection')}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--color-ink)] text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap min-h-[44px]"
                >
                  Explore Collection
                  <ArrowRight size={15} />
                </button>
                <a
                  href="#craft"
                  className="text-sm text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-ink-muted)] transition-colors whitespace-nowrap"
                >
                  View Materials
                </a>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="relative w-full h-full min-h-[300px] lg:min-h-[460px] aspect-[16/9] lg:aspect-auto bg-[var(--color-surface)] overflow-hidden">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Veluree weekender bag, mechanical chronograph watch, espresso leather wallet, and obsidian sunglasses arranged on architectural limestone plinths"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover object-center lg:h-full"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-12 text-center bg-[var(--color-surface)]">
                    <p className="font-display text-3xl text-[var(--color-ink)]">
                      Veluree Carry Collection
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-10 pt-6 border-t border-[var(--color-hairline)]">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                1-Year Warranty (First-Copy Watches Only)
              </p>
              <p className="text-xs text-[var(--color-ink-subtle)]">
                Other categories do not include the 1-year warranty
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Pure Leather &amp; Rexin
              </p>
              <p className="text-xs text-[var(--color-ink-subtle)]">
                Available across wallets &amp; card holders
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[var(--color-ink)] tabular-nums">
                {freeShippingText}
              </p>
              <p className="text-xs text-[var(--color-ink-subtle)]">
                Cash on Delivery · 7-Day Return Policy
              </p>
            </div>
            <div className="space-y-1">
              {storeRatingSummary.count > 0 ? (
                <>
                  <p className="text-sm font-semibold text-[var(--color-ink)] tabular-nums">
                    {storeRatingSummary.avg.toFixed(1)} / 5 Average
                  </p>
                  <p className="text-xs text-[var(--color-ink-subtle)]">
                    Based on {storeRatingSummary.count} customer{' '}
                    {storeRatingSummary.count === 1 ? 'review' : 'reviews'}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-[var(--color-ink)]">
                    Nationwide Delivery
                  </p>
                  <p className="text-xs text-[var(--color-ink-subtle)]">
                    Dispatched across Pakistan with order tracking
                  </p>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: Interactive Collection Catalog */}
        <section
          id="collection"
          className="max-w-[1280px] mx-auto px-6 md:px-10 py-14 md:py-20 border-t border-[var(--color-hairline)]"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
            <div>
              <p className="text-xs text-[var(--color-ink-subtle)] tracking-wide mb-2">
                Complete Catalog
              </p>
              <h2 className="font-display text-4xl text-[var(--color-ink)]">
                The Collection
              </h2>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-ink-subtle)] pointer-events-none"
                />
                <input
                  type="search"
                  aria-label="Search products"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search watches, bags, eyewear..."
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[var(--color-hairline)] text-[var(--color-ink)] min-h-[40px]"
                />
              </div>
              <select
                aria-label="Sort products"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="px-3 py-2 text-sm bg-white border border-[var(--color-hairline)] text-[var(--color-ink)] min-h-[40px]"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating">Highest Rated</option>
              </select>
            </div>
          </div>

          <div
            className="flex items-center gap-1.5 overflow-x-auto pb-4 mb-8 border-b border-[var(--color-hairline)]"
            role="tablist"
            aria-label="Filter collection by category"
          >
            {CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedCategory(category)}
                  className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[40px] ${
                    active
                      ? 'bg-[var(--color-ink)] text-white'
                      : 'bg-transparent text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          {filteredProducts.length === 0 ? (
            <div className="py-16 text-center border border-[var(--color-hairline)] bg-white">
              <p className="text-base font-medium text-[var(--color-ink)] mb-2">
                No pieces matched your search
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="text-sm underline underline-offset-4 text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
              {filteredProducts.map((product) => {
                const stats = productRatingsMap.get(product.id);
                const outOfStock = product.stockStatus === 'Out of Stock';
                return (
                  <article
                    key={product.id}
                    className="group flex flex-col h-full transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => openProductRoute(product)}
                      className="text-left block w-full aspect-[4/3] bg-[var(--color-surface)] overflow-hidden cursor-pointer mb-4"
                      aria-label={`View details for ${product.name}`}
                    >
                      <ProductVisual
                        image={product.image}
                        imagePosition={product.imagePosition}
                        imageScale={product.imageScale}
                        motif={product.motif}
                        alt={product.name}
                        accentHex={product.variants[0]?.swatchHex}
                      />
                    </button>

                    <div className="flex flex-col flex-1 justify-between">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-ink-subtle)]">
                          <span>
                            {product.category}
                            {product.stockStatus !== 'In Stock' && (
                              <>
                                <span aria-hidden="true"> · </span>
                                <span
                                  className={
                                    outOfStock
                                      ? 'text-[#9B2C2C]'
                                      : 'text-[var(--color-bronze)]'
                                  }
                                >
                                  {product.stockStatus}
                                </span>
                              </>
                            )}
                          </span>
                          {stats && stats.count > 0 && (
                            <RatingStars rating={stats.avg} size={12} showValue />
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => openProductRoute(product)}
                          className="text-left text-base font-semibold text-[var(--color-ink)] hover:underline underline-offset-4 cursor-pointer"
                        >
                          {product.name}
                        </button>
                        <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed line-clamp-2">
                          {product.tagline}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-4 pt-4 mt-4 border-t border-[var(--color-hairline)]">
                        <span className="text-[15px] font-medium text-[var(--color-ink)] tabular-nums">
                          {formatCurrency(product.priceCents, currency)}
                        </span>
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() =>
                            handleAddToCart(
                              product,
                              product.variants[0]?.name || 'Standard',
                              1
                            )
                          }
                          className="text-xs font-medium text-[var(--color-ink)] border border-[var(--color-hairline-strong)] px-3.5 py-2 hover:bg-[var(--color-ink)] hover:text-white hover:border-[var(--color-ink)] disabled:opacity-45 disabled:hover:bg-transparent disabled:hover:text-[var(--color-ink)] transition-colors cursor-pointer whitespace-nowrap min-h-[36px]"
                        >
                          {outOfStock ? 'Out of Stock' : 'Add to Bag'}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 3: Craftsmanship & Attributable Client Proof */}
        <section
          id="craft"
          className="bg-[var(--color-surface)] border-t border-b border-[var(--color-hairline)]"
        >
          <div className="max-w-[1280px] mx-auto px-6 md:px-10 py-16 md:py-24 space-y-16">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
              <div className="space-y-2.5">
                <p className="text-xs text-[var(--color-ink-subtle)] tabular-nums">
                  01. Horology &amp; Warranty
                </p>
                <h3 className="font-display text-2xl text-[var(--color-ink)]">
                  316L Steel &amp; Sapphire
                </h3>
                <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                  Every Veluree timepiece pairs brushed stainless steel housings with sapphire glass and comes with a 1-Year Warranty (First-Copy Watches Only). Other categories do not include the 1-year warranty.
                </p>
              </div>
              <div className="space-y-2.5">
                <p className="text-xs text-[var(--color-ink-subtle)] tabular-nums">
                  02. Wallets &amp; Card Holders
                </p>
                <h3 className="font-display text-2xl text-[var(--color-ink)]">
                  Pure Leather &amp; Rexin
                </h3>
                <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                  Our wallets and card holders are offered in two clearly labeled materials — Pure Leather and Rexin — tailored for slim everyday carry and lasting daily use.
                </p>
              </div>
              <div className="space-y-2.5">
                <p className="text-xs text-[var(--color-ink-subtle)] tabular-nums">
                  03. Optical, Caps &amp; Returns
                </p>
                <h3 className="font-display text-2xl text-[var(--color-ink)]">
                  7-Day Return Policy
                </h3>
                <p className="text-sm text-[var(--color-ink-muted)] leading-relaxed">
                  Sunglasses feature UV400 polarized lenses and caps use breathable twill. All eligible orders are covered by our 7-Day Return Policy — items may be returned within 7 days of delivery in unused condition.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-10 pt-12 border-t border-[var(--color-hairline-strong)]/60">
              {EDITORIAL_TESTIMONIALS.map((item) => (
                <figure key={item.id} className="space-y-4">
                  <blockquote className="text-sm text-[var(--color-ink)] leading-relaxed">
                    “{item.quote}”
                  </blockquote>
                  <figcaption className="text-xs text-[var(--color-ink-subtle)] space-y-0.5">
                    <div className="font-medium text-[var(--color-ink)]">
                      {item.author}
                    </div>
                    <div>
                      {item.role} · {item.city} · {item.productName}
                    </div>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* Section 4: Live Customer Reviews */}
        <section
          id="reviews"
          className="max-w-[1280px] mx-auto px-6 md:px-10 py-16 md:py-24"
        >
          <ReviewSection
            products={catalogProducts}
            reviews={reviews}
            orders={orders}
            loading={reviewsLoading}
            error={reviewsError}
            onSubmitReview={handleSubmitReview}
            onDeleteReview={handleDeleteReview}
          />
        </section>

        {/* Section 5: Private Account & Order History */}
        <section
          id="orders"
          className="max-w-[1280px] mx-auto px-6 md:px-10 py-16 md:py-20 border-t border-[var(--color-hairline)]"
        >
          <OrdersPanel
            orders={orders}
            currency={currency}
            loading={ordersLoading}
            error={ordersError}
            onCancelOrder={handleCancelOrder}
            onDeliverOrder={handleDeliverOrder}
          />
        </section>
        </>
        )}
      </main>

      {/* Quiet Editorial Footer — zero links to /admin */}
      <footer className="border-t border-[var(--color-hairline)] bg-[var(--color-surface)]">
        <div className="max-w-[1280px] mx-auto px-6 md:px-10 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5 space-y-3">
            <div className="space-y-1">
              <span className="block font-display text-2xl font-semibold text-[var(--color-ink)]">
                Veluree
              </span>
              <span className="block text-[11px] uppercase tracking-[0.18em] text-[var(--color-bronze)] font-medium">
                We Value Our Customers
              </span>
            </div>
            <p className="text-sm text-[var(--color-ink-muted)] max-w-sm leading-relaxed">
              Modern watches, Pure Leather and Rexin wallets and card holders, eyewear, caps, travel duffles, and laptop briefs engineered for quiet everyday reliability.
            </p>
            <p className="text-xs text-[var(--color-ink-subtle)] max-w-sm leading-relaxed pt-1">
              1-Year Warranty (First-Copy Watches Only) — wallets, card holders, eyewear, caps, bags, and accessories do not include the 1-year warranty. 7-Day Return Policy (unused condition within 7 days of delivery).
            </p>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--color-ink)]">
              Categories
            </h3>
            <ul className="grid grid-cols-2 gap-2 text-sm text-[var(--color-ink-muted)]">
              {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                <li key={cat}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat);
                      scrollToSection('collection');
                    }}
                    className="hover:text-[var(--color-ink)] transition-colors cursor-pointer"
                  >
                    {cat}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold text-[var(--color-ink)]">
              Account &amp; Care
            </h3>
            <ul className="space-y-2 text-sm text-[var(--color-ink-muted)]">
              <li>
                <a
                  href="/#orders"
                  onClick={(e) => {
                    if (activeProductId) {
                      e.preventDefault();
                      closeProductRoute('orders');
                    }
                  }}
                  className="hover:text-[var(--color-ink)] transition-colors"
                >
                  Order History
                </a>
              </li>
              <li>
                <a
                  href="/#reviews"
                  onClick={(e) => {
                    if (activeProductId) {
                      e.preventDefault();
                      closeProductRoute('reviews');
                    }
                  }}
                  className="hover:text-[var(--color-ink)] transition-colors"
                >
                  Customer Reviews
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpenStep('bag');
                    setCartOpen(true);
                  }}
                  className="hover:text-[var(--color-ink)] transition-colors cursor-pointer"
                >
                  Shopping Bag ({bagCount})
                </button>
              </li>
              <li>
                {user ? (
                  <button
                    type="button"
                    onClick={() => void logOut()}
                    className="hover:text-[var(--color-ink)] transition-colors cursor-pointer"
                  >
                    Sign out ({user.displayName || user.email})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="hover:text-[var(--color-ink)] transition-colors cursor-pointer"
                  >
                    Sign in with Google
                  </button>
                )}
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-[var(--color-hairline)]">
          <div className="max-w-[1280px] mx-auto px-6 md:px-10 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--color-ink-subtle)]">
            <span>© {new Date().getFullYear()} Veluree. All rights reserved.</span>
            <span>Use code {PROMO_CODE} at checkout for 10% off your first order.</span>
          </div>
        </div>
     {/* Visit Our Store Section */}
<section id="visit-store" className="py-16 px-4 max-w-6xl mx-auto">
  <div className="text-center mb-10">
    <h2 className="text-3xl font-bold tracking-tight mb-2">Visit Our Physical Store</h2>
    <p className="text-gray-500">
      Trusted physical store — feel free to visit us in person for genuine quality & service.
    </p>
  </div>

  {/* 4 Photos Gallery */}
  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
    <div className="overflow-hidden rounded-xl shadow-md">
      <img
        src="/shop-front-1.jpeg"
        alt="Veluree Store Front View 1"
        className="w-full h-56 object-cover hover:scale-105 transition-transform duration-300"
      />
    </div>
    <div className="overflow-hidden rounded-xl shadow-md">
      <img
        src="/shop-front-2.jpeg"
        alt="Veluree Store Front View 2"
        className="w-full h-56 object-cover hover:scale-105 transition-transform duration-300"
      />
    </div>
    <div className="overflow-hidden rounded-xl shadow-md">
      <img
        src="/shop-interior-1.jpeg"
        alt="Veluree Store Interior 1"
        className="w-full h-56 object-cover hover:scale-105 transition-transform duration-300"
      />
    </div>
    <div className="overflow-hidden rounded-xl shadow-md">
      <img
        src="/shop-interior-2.jpeg"
        alt="Veluree Store Interior 2"
        className="w-full h-56 object-cover hover:scale-105 transition-transform duration-300"
      />
    </div>
  </div>

  {/* Store Info & Google Maps Button */}
  <div className="bg-zinc-900 text-white rounded-2xl p-6 md:p-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-lg">
    <div className="space-y-2 text-center md:text-left">
      <h3 className="text-xl font-semibold">Veluree Store — Dinga</h3>
      <p className="text-gray-300">📍 Qenchi Morr, Dinga, District Gujrat.</p>
      <p className="text-gray-300">🕒 Timings: 09:00 AM - 09:00 PM</p>
    </div>

    <a
      href="https://maps.app.goo.gl/eozg1Ri1H7NELCgA7"
      target="_blank"
      rel="noopener noreferrer"
      className="bg-white text-black font-semibold px-6 py-3 rounded-lg hover:bg-gray-200 transition-colors whitespace-nowrap"
    >
      Get Directions →
    </a>
  </div>
</section>
      </footer>

      {bagNotice && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 bg-[var(--color-ink)] text-white text-xs font-medium shadow-lg flex items-center gap-4 whitespace-nowrap"
        >
          <span>{bagNotice}</span>
          <button
            type="button"
            onClick={() => {
              setBagNotice(null);
              setCartOpenStep('bag');
              setCartOpen(true);
            }}
            className="underline underline-offset-4 cursor-pointer"
          >
            View Bag
          </button>
        </div>
      )}

      <CartCheckoutDrawer
        open={cartOpen}
        openToStep={cartOpenStep}
        items={cart}
        shippingSettings={shippingSettings}
        onClose={() => {
          setCartOpen(false);
          setCartOpenStep('bag');
        }}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCart([])}
        onPlaceOrder={handlePlaceOrder}
        onViewOrders={() => scrollToSection('orders')}
      />
    </div>
  );
}
