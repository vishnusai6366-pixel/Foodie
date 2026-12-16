import type { CityHub } from '../models/restaurant.models';

export const HERO_BANNER_IMAGE = '/src/assets/images/hero_table_spread_1797437960387.jpg';

export const CITY_HUBS: CityHub[] = [
  { id: 'blr', name: 'Bengaluru', country: 'India', countryCode: 'IN', lat: 12.9716, lng: 77.5946 },
  { id: 'hyd', name: 'Hyderabad', country: 'India', countryCode: 'IN', lat: 17.385, lng: 78.4867 },
  { id: 'sfo', name: 'San Francisco', country: 'USA', countryCode: 'US', lat: 37.7749, lng: -122.4194 },
  { id: 'lon', name: 'London', country: 'UK', countryCode: 'GB', lat: 51.5074, lng: -0.1278 },
  { id: 'tyo', name: 'Tokyo', country: 'Japan', countryCode: 'JP', lat: 35.6762, lng: 139.6503 },
  { id: 'dxb', name: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', lat: 25.2048, lng: 55.2708 },
];

export const ALL_CUISINES = [
  'North Indian',
  'South Indian',
  'Indian',
  'Chinese',
  'Japanese',
  'Thai & Southeast',
  'Italian',
  'Mediterranean',
  'Mexican',
  'Seafood & Grill',
  'Cafe & Bakery',
] as const;

export const ALL_DIETARY_TAGS = [
  'Vegetarian',
  'Vegan',
  'Gluten-Free',
  'Halal',
  'High-Protein',
  'Keto',
  'Nut-Free',
  'Dairy-Free',
] as const;
