import {
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { GoogleMap, MapAdvancedMarker, MapInfoWindow } from '@angular/google-maps';
import type { ScoredRestaurant } from '../models/restaurant.models';
import { formatDistanceLabel, formatIsoPrice } from '../utils/currency.util';

interface MapsGlobalNamespace {
  importLibrary?: (libraryName: string) => Promise<unknown>;
  Map?: unknown;
}

type MapsWindow = Window & {
  gm_authFailure?: () => void;
  __foodieMapsInit?: () => void;
  __foodieMapsPromise?: Promise<void>;
  google?: {
    maps?: MapsGlobalNamespace;
  };
};

@Component({
  selector: 'app-restaurant-map',
  standalone: true,
  imports: [GoogleMap, MapAdvancedMarker, MapInfoWindow],
  template: `
    <div class="rounded-2xl bg-white border border-stone-200/80 overflow-hidden shadow-xs">
      <div class="px-5 py-4 border-b border-stone-200/80 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-xs font-medium text-stone-500">Proximity Map · {{ locationLabel() }}</p>
          <h3 class="font-display text-xl font-semibold text-stone-900">
            Nearby Restaurants on Map
          </h3>
        </div>
        <div class="flex items-center gap-2 text-xs text-stone-600">
          <span class="font-stats font-semibold tabular-nums">{{ visiblePins().length }} pins</span>
          <span aria-hidden="true">·</span>
          <span>Click any pin to view details or open directions</span>
        </div>
      </div>

      @if (mapsScriptReady() && !mapsQuotaError()) {
        <div class="h-[430px] w-full relative">
          <google-map
            width="100%"
            height="430px"
            [center]="center()"
            [zoom]="13"
            [options]="mapOptions"
          >
            @for (item of visiblePins(); track item.restaurant.id) {
              <map-advanced-marker
                #marker="mapAdvancedMarker"
                [position]="{ lat: item.restaurant.lat, lng: item.restaurant.lng }"
                [title]="'#' + item.rank + ' ' + item.restaurant.name"
                (mapClick)="openInfoWindow(marker, item)"
              />
            }
            <map-info-window>
              @if (activeInfo(); as info) {
                <div class="p-1.5 max-w-[250px] text-stone-900">
                  <p class="text-[11px] font-semibold text-[#C83228] mb-0.5">
                    #{{ info.rank }} · {{ formatDist(info.distanceKm) }}
                    @if (info.routeDistanceKm != null) {
                      <span> ({{ info.routeDistanceKm }} km route)</span>
                    }
                  </p>
                  <p class="font-semibold text-sm leading-snug mb-1">{{ info.restaurant.name }}</p>
                  <p class="text-xs text-stone-600 mb-1">
                    {{ info.restaurant.cuisine }}
                    @if (info.restaurant.rating != null) {
                      <span> · {{ info.restaurant.rating.toFixed(1) }}★ ({{ info.restaurant.reviewCount }})</span>
                    }
                  </p>
                  @if (info.topDish; as top) {
                    <p class="text-xs text-stone-700 mb-2">
                      Verified dish: {{ top.dish.name }} ({{ formatDishPrice(top.dish.price, top.dish.currencyCode || info.restaurant.currencyCode) }})
                    </p>
                  } @else if (info.restaurant.priceRangeLabel) {
                    <p class="text-xs text-stone-700 mb-2">
                      Typical cost: {{ info.restaurant.priceRangeLabel }}
                    </p>
                  }
                  <div class="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      (click)="selectRestaurant.emit(info)"
                      class="px-2.5 py-1 rounded-md bg-stone-900 text-white text-xs font-medium"
                    >
                      Details
                    </button>
                    <a
                      [href]="directionsUrl(info)"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="px-2.5 py-1 rounded-md bg-[#C83228] text-white text-xs font-medium no-underline"
                    >
                      Directions
                    </a>
                  </div>
                </div>
              }
            </map-info-window>
          </google-map>
        </div>
      } @else {
        <!-- Interactive Proximity Spatial Radar Fallback + Direct Google Maps Navigation -->
        <div class="grid grid-cols-1 lg:grid-cols-12">
          <div class="lg:col-span-7 relative bg-[#FAF8F5] p-4 sm:p-6 flex flex-col items-center justify-center min-h-[380px] border-b lg:border-b-0 lg:border-r border-stone-200/80">
            <svg viewBox="0 0 420 340" class="w-full max-w-[440px] h-auto" role="img" aria-label="Interactive nearby restaurant distance map">
              <circle cx="210" cy="170" r="140" fill="#FFFFFF" stroke="#E7E5E4" stroke-width="1" />
              <circle cx="210" cy="170" r="95" fill="none" stroke="#E7E5E4" stroke-dasharray="4 4" stroke-width="1" />
              <circle cx="210" cy="170" r="50" fill="none" stroke="#E7E5E4" stroke-dasharray="4 4" stroke-width="1" />

              <text x="210" y="116" text-anchor="middle" class="fill-stone-400 text-[9px] font-stats">1.5 km</text>
              <text x="210" y="71" text-anchor="middle" class="fill-stone-400 text-[9px] font-stats">3.0 km</text>
              <text x="210" y="26" text-anchor="middle" class="fill-stone-400 text-[9px] font-stats">5.0 km</text>

              <line x1="70" y1="170" x2="350" y2="170" stroke="#F5F5F4" stroke-width="1" />
              <line x1="210" y1="30" x2="210" y2="310" stroke="#F5F5F4" stroke-width="1" />

              <circle cx="210" cy="170" r="9" fill="#1C1917" />
              <circle cx="210" cy="170" r="3.5" fill="#FFFFFF" />
              <text x="210" y="191" text-anchor="middle" class="fill-stone-800 text-[10px] font-semibold">You</text>

              @for (pin of radarPins(); track pin.item.restaurant.id) {
                <g
                  class="cursor-pointer"
                  (click)="activeInfo.set(pin.item); selectRestaurant.emit(pin.item)"
                >
                  <title>#{{ pin.item.rank }} {{ pin.item.restaurant.name }} ({{ formatDist(pin.item.distanceKm) }})</title>
                  <circle
                    [attr.cx]="pin.x"
                    [attr.cy]="pin.y"
                    [attr.r]="pin.item.rank === 1 ? 12 : 9"
                    [attr.fill]="pin.item.rank === 1 ? '#C83228' : '#FFFFFF'"
                    [attr.stroke]="pin.item.rank === 1 ? '#9A221B' : '#C83228'"
                    stroke-width="2"
                  />
                  <text
                    [attr.x]="pin.x"
                    [attr.y]="pin.y + 3"
                    text-anchor="middle"
                    [attr.class]="pin.item.rank === 1 ? 'fill-white text-[9px] font-stats font-bold' : 'fill-[#C83228] text-[9px] font-stats font-bold'"
                  >
                    {{ pin.item.rank }}
                  </text>
                </g>
              }
            </svg>
            <p class="mt-2 text-[11px] text-stone-500 text-center">
              @if (!mapsConfigured()) {
                Proximity radar active (add GOOGLE_MAPS_API_KEY in .env to enable interactive Google Maps tiles).
              } @else {
                Interactive radar view (Google Maps JavaScript API unavailable or restricted for this key).
              }
            </p>
          </div>

          <div class="lg:col-span-5 divide-y divide-stone-200/80 max-h-[400px] overflow-y-auto">
            @for (item of visiblePins().slice(0, 8); track item.restaurant.id) {
              <div class="p-4 hover:bg-stone-50 transition-colors flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5 text-xs text-stone-500 font-stats tabular-nums">
                    <span class="font-semibold text-[#C83228]">#{{ item.rank }}</span>
                    <span aria-hidden="true">·</span>
                    <span>{{ formatDist(item.distanceKm) }} straight-line</span>
                    @if (item.etaMinutes != null) {
                      <span aria-hidden="true">·</span>
                      <span>~{{ item.etaMinutes }} min {{ item.etaSource === 'google_routes' ? 'drive' : 'est.' }}</span>
                    }
                  </div>
                  <button
                    type="button"
                    (click)="selectRestaurant.emit(item)"
                    class="mt-0.5 text-left text-sm font-semibold text-stone-900 hover:text-[#C83228] transition-colors truncate block max-w-full"
                  >
                    {{ item.restaurant.name }}
                  </button>
                  <p class="text-xs text-stone-600 truncate">
                    {{ item.restaurant.address }}
                  </p>
                </div>
                <a
                  [href]="directionsUrl(item)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="shrink-0 px-3 py-1.5 rounded-lg bg-[#C83228] hover:bg-[#AE271E] text-white text-xs font-semibold transition-colors whitespace-nowrap no-underline"
                >
                  Navigate
                </a>
              </div>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class RestaurantMapComponent {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly restaurants = input.required<ScoredRestaurant[]>();
  readonly userLat = input.required<number>();
  readonly userLng = input.required<number>();
  readonly locationLabel = input<string>('Nearby');
  readonly mapsApiKey = input<string>('');
  readonly mapsConfigured = input<boolean>(false);
  readonly defaultCurrencyCode = input<string>('USD');

  readonly selectRestaurant = output<ScoredRestaurant>();

  readonly mapsScriptReady = signal(false);
  readonly mapsQuotaError = signal(false);
  readonly activeInfo = signal<ScoredRestaurant | null>(null);

  private readonly infoWindowRef = viewChild(MapInfoWindow);
  private scriptInjected = false;
  private destroyed = false;

  readonly center = computed(() => ({
    lat: this.userLat(),
    lng: this.userLng(),
  }));

  readonly visiblePins = computed(() => this.restaurants().slice(0, 15));

  readonly mapOptions: google.maps.MapOptions = {
    mapId: 'DEMO_MAP_ID',
    disableDefaultUI: false,
    clickableIcons: false,
  };

  readonly radarPins = computed(() => {
    const items = this.visiblePins().slice(0, 12);
    const uLat = this.userLat();
    const uLng = this.userLng();
    return items.map((item) => {
      const dLat = item.restaurant.lat - uLat;
      const dLng = item.restaurant.lng - uLng;
      const angle = Math.atan2(-dLat, dLng);
      const normDist = Math.min(1, item.distanceKm / 5.5);
      const r = 24 + normDist * 112;
      return {
        item,
        x: Number((210 + Math.cos(angle) * r).toFixed(1)),
        y: Number((170 + Math.sin(angle) * r).toFixed(1)),
      };
    });
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
    });

    effect(() => {
      const key = this.mapsApiKey();
      const configured = this.mapsConfigured();
      if (isPlatformBrowser(this.platformId) && configured && key && !this.scriptInjected) {
        void this.loadGoogleMapsScript(key);
      }
    });
  }

  formatDist(km: number): string {
    return formatDistanceLabel(km);
  }

  formatDishPrice(price: number, currencyCode?: string): string {
    return formatIsoPrice(price, currencyCode || this.defaultCurrencyCode());
  }

  private async loadGoogleMapsScript(apiKey: string): Promise<void> {
    this.scriptInjected = true;
    const win = window as MapsWindow;

    win.gm_authFailure = () => {
      if (!this.destroyed) {
        this.mapsQuotaError.set(true);
      }
    };

    try {
      if (!win.__foodieMapsPromise) {
        win.__foodieMapsPromise = this.injectAndAwaitMapsBootstrap(win, apiKey);
      }
      await win.__foodieMapsPromise;

      if (typeof win.google?.maps?.importLibrary !== 'function') {
        throw new Error('Google Maps importLibrary is unavailable.');
      }

      await Promise.all([
        win.google.maps.importLibrary('maps'),
        win.google.maps.importLibrary('marker'),
      ]);
      if (!this.destroyed && !this.mapsQuotaError()) {
        this.mapsScriptReady.set(true);
      }
    } catch {
      if (!this.destroyed) {
        this.mapsQuotaError.set(true);
      }
    }
  }

  private injectAndAwaitMapsBootstrap(win: MapsWindow, apiKey: string): Promise<void> {
    if (typeof win.google?.maps?.importLibrary === 'function') {
      return Promise.resolve();
    }

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        if (err) {
          reject(err);
        } else {
          resolve();
        }
      };

      const timeoutId = setTimeout(() => {
        if (typeof win.google?.maps?.importLibrary === 'function') {
          finish();
        } else {
          finish(new Error('Google Maps bootstrap timed out.'));
        }
      }, 10000);

      win.__foodieMapsInit = () => {
        clearTimeout(timeoutId);
        if (typeof win.google?.maps?.importLibrary === 'function') {
          finish();
        } else {
          finish(new Error('Google Maps importLibrary missing after callback.'));
        }
      };

      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src*="maps.googleapis.com/maps/api/js"]'
      );
      if (existingScript) {
        const pollStart = Date.now();
        const poll = () => {
          if (typeof win.google?.maps?.importLibrary === 'function') {
            clearTimeout(timeoutId);
            finish();
          } else if (Date.now() - pollStart > 8000) {
            clearTimeout(timeoutId);
            finish(new Error('Existing Google Maps script did not expose importLibrary.'));
          } else {
            setTimeout(poll, 100);
          }
        };
        poll();
        return;
      }

      const script = document.createElement('script');
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=maps,marker&v=weekly&loading=async&callback=__foodieMapsInit`;
      script.async = true;
      script.defer = true;
      script.onerror = () => {
        clearTimeout(timeoutId);
        finish(new Error('Failed to load Google Maps script.'));
      };
      document.head.appendChild(script);
    });
  }

  openInfoWindow(marker: MapAdvancedMarker, item: ScoredRestaurant): void {
    this.activeInfo.set(item);
    this.infoWindowRef()?.open(marker);
  }

  directionsUrl(item: ScoredRestaurant): string {
    return `https://www.google.com/maps/dir/?api=1&origin=${this.userLat()},${this.userLng()}&destination=${item.restaurant.lat},${item.restaurant.lng}&travelmode=driving`;
  }
}
