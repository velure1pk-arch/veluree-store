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
    id: 'rolex-oyster-perpetual-grey',
    name: 'Rolex Oyster Perpetual (Standard Copy)',
    category: 'Watches',
    priceCents: 250000,
    tagline: 'Classic grey dial with a durable stainless steel strap.',
    description:
      'Timeless everyday elegance featuring a sleek grey dial paired with a solid stainless steel strap. Crafted for daily wear with a clean, understated finish.',
    material: 'Stainless Steel Strap',
    dimensions: 'Standard Fit',
    stockStatus: 'In Stock',
    featured: true,
    image: '/watch-1.jpeg',
    imagePosition: 'center center',
    baseRating: 0,
    baseReviewCount: 0,
    variants: [
      { name: 'Grey Dial / Stainless Steel', swatchHex: '#7A7F85' },
    ],
    specs: [
      'Classic grey dial',
      'Durable stainless steel strap',
      'Everyday standard copy build',
    ],
  },
];

export const EDITORIAL_TESTIMONIALS: any[] = [];
