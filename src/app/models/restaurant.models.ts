export type PriceTier = '$' | '$$' | '$$$' | '$$$$';
export type SpiceLevel = 'mild' | 'medium' | 'bold';

export interface CurrencyProfile {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  locale: string;
  usdMultiplier: number;
  roundTo: number;
  budgetCeilings: Record<PriceTier, number>;
  budgetLabels: Record<PriceTier, string>;
}

export interface DailyDish {
  id: string;
  name: string;
  category: 'Signature' | 'Bowl' | 'Grill' | 'Plant-Based' | 'Chef Special' | 'Dessert' | 'Main';
  price: number;
  originalPrice?: number;
  currencyCode?: string;
  calories?: number | null;
  proteinGrams?: number | null;
  spice: SpiceLevel;
  dietaryTags: string[];
  dietaryClassification?: 'vegetarian' | 'non-vegetarian' | 'vegan' | 'unknown';
  availableToday: boolean;
  description: string;
  photoUrl?: string;
  source?: 'owner' | 'admin' | 'provider';
  updatedAt?: unknown;
}

export interface DimensionScores {
  flavor: number;
  freshness: number;
  value: number;
  speed: number;
  dietaryClarity: number;
}

export interface RestaurantPhoto {
  url: string;
  widthPx?: number;
  heightPx?: number;
  attributions: Array<{ displayName: string; uri?: string }>;
}

export interface GoogleReviewSnippet {
  author: string;
  rating: number;
  text: string;
  relativeTime?: string;
  publishTime?: string;
}

export interface Restaurant {
  id: string;
  name: string;
  cuisine: string;
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  priceTier: PriceTier | null;
  avgPrice: number | null;
  rating: number | null;
  reviewCount: number;
  sentimentScore?: number | null;
  prepMinutes?: number | null;
  spiceLevel?: SpiceLevel;
  dietaryOptions: string[];
  dailyMenu: DailyDish[];
  hasVerifiedMenu?: boolean;
  menuType?: 'daily' | 'regular' | 'unavailable';
  menuSource?: 'owner' | 'admin' | 'provider' | 'none';
  hasVerifiedRating?: boolean;
  dimensionScores?: DimensionScores;
  weeklyTrend?: number[];
  photos?: RestaurantPhoto[];
  imageKey?: string;
  isActive: boolean;
  ownerId: string;
  source?: 'google_places' | 'google_maps_grounding' | 'openstreetmap' | 'firestore';
  countryCode?: string;
  currencyCode?: string;
  currencySymbol?: string;
  priceRangeLabel?: string;
  openNow?: boolean | null;
  openingHours?: string[];
  phoneNumber?: string;
  servesVegetarianFood?: boolean | null;
  goodForGroups?: boolean | null;
  goodForChildren?: boolean | null;
  dineIn?: boolean | null;
  takeout?: boolean | null;
  delivery?: boolean | null;
  routeDistanceMeters?: number | null;
  routeDurationMinutes?: number | null;
  lastFetchedAt?: string;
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
  preferredCurrencyCode?: string;
  modelWeights: ModelWeights;
  feedbackCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MatchFeedbackChoice =
  | 'exact_match'
  | 'liked'
  | 'okay'
  | 'not_my_taste'
  | 'avoid_similar';

export interface ReviewFeedback {
  id?: string;
  restaurantId: string;
  restaurantName: string;
  dishName: string;
  isUserSubmittedDish?: boolean;
  authorUid: string;
  authorName: string;
  rating: number;
  tasteRating?: number;
  portionRating?: number;
  valueRating?: number;
  matchSentiment?: MatchFeedbackChoice;
  helpfulVote: 'up' | 'down';
  comment: string;
  dietaryMatch: string;
  isPublished: boolean;
  createdAt?: unknown;
}

export interface RatingSnapshot {
  id?: string;
  rating: number;
  reviewCount: number;
  recordedAtMs: number;
  source: string;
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
  routeDistanceKm?: number | null;
  etaMinutes: number | null;
  etaSource: 'google_routes' | 'straight_line_estimate';
  matchScore: number;
  topDish: ScoredDish | null;
  rankedDishes: ScoredDish[];
  rank: number;
  matchReasons: string[];
  recommendationSummary: string;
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
  dishName?: string;
  price?: number | null;
  priceLabel?: string;
  dietaryFit: string;
  reason: string;
  verifiedMenuBacked: boolean;
}

export interface AiRecommendationResponse {
  headline: string;
  summary: string;
  picks: AiDishPick[];
  comparisons?: string[];
  limitations?: string;
  diningTip: string;
  generatedAt: string;
  modelUsed: string;
}

export interface AiRestaurantAnalysis {
  overview: string;
  whatCustomersAppreciate: string[];
  commonComplaints: string[];
  recommendedDishes: Array<{ dishName: string; reason: string; priceLabel?: string }>;
  budgetSuitability: string;
  dietaryConsiderations: string;
  serviceAndWaitTime: string;
  suitabilityForUser: string;
  thingsToKnowBeforeVisiting: string[];
  overallRecommendation: string;
  informationSourcesAndLimitations: string;
  generatedAt: string;
  modelUsed: string;
}
