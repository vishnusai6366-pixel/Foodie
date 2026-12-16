import type {
  CityHub,
  DailyDish,
  PriceTier,
  Restaurant,
  ReviewBatch,
  SpiceLevel,
} from '../models/restaurant.models';

export const IMAGE_ASSET_MAP: Record<string, string> = {
  hero_table: '/src/assets/images/hero_table_spread_1797437960387.jpg',
  indian_artisan: '/src/assets/images/cuisine_indian_artisan_1797437960590.jpg',
  asian_ramen: '/src/assets/images/cuisine_asian_ramen_1797437961776.jpg',
  mediterranean_bowl: '/src/assets/images/cuisine_mediterranean_bowl_1797437961489.jpg',
};

export const CITY_HUBS: CityHub[] = [
  { id: 'blr', name: 'Bengaluru', country: 'India', countryCode: 'IN', lat: 12.9716, lng: 77.5946 },
  { id: 'hyd', name: 'Hyderabad', country: 'India', countryCode: 'IN', lat: 17.385, lng: 78.4867 },
  { id: 'sfo', name: 'San Francisco', country: 'USA', countryCode: 'US', lat: 37.7749, lng: -122.4194 },
  { id: 'lon', name: 'London', country: 'UK', countryCode: 'GB', lat: 51.5074, lng: -0.1278 },
];

