export type ProductCategory =
  | 'Watches'
  | 'Wallets'
  | 'Card Holders'
  | 'Eyewear'
  | 'Caps'
  | 'Travel Bags'
  | 'Laptop Bags'
  | 'Accessories';

export type VisualMotif =
  | 'watch-field'
  | 'watch-dress'
  | 'wallet-long'
  | 'cardholder-zip'
  | 'cardholder-slim'
  | 'eyewear-wire'
  | 'cap-linen'
  | 'bag-tote'
  | 'bag-folio'
  | 'bag-brief'
  | 'accessory-belt'
  | 'accessory-watch-roll'
  | 'accessory-key'
  | 'accessory-passport';

export type StockStatus = 'In Stock' | 'Limited Run' | 'Out of Stock';

export interface ProductVariant {
  name: string;
  swatchHex: string;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  priceCents: number;
  tagline: string;
  description: string;
  material: string;
  dimensions: string;
  stockStatus: StockStatus;
  featured?: boolean;
  active?: boolean;
  image?: string;
  imagePosition?: string;
  imageScale?: number;
  motif?: VisualMotif;
  baseRating: number;
  baseReviewCount: number;
  variants: ProductVariant[];
  specs: string[];
}

export interface CartItem {
  key: string;
  productId: string;
  productName: string;
  category: ProductCategory;
  variant: string;
  unitPriceCents: number;
  quantity: number;
  image?: string;
  imagePosition?: string;
  motif?: VisualMotif;
}

export interface ReviewRecord {
  id: string;
  productId: string;
  productName: string;
  userId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  orderId: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type OrderStatus =
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type DeliveryMethod = 'standard' | 'express';
export type PaymentMethod = 'cod' | 'card';
export type CurrencyCode = 'PKR' | 'USD';

export interface ShippingSettings {
  currency: CurrencyCode;
  standardFeeCents: number;
  freeShippingThresholdCents: number;
  expressEnabled: boolean;
  expressFeeCents: number;
  updatedAt: Date | null;
}

export interface OrderItemRecord {
  id: string;
  productId: string;
  productName: string;
  category: string;
  variant: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  status: OrderStatus;
  trackingNumber: string;
  shippingFullName: string;
  shippingEmail: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingPostalCode: string;
  shippingCountry: string;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  cardBrand: string;
  cardLast4: string;
  promoCode: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
  itemCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
  items?: OrderItemRecord[];
}

export interface AdminNotification {
  id: string;
  orderId: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  eventType: 'new_order' | 'order_cancelled';
  totalCents: number;
  message: string;
  read: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface UserNotification {
  id: string;
  userId: string;
  orderId: string;
  orderNumber: string;
  status: OrderStatus;
  trackingNumber: string;
  message: string;
  read: boolean;
  createdAt: Date | null;
  updatedAt: Date | null;
}
