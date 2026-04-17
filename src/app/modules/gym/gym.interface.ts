export type NearbyGymsParams = {
  lat: string;
  lng: string;
  radiusKm?: number;
  gymName?: string;
  avgRating?: number;
};

export type NormalizedGym = {
  gymName: string;
  gymAddress: string | null;
  googlePlaceId: string;
  latitude: number;
  longitude: number;
  imageUrl: string | null;
  totalScore?: number | null;
};