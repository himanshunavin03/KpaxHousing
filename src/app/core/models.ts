export type ListingStatus = 'sale' | 'rent' | 'sold';
export type HomeType = 'House' | 'Townhouse' | 'Multi-family' | 'Condo' | 'Lot/Land' | 'Apartment' | 'Manufactured';
export const HOME_TYPES: HomeType[] = ['House', 'Townhouse', 'Multi-family', 'Condo', 'Lot/Land', 'Apartment', 'Manufactured'];
/** Drives the built-in 3D model and generated photos when a listing has no real media yet. */
export type ArchStyle = 'craftsman' | 'modern' | 'condo' | 'town' | 'bungalow';

export interface Palette {
  body: string; roof: string; trim: string; door: string;
  wall: string; floor: string; accent: string;
}

/** A 360° equirectangular photo of one room (2:1 JPG, e.g. 6000×3000). */
export interface Panorama { room: string; url: string; }

export interface PriceEvent { date: string; event: string; price: number; }
export interface School { name: string; grades: string; distance: string; rating: number; }

export interface Agent { name: string; brokerage: string; phone: string; color: string; }

export interface Listing {
  id: string;
  status: ListingStatus;
  price: number;
  beds: number;
  baths: number;
  sqft: number;
  type: HomeType;
  style: ArchStyle;
  street: string;
  neighbourhood: string;
  city: string;
  province: string;
  postal: string;
  lat: number;
  lng: number;
  yearBuilt: number;
  lot: string;
  parking: string;
  heating: string;
  cooling: string;
  hoa?: number;
  /** Has a 3D walkthrough (built-in model, 360° photos or Matterport). */
  tour3d: boolean;
  stories: number;
  garage: boolean;
  basement: boolean;
  lotSqft: number;
  soldDate?: string;
  taxesYear: number;
  daysOnMarket: number;
  views: number;
  saves: number;
  openHouse?: string;
  priceCut?: number;
  headline: string;
  description: string;
  features: string[];
  palette: Palette;
  /** Real listing photo URLs. When empty, Kpax renders photos from the 3D model. */
  photos: string[];
  /** Real 360° room photos for the live view. */
  panoramas: Panorama[];
  /** Matterport model id (the part after ?m= in a my.matterport.com/show link). */
  matterportId?: string;
  priceHistory: PriceEvent[];
  schools: School[];
  agent: Agent;
  /** Sample data flag – shown as a label in the UI. */
  sample: boolean;
}

export interface Filters {
  query: string;
  status: ListingStatus;
  minPrice: number | null;
  maxPrice: number | null;
  beds: number;
  bedsExact: boolean;
  baths: number;
  types: HomeType[];
  maxHoa: number | null;
  minSqft: number | null;
  maxSqft: number | null;
  minLot: number | null;
  minYear: number | null;
  maxYear: number | null;
  maxDays: number | null;
  keywords: string;
  garage: boolean;
  basement: boolean;
  ac: boolean;
  openHouse: boolean;
  tour3d: boolean;
  singleStory: boolean;
  sort: 'newest' | 'priceLow' | 'priceHigh' | 'sqft' | 'beds' | 'lot';
  savedOnly: boolean;
}

export const DEFAULT_FILTERS: Filters = {
  query: '', status: 'sale', minPrice: null, maxPrice: null, beds: 0, bedsExact: false, baths: 0, types: [],
  maxHoa: null, minSqft: null, maxSqft: null, minLot: null, minYear: null, maxYear: null, maxDays: null,
  keywords: '', garage: false, basement: false, ac: false, openHouse: false, tour3d: false, singleStory: false,
  sort: 'newest', savedOnly: false,
};
