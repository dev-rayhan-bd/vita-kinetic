import { fetchNearbyGymsFromApify } from '../../utils/fetchNearbyGymsFromApify';
import prisma from '../../utils/prisma';
import { formatPaginationResponse } from '../../utils/pagination';

const getNearbyGymsFromDbAndApify = async (params: any) => {
  const { lat, lng, radiusKm = 10, gymName, avgRating, page = 1, limit = 10 } = params;
  const userLat = Number(lat);
  const userLng = Number(lng);
  
  
  const offset = (radiusKm / 111); 


  const whereCondition: any = {
    latitude: { gte: userLat - offset, lte: userLat + offset },
    longitude: { gte: userLng - offset, lte: userLng + offset },
    isApproved: true,
    ...(gymName && { gymName: { contains: gymName, mode: 'insensitive' } }),
    ...(avgRating && { rating: { gte: Number(avgRating) } }),
  };

  const totalInDb = await prisma.gym.count({ where: whereCondition });
  const gymsInDb = await prisma.gym.findMany({
    where: whereCondition,
    include: {
      trainers: {
        include: { user: { select: { fullName: true, image: true } } }
      }
    },
    skip: (Number(page) - 1) * Number(limit),
    take: Number(limit),
    orderBy: { updatedAt: 'desc' }
  });


  const isDataFresh = gymsInDb.length > 0 && 
    (new Date().getTime() - new Date(gymsInDb[0].updatedAt).getTime() < 1000 * 60 * 60 * 24 * 7); // ৭ দিন

  if (totalInDb >= 10 && isDataFresh) {
    console.log('--- Serving from Cache (Database) ---');
    return formatPaginationResponse(gymsInDb, totalInDb, Number(page), Number(limit));
  }


  try {
    console.log('--- Fetching live data from Apify ---');
    const freshGyms = await fetchNearbyGymsFromApify(params);

    if (freshGyms && freshGyms.length > 0) {
  
      for (const gym of freshGyms) {
        await prisma.gym.upsert({
          where: { googlePlaceId: gym.googlePlaceId },
          update: { ...gym, updatedAt: new Date() },
          create: { ...gym }
        });
      }
      

      const finalTotal = await prisma.gym.count({ where: whereCondition });
      const finalGyms = await prisma.gym.findMany({
        where: whereCondition,
        include: {
          trainers: {
            include: { user: { select: { fullName: true, image: true } } }
          }
        },
        skip: (Number(page) - 1) * Number(limit),
        take: Number(limit)
      });
      return formatPaginationResponse(finalGyms, finalTotal, Number(page), Number(limit));
    }
  } catch (error: any) {
    console.error('--- Apify Failed (403 or other) - Falling back to DB ---');
  
  }

  return formatPaginationResponse(gymsInDb, totalInDb, Number(page), Number(limit));
};

const getNearbyGymsForAuthFromDbAndApify = async (userId: string, params: any) => {
  const result = await getNearbyGymsFromDbAndApify(params);

  if (!result.data || result.data.length === 0) return result;

  const placeIds = result.data.map((gym: any) => gym.googlePlaceId);
  
  const favoriteGyms = await prisma.favoriteGyms.findMany({
    where: { userId, googlePlaceId: { in: placeIds } },
    select: { googlePlaceId: true }
  });

  const favoriteSet = new Set(favoriteGyms.map(f => f.googlePlaceId));

  const enrichedData = result.data.map((gym: any) => ({
    ...gym,
    isFavorite: favoriteSet.has(gym.googlePlaceId),
    affiliatedTrainers: gym.trainers.map((t: any) => ({
      trainerId: t.userId,
      name: t.user.fullName,
      image: t.user.image
    }))
  }));

  return { ...result, data: enrichedData };
};

export const gymService = {
  getNearbyGymsFromDbAndApify,
  getNearbyGymsForAuthFromDbAndApify,
};