import { Product, ProductCategory } from '../types/store';

export const HERO_IMAGE = '/src/assets/images/hero_velure_campaign_1798355576496.jpg';

export const CATEGORIES: ('All' | ProductCategory)[] = [
  'All',
  'Watches',
  'Wallets',
  'Card Holders',
  'Eyewear',
  'Caps',
  'Travel Bags',
  'Laptop Bags',
  'Accessories',
];

export const PRODUCTS: Product[] = [
  {
    id: 'meridian-chrono-40',
    name: 'Meridian Chronograph 40',
    category: 'Watches',
    priceCents: 1850000,
    tagline: 'Brushed 316L steel chronograph with slate dial and sapphire crystal.',
    description:
      'Engineered for quiet precision, the Meridian Chronograph 40 pairs a matte slate sunray dial with dual recessed subdials, applied silver baton indices, and a stitched leather strap equipped with quick-release spring bars.',
    material: '316L Stainless Steel & Leather Strap',
    dimensions: '40 mm case · 10.8 mm thickness · 20 mm lug width',
    stockStatus: 'In Stock',
    featured: true,
    image: '/src/assets/images/product_watch_chronograph_1798355587071.jpg',
    imagePosition: 'center center',
    baseRating: 0,
    baseReviewCount: 0,
    variants: [
      { name: 'Slate / Black Strap', swatchHex: '#2C2F33' },
      { name: 'Slate / Espresso Strap', swatchHex: '#4A3628' },
      { name: 'Brushed Steel Link', swatchHex: '#9FA4AA' },
    ],
    specs: [
      'Domed sapphire crystal with anti-reflective coating',
      '5 ATM water resistance for daily wear',
      'Japanese meca-quartz chronograph movement',
      '1-Year Warranty (First-Copy Watches Only)',
    ],
  },
];
export const EDITORIAL_TESTIMONIALS: any[] = [];
