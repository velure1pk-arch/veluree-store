import { CurrencyCode, DeliveryMethod, ShippingSettings } from '../types/store';

export const ADMIN_EMAIL = 'velure1.pk@gmail.com';
export const PROMO_CODE = 'VELUREE10';
export const MAX_IMAGE_DATA_URL_LENGTH = 340000;

export const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  currency: 'PKR',
  standardFeeCents: 25000,
  freeShippingThresholdCents: 500000,
  expressEnabled: true,
  expressFeeCents: 50000,
  updatedAt: null,
};

// Synced verbatim with firebase-blueprint.json & firestore.rules
export const VALIDATION_LIMITS = {
  displayName: { min: 1, max: 80 },
  email: { min: 3, max: 120 },
  authorName: { min: 1, max: 60 },
  reviewTitle: { min: 2, max: 100 },
  reviewComment: { min: 10, max: 1200 },
  shippingFullName: { min: 2, max: 80 },
  shippingEmail: { min: 5, max: 120 },
  shippingPhone: { min: 6, max: 30 },
  shippingAddress: { min: 5, max: 180 },
  shippingCity: { min: 2, max: 80 },
  shippingPostalCode: { min: 2, max: 24 },
  shippingCountry: { min: 2, max: 80 },
  promoCode: { max: 24 },
  trackingNumber: { max: 80 },
  productName: { min: 2, max: 100 },
  productTagline: { max: 200 },
  productDescription: { min: 2, max: 2000 },
  productMaterial: { max: 140 },
  productDimensions: { max: 140 },
} as const;

export const ORDER_NUMBER_PATTERN = /^VLR[E]?-[0-9]{4}-[A-Z0-9]{4,8}$/;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function formatCurrency(cents: number, _currency: CurrencyCode = 'PKR'): string {
  const amount = cents / 100;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `PKR ${formatted}`;
}

export function formatShortDate(date: Date | null): string {
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(date: Date | null): string {
  if (!date) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function computeCheckoutTotals(
  subtotalCents: number,
  appliedPromo: string,
  deliveryMethod: DeliveryMethod,
  settings: ShippingSettings,
  itemCount: number
) {
  const discountCents =
    appliedPromo === PROMO_CODE ? Math.round(subtotalCents * 0.1) : 0;
  const discountedSubtotal = subtotalCents - discountCents;
  const effectiveDelivery: DeliveryMethod =
    deliveryMethod === 'express' && settings.expressEnabled ? 'express' : 'standard';

  const qualifiesFreeStandard =
    settings.freeShippingThresholdCents > 0 &&
    discountedSubtotal >= settings.freeShippingThresholdCents;

  const shippingCents =
    itemCount === 0
      ? 0
      : effectiveDelivery === 'express'
        ? settings.expressFeeCents
        : qualifiesFreeStandard
          ? 0
          : settings.standardFeeCents;

  const taxCents = 0; // Transparent pricing with delivery fee shown separately
  const totalCents = discountedSubtotal + shippingCents + taxCents;
  const amountToFreeShipping =
    settings.freeShippingThresholdCents > 0
      ? Math.max(0, settings.freeShippingThresholdCents - discountedSubtotal)
      : 0;

  return {
    discountCents,
    discountedSubtotal,
    shippingCents,
    taxCents,
    totalCents,
    qualifiesFreeStandard,
    amountToFreeShipping,
    effectiveDelivery,
  };
}

export function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const randomBytes = new Uint8Array(6);
  crypto.getRandomValues(randomBytes);
  for (let i = 0; i < randomBytes.length; i += 1) {
    suffix += alphabet[randomBytes[i] % alphabet.length];
  }
  return `VLRE-${year}-${suffix}`;
}

export function generateSafeId(prefix: string): string {
  const randomBytes = new Uint8Array(8);
  crypto.getRandomValues(randomBytes);
  const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${hex}`;
}

export function slugifyProductId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (base.length >= 3) return base;
  return `veluree-${Math.random().toString(36).slice(2, 8)}`;
}

export function validateShippingForm(input: {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
}): string | null {
  const fullName = input.fullName.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  const address = input.address.trim();
  const city = input.city.trim();
  const postalCode = input.postalCode.trim();
  const country = input.country.trim();

  if (
    fullName.length < VALIDATION_LIMITS.shippingFullName.min ||
    fullName.length > VALIDATION_LIMITS.shippingFullName.max
  ) {
    return 'Please enter your full name (2 to 80 characters).';
  }
  if (!EMAIL_PATTERN.test(email) || email.length > VALIDATION_LIMITS.shippingEmail.max) {
    return 'Please enter a valid email address for your receipt.';
  }
  if (
    phone.length < VALIDATION_LIMITS.shippingPhone.min ||
    phone.length > VALIDATION_LIMITS.shippingPhone.max
  ) {
    return 'Please enter a valid contact phone number.';
  }
  if (
    address.length < VALIDATION_LIMITS.shippingAddress.min ||
    address.length > VALIDATION_LIMITS.shippingAddress.max
  ) {
    return 'Please enter a complete street shipping address.';
  }
  if (
    city.length < VALIDATION_LIMITS.shippingCity.min ||
    city.length > VALIDATION_LIMITS.shippingCity.max
  ) {
    return 'Please enter your city.';
  }
  if (
    postalCode.length < VALIDATION_LIMITS.shippingPostalCode.min ||
    postalCode.length > VALIDATION_LIMITS.shippingPostalCode.max
  ) {
    return 'Please enter a valid postal code.';
  }
  if (
    country.length < VALIDATION_LIMITS.shippingCountry.min ||
    country.length > VALIDATION_LIMITS.shippingCountry.max
  ) {
    return 'Please enter your country.';
  }
  return null;
}

export async function compressImageToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image.'));
      el.src = bitmapUrl;
    });

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas compression unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);

    let quality = 0.82;
    let dataUrl = canvas.toDataURL('image/jpeg', quality);
    while (dataUrl.length > MAX_IMAGE_DATA_URL_LENGTH && quality > 0.35) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL('image/jpeg', quality);
    }

    if (dataUrl.length > MAX_IMAGE_DATA_URL_LENGTH) {
      throw new Error(
        'Image is still too large after compression. Please use a smaller file or paste an image URL.'
      );
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}