export const ALL_CUISINES = [
  'North Indian',
  'South Indian',
  'Mediterranean',
  'Japanese',
  'Italian',
  'Coastal Grill',
  'Thai & Southeast',
  'Modern Bakery',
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

const NEIGHBORHOODS_BY_HUB: Record<string, string[]> = {
  blr: ['Indiranagar', 'Koramangala', 'MG Road', 'Jayanagar', 'Sadashivanagar', 'Lavelle Road', 'HSR Layout'],
  hyd: ['Jubilee Hills', 'Banjara Hills', 'Gachibowli', 'Madhapur', 'Film Nagar', 'Begumpet', 'Somajiguda'],
  sfo: ['Mission District', 'Hayes Valley', 'North Beach', 'SoMa', 'Pacific Heights', 'Castro', 'Embarcadero'],
  lon: ['Soho', 'Covent Garden', 'Marylebone', 'Shoreditch', 'Borough Market', 'Chelsea', 'Fitzrovia'],
};

const STREETS_BY_HUB: Record<string, string[]> = {
  blr: ['100 Feet Road', '12th Main Road', 'Church Street', 'Residency Road', '80 Feet Road', '27th Main', 'Kasturba Road'],
  hyd: ['Road No. 36', 'Road No. 12', 'Kavuri Hills Rd', 'ISB Road', 'Panjagutta Cross', 'Sardar Patel Rd', 'Necklace Rd'],
  sfo: ['Valencia St', 'Hayes St', 'Columbus Ave', 'Folsom St', 'Fillmore St', 'Market St', 'Polk St'],
  lon: ['King St', 'Wardour St', 'Chiltern St', 'Redchurch St', 'Stoney St', 'Kings Rd', 'Charlotte St'],
};

const RESTAURANT_PREFIXES = [
  'Saffron', 'Olive', 'Copper', 'Terrace', 'Verdant', 'Hearth', 'Banyan', 'Juniper',
  'Coriander', 'Cedar', 'Basil', 'Tamarind', 'Amber', 'Meadow', 'Orchard', 'Solstice',
  'Atelier', 'Harbor', 'Citrus', 'Stoneware', 'Cinnamon', 'Fennel', 'Lotus', 'Sage',
  'Cardamom', 'Pebble', 'Linen', 'Fig',
];

const RESTAURANT_SUFFIXES = [
  'Kitchen', 'Table', 'Bistro', 'Cantina', 'Roastery', 'Pantry', 'Brasserie',
  'House', 'Larder', 'Grill', 'Dining Room', 'Eatery', 'Canteen', 'Pavilion',
];

export const DISH_TEMPLATES: Record<string, Array<{ name: string; category: DailyDish['category']; basePrice: number; calories: number; protein: number; spice: SpiceLevel; dietary: string[]; desc: string }>> = {
  'North Indian': [
    { name: 'Charred Saffron Paneer Tikka Bowl', category: 'Bowl', basePrice: 15, calories: 540, protein: 28, spice: 'medium', dietary: ['Vegetarian', 'Gluten-Free', 'High-Protein'], desc: 'Tandoor-roasted cottage cheese over aged basmati and spiced tomato reduction.' },
    { name: 'Slow-Simmered Butter Chicken & Garlic Naan', category: 'Signature', basePrice: 18, calories: 720, protein: 38, spice: 'mild', dietary: ['Halal', 'High-Protein', 'Nut-Free'], desc: 'Heirloom tomato fenugreek gravy finished with cultured butter and blistered flatbread.' },
    { name: 'Smoked Dal Makhani & Jeera Quinoa', category: 'Plant-Based', basePrice: 14, calories: 480, protein: 21, spice: 'mild', dietary: ['Vegetarian', 'Gluten-Free', 'Nut-Free'], desc: '24-hour black lentils simmered with ginger juliennes and toasted cumin quinoa.' },
    { name: 'Peppercorn Lamb Seekh Platter', category: 'Grill', basePrice: 21, calories: 610, protein: 42, spice: 'bold', dietary: ['Halal', 'Gluten-Free', 'Keto', 'High-Protein'], desc: 'Hand-minced spiced lamb skewers with mint-coriander chutney and pickled shallots.' },
    { name: 'Cardamom Pistachio Kulfi Tart', category: 'Dessert', basePrice: 9, calories: 310, protein: 7, spice: 'mild', dietary: ['Vegetarian', 'Gluten-Free'], desc: 'Chilled saffron milk custard with crushed roasted pistachios and rose petals.' },
  ],
  'South Indian': [
    { name: 'Crispy Ghee Roast Masala Dosa', category: 'Signature', basePrice: 12, calories: 460, protein: 14, spice: 'medium', dietary: ['Vegetarian', 'Gluten-Free', 'Nut-Free'], desc: 'Fermented rice-lentil crepe folded with spiced potato masala and three house chutneys.' },
    { name: 'Malabar Coconut Pepper Fish Curry', category: 'Signature', basePrice: 19, calories: 530, protein: 36, spice: 'bold', dietary: ['Gluten-Free', 'Dairy-Free', 'High-Protein'], desc: 'Wild-caught snapper simmered in roasted curry leaves, kokum, and fresh coconut milk.' },
    { name: 'Millet Pongal & Roasted Cashew Bowl', category: 'Bowl', basePrice: 13, calories: 440, protein: 16, spice: 'mild', dietary: ['Vegetarian', 'Gluten-Free'], desc: 'Warm foxtail millet and moong dal tempered with black pepper and curry leaves.' },
    { name: 'Chettinad Spiced Cauliflower Roast', category: 'Plant-Based', basePrice: 14, calories: 390, protein: 12, spice: 'bold', dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free'], desc: 'Crisp florets tossed in star anise, fennel, and stone-ground red chili masala.' },
    { name: 'Filter Coffee Panna Cotta', category: 'Dessert', basePrice: 8, calories: 280, protein: 6, spice: 'mild', dietary: ['Vegetarian', 'Gluten-Free', 'Nut-Free'], desc: 'Chikmagalur chicory espresso cream set with organic jaggery caramel.' },
  ],
  Mediterranean: [
    { name: 'Grilled Halloumi & Pomegranate Harvest Bowl', category: 'Bowl', basePrice: 16, calories: 520, protein: 26, spice: 'mild', dietary: ['Vegetarian', 'Gluten-Free', 'High-Protein', 'Nut-Free'], desc: 'Seared Cypriot cheese, roasted heirloom carrots, quinoa, avocado, and herb tahini.' },
    { name: 'Sumac Herb Chicken Souvlaki Plate', category: 'Grill', basePrice: 18, calories: 590, protein: 44, spice: 'medium', dietary: ['Halal', 'High-Protein', 'Dairy-Free'], desc: 'Char-grilled lemon oregano chicken skewers with tzatziki, warm pita, and cucumber.' },
    { name: 'Crispy Falafel & Whipped Hummus Mezze', category: 'Plant-Based', basePrice: 14, calories: 490, protein: 19, spice: 'mild', dietary: ['Vegan', 'Vegetarian', 'Dairy-Free', 'Nut-Free'], desc: 'Herb-packed chickpea fritters with smoky tahini, pickled turnips, and olive oil.' },
    { name: 'Wild Salmon & Fennel Citrus Salad', category: 'Chef Special', basePrice: 22, calories: 510, protein: 39, spice: 'mild', dietary: ['Gluten-Free', 'Keto', 'Dairy-Free', 'High-Protein'], desc: 'Pan-seared salmon fillet over shaved fennel, blood orange, and caper vinaigrette.' },
    { name: 'Olive Oil Lemon Blossom Cake', category: 'Dessert', basePrice: 9, calories: 320, protein: 6, spice: 'mild', dietary: ['Vegetarian', 'Dairy-Free'], desc: 'Tender citrus sponge glazed with wildflower honey and toasted almonds.' },
  ],
  Japanese: [
    { name: '18-Hour Tonkotsu & Soft Egg Ramen', category: 'Signature', basePrice: 17, calories: 640, protein: 34, spice: 'mild', dietary: ['High-Protein', 'Nut-Free'], desc: 'Silky pork bone broth, charred chashu, marinated ajitama egg, and springy noodles.' },
    { name: 'Chef Selection 8-Piece Nigiri Platter', category: 'Chef Special', basePrice: 24, calories: 470, protein: 36, spice: 'mild', dietary: ['Dairy-Free', 'High-Protein', 'Nut-Free'], desc: 'Sustainably sourced salmon, yellowtail, and tuna over seasoned Koshihikari rice.' },
    { name: 'Miso Glazed Eggplant & Tofu Donburi', category: 'Plant-Based', basePrice: 15, calories: 450, protein: 20, spice: 'mild', dietary: ['Vegan', 'Vegetarian', 'Dairy-Free', 'Nut-Free'], desc: 'Caramelized white miso nasu, crispy silken tofu, sesame greens, and steamed rice.' },
    { name: 'Spicy Yuzu Tuna Crispy Rice', category: 'Signature', basePrice: 16, calories: 410, protein: 24, spice: 'bold', dietary: ['Gluten-Free', 'Dairy-Free', 'Nut-Free'], desc: 'Seared rice cakes topped with hand-chopped tuna, serrano, and yuzu kosho.' },
    { name: 'Matcha Black Sesame Mille-Crepe', category: 'Dessert', basePrice: 10, calories: 290, protein: 6, spice: 'mild', dietary: ['Vegetarian', 'Nut-Free'], desc: 'Delicate layered crepes with Uji matcha cream and toasted sesame.' },
  ],
  Italian: [
    { name: 'Wood-Fired Burrata & Rosemary Flatbread', category: 'Signature', basePrice: 17, calories: 620, protein: 24, spice: 'mild', dietary: ['Vegetarian', 'Nut-Free'], desc: '48-hour sourdough crust topped with creamy pugliese burrata, sea salt, and thyme.' },
    { name: 'Hand-Cut Mushroom & Truffle Tagliatelle', category: 'Chef Special', basePrice: 20, calories: 580, protein: 20, spice: 'mild', dietary: ['Vegetarian', 'Nut-Free'], desc: 'Fresh egg ribbon pasta tossed with roasted cremini mushrooms, basil, and aged parmigiano.' },
    { name: 'Herb-Crusted Chicken Milanese & Arugula', category: 'Grill', basePrice: 19, calories: 560, protein: 41, spice: 'mild', dietary: ['High-Protein', 'Nut-Free'], desc: 'Crisp free-range chicken cutlet with shaved fennel, cherry tomato, and lemon oil.' },
    { name: 'Zucchini Ribbon & Basil Pesto Bowl', category: 'Plant-Based', basePrice: 15, calories: 380, protein: 14, spice: 'mild', dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Keto', 'Dairy-Free'], desc: 'Spiralized zucchini, blistered heirloom tomatoes, white beans, and sunflower pesto.' },
    { name: 'Espresso Mascarpone Tiramisu', category: 'Dessert', basePrice: 10, calories: 340, protein: 7, spice: 'mild', dietary: ['Vegetarian', 'Nut-Free'], desc: 'Savoiardi soaked in dark roast espresso with whipped mascarpone and cocoa.' },
  ],
  'Coastal Grill': [
    { name: 'Chargrilled Lime Cilantro Sea Bass', category: 'Grill', basePrice: 23, calories: 490, protein: 44, spice: 'medium', dietary: ['Gluten-Free', 'Keto', 'Dairy-Free', 'High-Protein', 'Nut-Free'], desc: 'Open-flame coastal sea bass with charred broccolini and avocado salsa verde.' },
    { name: 'Garlic Butter Prawns & Herb Quinoa', category: 'Signature', basePrice: 21, calories: 510, protein: 38, spice: 'medium', dietary: ['Gluten-Free', 'High-Protein', 'Nut-Free'], desc: 'Wild tiger prawns seared with smoked paprika, lemon zest, and herb quinoa.' },
    { name: 'Blackened Tofu & Mango Slaw Tacos', category: 'Plant-Based', basePrice: 15, calories: 430, protein: 19, spice: 'bold', dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free'], desc: 'Stone-ground corn tortillas filled with chili-rubbed tofu and crunchy cabbage.' },
    { name: 'Smoked Chili Chicken & Avocado Greens', category: 'Bowl', basePrice: 17, calories: 480, protein: 39, spice: 'bold', dietary: ['Halal', 'Gluten-Free', 'Keto', 'High-Protein', 'Dairy-Free'], desc: 'Grilled free-range chicken breast over baby kale, charred corn, and lime dressing.' },
    { name: 'Coconut Lime Chia Parfait', category: 'Dessert', basePrice: 8, calories: 250, protein: 7, spice: 'mild', dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free'], desc: 'Chilled coconut milk chia pudding layered with roasted pineapple compote.' },
  ],
  'Thai & Southeast': [
    { name: 'Aromatic Green Curry & Jasmine Rice', category: 'Signature', basePrice: 16, calories: 560, protein: 28, spice: 'bold', dietary: ['Gluten-Free', 'Dairy-Free', 'Halal', 'High-Protein'], desc: 'Fresh Thai basil, bamboo shoots, and tender chicken in stone-pounded green chili coconut milk.' },
    { name: 'Tamarind Pad Thai with Crispy Tofu', category: 'Plant-Based', basePrice: 15, calories: 510, protein: 19, spice: 'medium', dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free'], desc: 'Rice noodles wok-tossed with tamarind glaze, bean sprouts, chives, and crushed peanuts.' },
    { name: 'Lemongrass Grilled Beef & Papaya Salad', category: 'Grill', basePrice: 19, calories: 490, protein: 37, spice: 'bold', dietary: ['Halal', 'Gluten-Free', 'Dairy-Free', 'Keto', 'High-Protein'], desc: 'Charred flank steak sliced over green papaya, cherry tomatoes, and lime chili dressing.' },
    { name: 'Ginger Turmeric Coconut Pumpkin Soup', category: 'Bowl', basePrice: 13, calories: 340, protein: 10, spice: 'mild', dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free', 'Nut-Free'], desc: 'Velvety roasted kabocha squash simmered with galangal and toasted pumpkin seeds.' },
    { name: 'Warm Mango Sticky Rice', category: 'Dessert', basePrice: 9, calories: 330, protein: 5, spice: 'mild', dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free', 'Nut-Free'], desc: 'Sweet coconut glutinous rice paired with ripe Alphonso mango slices.' },
  ],
  'Modern Bakery': [
    { name: 'Avocado Poached Egg & Sourdough Tartine', category: 'Signature', basePrice: 14, calories: 470, protein: 21, spice: 'mild', dietary: ['Vegetarian', 'Nut-Free'], desc: 'Country sourdough toast with smashed avocado, two soft eggs, chili flakes, and microgreens.' },
    { name: 'Roasted Beet, Walnut & Whipped Ricotta Salad', category: 'Bowl', basePrice: 15, calories: 430, protein: 17, spice: 'mild', dietary: ['Vegetarian', 'Gluten-Free'], desc: 'Heirloom beets, baby arugula, citrus vinaigrette, and toasted walnut crumble.' },
    { name: 'Smoked Turkey & Fig Brioche Melt', category: 'Grill', basePrice: 16, calories: 540, protein: 32, spice: 'mild', dietary: ['Halal', 'High-Protein', 'Nut-Free'], desc: 'Artisan brioche pressed with roasted turkey breast, aged gruyere, and fig jam.' },
    { name: 'Warm Chickpea & Harissa Sweet Potato Bowl', category: 'Plant-Based', basePrice: 14, calories: 460, protein: 18, spice: 'medium', dietary: ['Vegan', 'Vegetarian', 'Gluten-Free', 'Dairy-Free', 'Nut-Free'], desc: 'Spiced roasted sweet potato, crispy chickpeas, kale, and lemon tahini drizzle.' },
    { name: 'Salted Brown Butter Almond Croissant', category: 'Dessert', basePrice: 7, calories: 360, protein: 8, spice: 'mild', dietary: ['Vegetarian'], desc: 'Flaky laminated pastry filled with roasted almond frangipane.' },
  ],
};

function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function imageKeyForCuisine(cuisine: string): string {
  switch (cuisine) {
    case 'North Indian':
    case 'South Indian':
      return 'indian_artisan';
    case 'Japanese':
    case 'Thai & Southeast':
      return 'asian_ramen';
    case 'Mediterranean':
    case 'Coastal Grill':
      return 'mediterranean_bowl';
    default:
      return 'hero_table';
  }
}

export function buildMigratedRestaurants(ownerUid: string): Restaurant[] {
  const rand = seededRandom(20261216);
  const restaurants: Restaurant[] = [];
  let counter = 1;

  for (const hub of CITY_HUBS) {
    const neighborhoods = NEIGHBORHOODS_BY_HUB[hub.id];
    const streets = STREETS_BY_HUB[hub.id];

    for (let i = 0; i < 28; i++) {
      const cuisine = ALL_CUISINES[(i + counter) % ALL_CUISINES.length];
      const prefix = RESTAURANT_PREFIXES[(counter * 3 + i) % RESTAURANT_PREFIXES.length];
      const suffix = RESTAURANT_SUFFIXES[(counter + i * 2) % RESTAURANT_SUFFIXES.length];
      const neighborhood = neighborhoods[i % neighborhoods.length];
      const street = streets[(i + 2) % streets.length];
      const streetNumber = 14 + Math.floor(rand() * 380);

      // Spread restaurants tightly between 0.18 km and 7.5 km from hub center using spiral coordinates
      const angle = (i * 137.5 * Math.PI) / 180;
      const radiusDeg = 0.002 + (i / 28) * 0.052 + rand() * 0.004;
      const lat = Number((hub.lat + Math.cos(angle) * radiusDeg).toFixed(6));
      const lng = Number((hub.lng + Math.sin(angle) * radiusDeg * 1.15).toFixed(6));

      const templates = DISH_TEMPLATES[cuisine];
      const priceFactor = 0.88 + rand() * 0.35;
      const dailyMenu: DailyDish[] = templates.map((tpl, idx) => ({
        id: `rest-${String(counter).padStart(3, '0')}-dish-${idx + 1}`,
        name: tpl.name,
        category: tpl.category,
        price: Math.round(tpl.basePrice * priceFactor),
        calories: tpl.calories,
        proteinGrams: tpl.protein,
        spice: tpl.spice,
        dietaryTags: [...tpl.dietary],
        availableToday: idx !== 4 || rand() > 0.15,
        description: tpl.desc,
      }));

      const avgPrice = Math.round(
        dailyMenu.reduce((sum, d) => sum + d.price, 0) / dailyMenu.length
      );
      const priceTier: PriceTier =
        avgPrice <= 12 ? '$' : avgPrice <= 17 ? '$$' : avgPrice <= 23 ? '$$$' : '$$$$';

      const dietarySet = new Set<string>();
      for (const dish of dailyMenu) {
        for (const tag of dish.dietaryTags) {
          dietarySet.add(tag);
        }
      }

      const rating = Number((4.15 + rand() * 0.78).toFixed(2));
      const reviewCount = 92 + Math.floor(rand() * 48); // 10,300+ historical reviews across 112 restaurants
      const sentimentScore = Math.round(78 + (rating - 4.0) * 20 + rand() * 4);
      const prepMinutes = 14 + Math.floor(rand() * 24);
      const spiceLevel: SpiceLevel =
        cuisine === 'South Indian' || cuisine === 'Thai & Southeast'
          ? 'bold'
          : cuisine === 'North Indian' || cuisine === 'Coastal Grill'
            ? 'medium'
            : 'mild';

      const baseDim = Math.round(76 + (rating - 4.0) * 20);
      const weeklyTrend = Array.from({ length: 7 }, (_, dayIdx) =>
        Number(Math.min(5, Math.max(3.8, rating - 0.12 + dayIdx * 0.02 + (rand() - 0.5) * 0.14)).toFixed(2))
      );

      restaurants.push({
        id: `rest-${String(counter).padStart(3, '0')}`,
        name: `${prefix} ${suffix} — ${neighborhood}`,
        cuisine,
        neighborhood,
        address: `${streetNumber} ${street}, ${neighborhood}, ${hub.name}`,
        lat,
        lng,
        priceTier,
        avgPrice,
        rating,
        reviewCount,
        sentimentScore: Math.min(99, sentimentScore),
        prepMinutes,
        spiceLevel,
        dietaryOptions: Array.from(dietarySet).slice(0, 8),
        dailyMenu,
        dimensionScores: {
          flavor: Math.min(99, baseDim + Math.floor(rand() * 8)),
          freshness: Math.min(99, baseDim + Math.floor(rand() * 8)),
          value: Math.min(99, 72 + Math.floor(rand() * 22)),
          speed: Math.min(99, 74 + Math.floor(rand() * 20)),
          dietaryClarity: Math.min(99, 80 + Math.floor(rand() * 18)),
        },
        weeklyTrend,
        imageKey: imageKeyForCuisine(cuisine),
        isActive: true,
        ownerId: ownerUid,
      });

      counter++;
    }
  }

  return restaurants;
}

export function buildMigratedReviewBatches(
  restaurants: Restaurant[],
  migratedByUid: string
): ReviewBatch[] {
  const rand = seededRandom(998877);
  const totalReviews = restaurants.reduce((acc, r) => acc + r.reviewCount, 0);
  const batchCount = 10;
  const basePerBatch = Math.floor(totalReviews / batchCount);
  const remainder = totalReviews % batchCount;

  const comments = [
    'Daily menu specials arrived piping hot with clear dietary labeling.',
    'Balanced spice profile and generous protein portion for the price.',
    'Fresh seasonal greens and standout chef preparation today.',
    'Accurate gluten-free prep and fast kitchen turnaround.',
    'Consistently great value during lunch service; easy pickup.',
    'Flavorful broth and crisp textures; best nearby pick this week.',
  ];

  const batches: ReviewBatch[] = [];
  for (let b = 0; b < batchCount; b++) {
    const countForBatch = basePerBatch + (b === batchCount - 1 ? remainder : 0);
    const slice = restaurants.slice(b * 11, b * 11 + 11);
    const cuisineAgg = new Map<string, { count: number; ratingSum: number }>();

    for (const r of slice) {
      const prev = cuisineAgg.get(r.cuisine) ?? { count: 0, ratingSum: 0 };
      cuisineAgg.set(r.cuisine, {
        count: prev.count + r.reviewCount,
        ratingSum: prev.ratingSum + r.rating * r.reviewCount,
      });
    }

    const topCuisines = Array.from(cuisineAgg.entries())
      .map(([cuisine, stats]) => ({
        cuisine,
        count: stats.count,
        avgRating: Number((stats.ratingSum / stats.count).toFixed(2)),
      }))
      .slice(0, 6);

    const sampleReviews = slice.slice(0, 5).map((r, idx) => ({
      restaurantName: r.name,
      dishName: r.dailyMenu[idx % r.dailyMenu.length].name,
      rating: Number((4.2 + rand() * 0.8).toFixed(1)),
      comment: comments[(b + idx) % comments.length],
      dietaryTag: r.dietaryOptions[0] ?? 'Vegetarian',
    }));

    batches.push({
      id: `batch-${String(b + 1).padStart(2, '0')}`,
      batchIndex: b + 1,
      reviewCount: countForBatch,
      avgRating: Number(
        (
          slice.reduce((s, r) => s + r.rating, 0) / Math.max(1, slice.length)
        ).toFixed(2)
      ),
      topCuisines,
      sampleReviews,
      isArchived: true,
      migratedByUid,
    });
  }

  return batches;
}
