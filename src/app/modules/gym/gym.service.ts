import { fetchNearbyGymsFromApify } from '../../utils/fetchNearbyGymsFromApify';
import prisma from '../../utils/prisma';

// Helper to filter results locally (Michael's density logic)
const getNearbyGymsFromDbAndApify = async (params: any) => {
  const { lat, lng, radiusKm = 10, gymName, avgRating } = params;
  const userLat = Number(lat);
  const userLng = Number(lng);
  
  const offset = (radiusKm / 111); 

  // 1. Fetch from DB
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

  const isDataStale = gymsInDb.length > 0 && gymsInDb[0].updatedAt < thirtyDaysAgo;

  // 2. Hybrid Logic: Trigger background sync if needed
  if (gymsInDb.length < 10 || isDataStale) {
    console.log('--- Initiating Background Sync with Apify ---');
    runBackgroundScrapeAndUpsert(params);
  }

  return gymsInDb;
};

// Function for Authenticated users to see Favorite status
const getNearbyGymsForAuthFromDbAndApify = async (userId: string, params: any) => {
  // Reuse the main search logic
  const gyms = await getNearbyGymsFromDbAndApify(params);

  if (gyms.length === 0) return [];

  // Get user's favorites to mark them
  const placeIds = gyms.map(gym => gym.googlePlaceId);
  const favoriteGyms = await prisma.favoriteGyms.findMany({
    where: {
      userId,
      googlePlaceId: { in: placeIds },
    },
    select: { googlePlaceId: true },
  });

  const favoriteSet = new Set(favoriteGyms.map(f => f.googlePlaceId));

  // Map results to include isFavorite flag
  return gyms.map(gym => ({
    ...gym,
    isFavorite: favoriteSet.has(gym.googlePlaceId),
  }));
};

const runBackgroundScrapeAndUpsert = async (params: any) => {
  try {
    const freshGyms = await fetchNearbyGymsFromApify(params);
    for (const gym of freshGyms) {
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
        create: { ...gym },
      });
    }
    console.log('--- Background Sync: Done ---');
  } catch (err) {
    console.error('--- Background Sync: Error ---', err);
  }
};

export const gymService = {
  getNearbyGymsFromDbAndApify,
  getNearbyGymsForAuthFromDbAndApify,
};