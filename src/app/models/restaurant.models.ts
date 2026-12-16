export type PriceTier = '$' | '$$' | '$$$' | '$$$$';
export type SpiceLevel = 'mild' | 'medium' | 'bold';

export interface CurrencyProfile {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  usdMultiplier: number;
  roundTo: number;
  budgetCeilings: Record<PriceTier, number>;
  budgetLabels: Record<PriceTier, string>;
}

export interface DailyDish {
  id: string;
  name: string;
  category: 'Signature' | 'Bowl' | 'Grill' | 'Plant-Based' | 'Chef Special' | 'Dessert';
  price: number;
  calories: number;
  proteinGrams: number;
  spice: SpiceLevel;
  dietaryTags: string[];
  availableToday: boolean;
  description: string;
}

export interface DimensionScores {
  flavor: number;
  freshness: number;
  value: number;
  speed: number;
  dietaryClarity: number;
}

export interface GoogleReviewSnippet {
  author: string;
  rating: number;
  text: string;
  relativeTime?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  cuisine: string;
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  priceTier: PriceTier;
  avgPrice: number;
  rating: number;
  reviewCount: number;
  sentimentScore: number;
  prepMinutes: number;
  spiceLevel: SpiceLevel;
  dietaryOptions: string[];
  dailyMenu: DailyDish[];
  dimensionScores: DimensionScores;
  weeklyTrend: number[];
  imageKey: string;
  isActive: boolean;
  ownerId: string;
  source?: 'google_places' | 'google_maps_grounding' | 'openstreetmap' | 'firestore';
  countryCode?: string;
  currencyCode?: string;
  currencySymbol?: string;
  priceRangeLabel?: string;
  openNow?: boolean | null;
  googleMapsUri?: string;
  websiteUri?: string;
  editorialSummary?: string;
  googleReviews?: GoogleReviewSnippet[];
  menuUpdatedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ModelWeights {
  cuisineWeight: number;
  dietaryWeight: number;
  distanceWeight: number;
  ratingWeight: number;
  valueWeight: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  preferredCuisines: string[];
  dietaryTags: string[];
  budgetTier: PriceTier;
  spiceTolerance: SpiceLevel;
  modelWeights: ModelWeights;
  feedbackCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewFeedback {
  id?: string;
  restaurantId: string;
  restaurantName: string;
  dishName: string;
  authorUid: string;
  authorName: string;
  rating: number;
  helpfulVote: 'up' | 'down';
  comment: string;
  dietaryMatch: string;
  isPublished: boolean;
  createdAt?: unknown;
}

export interface ReviewBatch {
  id?: string;
  batchIndex: number;
  reviewCount: number;
  avgRating: number;
  topCuisines: Array<{ cuisine: string; count: number; avgRating: number }>;
  sampleReviews: Array<{
    restaurantName: string;
    dishName: string;
    rating: number;
    comment: string;
    dietaryTag: string;
  }>;
  isArchived: boolean;
  migratedByUid: string;
  createdAt?: unknown;
}

export interface ScoredDish {
  dish: DailyDish;
  score: number;
  matchReasons: string[];
}

export interface ScoredRestaurant {
  restaurant: Restaurant;
  distanceKm: number;
  distanceMeters: number;
  etaMinutes: number;
  matchScore: number;
  topDish: ScoredDish;
  rankedDishes: ScoredDish[];
  rank: number;
  matchReasons: string[];
}

export interface CityHub {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  lat: number;
  lng: number;
}

export interface AiDishPick {
  restaurantId: string;
  restaurantName: string;
  dishName: string;
  price: number;
  dietaryFit: string;
  reason: string;
}

export interface AiRecommendationResponse {
  headline: string;
  summary: string;
  picks: AiDishPick[];
  diningTip: string;
  modelUsed?: string;
  groundedSources?: Array<{ name?: string; url: string }>;
}

export interface AiRestaurantAnalysis {
  executiveSummary: string;
  standoutDish: string;
  dietaryAssessment: string;
  sentimentDrivers: string[];
  valueVerdict: string;
  modelUsed?: string;
  groundedSources?: Array<{ name?: string; url: string }>;
}
