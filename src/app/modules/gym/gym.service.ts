import { fetchNearbyGymsFromApify } from '../../utils/fetchNearbyGymsFromApify';
import prisma from '../../utils/prisma';

/**
 * Main Service Logic:
 * 1. Check DB first using Geospatial Bounding Box.
 * 2. If data exists (>10) and is fresh (<30 days), return immediately.
 * 3. If DB is empty or data is stale, fetch live from Apify (WAIT for response).
 * 4. If Apify fails (e.g., 403 error), fallback to DB results instead of crashing.
 */
const getNearbyGymsFromDbAndApify = async (params: any) => {
  const { lat, lng, radiusKm = 10, gymName, avgRating } = params;
  const userLat = Number(lat);
  const userLng = Number(lng);
  
  // 0.09 degrees is approximately 10km offset
  const offset = (radiusKm / 111); 

  // 1. Fetch existing gyms from Database
  const gymsInDb = await prisma.gym.findMany({
    where: {
      latitude: { gte: userLat - offset, lte: userLat + offset },
      longitude: { gte: userLng - offset, lte: userLng + offset },
      isApproved: true,
      ...(gymName && { gymName: { contains: gymName, mode: 'insensitive' } }),
      ...(avgRating && { rating: { gte: Number(avgRating) } }),
    },
    include: {
      trainers: {
        include: { user: { select: { fullName: true, image: true } } }
      }
    }
  });

  const now = new Date();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(now.getDate() - 30);

  // Check data density and freshness
  const isDataSufficient = gymsInDb.length >= 10;
  const isDataFresh = gymsInDb.length > 0 && gymsInDb[0].updatedAt >= thirtyDaysAgo;

  // 2. Return DB data if it satisfies Michael's "Hybrid Rule"
  if (isDataSufficient && isDataFresh) {
    console.log('--- Serving directly from Database (Fresh & Sufficient) ---');
    return gymsInDb;
  }

  // 3. If data is missing or stale, attempt Live Scrape from Apify
  console.log('--- Fetching live data from Apify (Sync Call) ---');
  try {
    const freshGyms = await fetchNearbyGymsFromApify(params);

    if (freshGyms && freshGyms.length > 0) {
      // Trigger background sync to DB (No await to keep response fast)
      runUpsertTask(freshGyms);
      return freshGyms; 
    }
  } catch (error: any) {
    /**
     * ERROR HANDLING:
     * If Apify returns 403 (Permission denied) or any other error, 
     * we log it and fallback to whatever data is currently in our DB.
     * This prevents a 500 Internal Server Error for the user.
     */
    console.error('--- Apify Scrape Failed ---');
    console.error('Reason:', error?.response?.data?.error?.message || error.message);
    
    // Return existing DB results as a fallback
    return gymsInDb;
  }

  // Final fallback
  return gymsInDb;
};

/**
 * Authenticated method to handle Gym Listing with "isFavorite" status
 */
const getNearbyGymsForAuthFromDbAndApify = async (userId: string, params: any) => {
  const gyms = await getNearbyGymsFromDbAndApify(params);

  if (!gyms || gyms.length === 0) return [];

  // Extract Google Place IDs from results to check favorites
  const placeIds = gyms.map((gym: any) => gym.googlePlaceId);
  
  const favoriteGyms = await prisma.favoriteGyms.findMany({
    where: {
      userId,
      googlePlaceId: { in: placeIds },
    },
    select: { googlePlaceId: true },
  });

  const favoriteSet = new Set(favoriteGyms.map(f => f.googlePlaceId));

  // Merge the isFavorite flag into the gym results
  return gyms.map((gym: any) => ({
    ...gym,
    isFavorite: favoriteSet.has(gym.googlePlaceId),
  }));
};

/**
 * Utility to UPSERT gyms into DB to avoid duplicates and ensure persistence
 */
const runUpsertTask = async (gyms: any[]) => {
  try {
    for (const gym of gyms) {
      await prisma.gym.upsert({
        where: { googlePlaceId: gym.googlePlaceId },
        update: {
          gymName: gym.gymName,
          gymAddress: gym.gymAddress,
          imageUrl: gym.imageUrl,
          latitude: gym.latitude,
          longitude: gym.longitude,
          rating: gym.rating,
          reviewsCount: gym.reviewsCount,
          website: gym.website,
          phone: gym.phone,
          updatedAt: new Date(),
        },
        create: {
          googlePlaceId: gym.googlePlaceId,
          gymName: gym.gymName,
          gymAddress: gym.gymAddress,
          imageUrl: gym.imageUrl,
          latitude: gym.latitude,
          longitude: gym.longitude,
          rating: gym.rating,
          reviewsCount: gym.reviewsCount,
          website: gym.website,
          phone: gym.phone,
        },
      });
    }
    console.log('--- Background DB Sync Successful ---');
  } catch (err) {
    console.error('--- Background DB Sync Failed ---', err);
  }
};

export const gymService = {
  getNearbyGymsFromDbAndApify,
  getNearbyGymsForAuthFromDbAndApify,
};