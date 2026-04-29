import { fetchNearbyGymsFromApify } from '../../utils/fetchNearbyGymsFromApify';
import prisma from '../../utils/prisma';
import { formatPaginationResponse } from '../../utils/pagination';
import httpStatus from 'http-status';
import AppError from '../../errors/AppError';

// const getNearbyGymsFromDbAndApify = async (params: any) => {
//   const { lat, lng, radiusKm = 10, gymName, avgRating, page = 1, limit = 10 } = params;
//   const userLat = Number(lat);
//   const userLng = Number(lng);
  
  
//   const offset = (radiusKm / 111); 


//   const whereCondition: any = {
//     latitude: { gte: userLat - offset, lte: userLat + offset },
//     longitude: { gte: userLng - offset, lte: userLng + offset },
//     isApproved: true,
//     ...(gymName && { gymName: { contains: gymName, mode: 'insensitive' } }),
//     ...(avgRating && { rating: { gte: Number(avgRating) } }),
//   };

//   const totalInDb = await prisma.gym.count({ where: whereCondition });
//   const gymsInDb = await prisma.gym.findMany({
//     where: whereCondition,
//     include: {
//       trainers: {
//         include: { user: { select: { fullName: true, image: true } } }
//       }
//     },
//     skip: (Number(page) - 1) * Number(limit),
//     take: Number(limit),
//     orderBy: { updatedAt: 'desc' }
//   });


//   const isDataFresh = gymsInDb.length > 0 && 
//     (new Date().getTime() - new Date(gymsInDb[0].updatedAt).getTime() < 1000 * 60 * 60 * 24 * 7); // ৭ দিন

//   if (totalInDb >= 10 && isDataFresh) {
//     console.log('--- Serving from Cache (Database) ---');
//     return formatPaginationResponse(gymsInDb, totalInDb, Number(page), Number(limit));
//   }


//   try {
//     console.log('--- Fetching live data from Apify ---');
//     const freshGyms = await fetchNearbyGymsFromApify(params);

//     if (freshGyms && freshGyms.length > 0) {
  
//       for (const gym of freshGyms) {
//         await prisma.gym.upsert({
//           where: { googlePlaceId: gym.googlePlaceId },
//           update: { ...gym, updatedAt: new Date() },
//           create: { ...gym }
//         });
//       }
      

//       const finalTotal = await prisma.gym.count({ where: whereCondition });
//       const finalGyms = await prisma.gym.findMany({
//         where: whereCondition,
//         include: {
//           trainers: {
//             include: { user: { select: { fullName: true, image: true } } }
//           }
//         },
//         skip: (Number(page) - 1) * Number(limit),
//         take: Number(limit)
//       });
//       return formatPaginationResponse(finalGyms, finalTotal, Number(page), Number(limit));
//     }
//   } catch (error: any) {
//     console.error('--- Apify Failed (403 or other) - Falling back to DB ---');
  
//   }

//   return formatPaginationResponse(gymsInDb, totalInDb, Number(page), Number(limit));
// };

// const getNearbyGymsForAuthFromDbAndApify = async (userId: string, params: any) => {
//   const result = await getNearbyGymsFromDbAndApify(params);

//   if (!result.data || result.data.length === 0) return result;

//   const placeIds = result.data.map((gym: any) => gym.googlePlaceId);
  
//   const favoriteGyms = await prisma.favoriteGyms.findMany({
//     where: { userId, googlePlaceId: { in: placeIds } },
//     select: { googlePlaceId: true }
//   });

//   const favoriteSet = new Set(favoriteGyms.map(f => f.googlePlaceId));

//   const enrichedData = result.data.map((gym: any) => ({
//     ...gym,
//     isFavorite: favoriteSet.has(gym.googlePlaceId),
//     affiliatedTrainers: gym.trainers.map((t: any) => ({
//       trainerId: t.userId,
//       name: t.user.fullName,
//       image: t.user.image
//     }))
//   }));

//   return { ...result, data: enrichedData };
// };

const getNearbyGymsFromDbAndApify = async (params: any) => {
  const { radius = 10, gymName, avgRating, page = 1, limit = 10 } = params;

  // logic for lat and lng rounding to 2 decimal places (Michael's Requirement)
  const lat = parseFloat(Number(params.lat).toFixed(2));
  const lng = parseFloat(Number(params.lng).toFixed(2));
  
  const offset = (radius / 111); 

  const whereCondition: any = {
    latitude: { gte: lat - offset, lte: lat + offset },
    longitude: { gte: lng - offset, lte: lng + offset },
    isApproved: true,
    ...(gymName && { gymName: { contains: gymName, mode: 'insensitive' } }),
    ...(avgRating && { rating: { gte: Number(avgRating) } }),
  };

  
  const gymsInDb = await prisma.gym.findMany({
    where: whereCondition,
    include: {
      trainers: {
        include: { user: { select: { fullName: true, image: true } } }
      }
    },
    orderBy: { updatedAt: 'desc' }
  });

  // 30 days freshness check
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  

  const isDataFresh = gymsInDb.length > 0 && gymsInDb[0].updatedAt >= thirtyDaysAgo;


  if (gymsInDb.length >= 10 && isDataFresh) {
    console.log('--- Serving from local DB (Sufficient & Fresh data) ---');
    
   
    const skip = (Number(page) - 1) * Number(limit);
    const take = Number(limit);
    const paginatedGyms = gymsInDb.slice(skip, skip + take);

    return formatPaginationResponse(paginatedGyms, gymsInDb.length, Number(page), Number(limit));
  }


  try {
    console.log('--- Not enough data or Old data. Triggering Apify ---');
   
    const freshGyms = await fetchNearbyGymsFromApify({ lat, lng, radiusKm: radius });

    if (freshGyms && freshGyms.length > 0) {
      for (const gym of freshGyms) {
        await prisma.gym.upsert({
          where: { googlePlaceId: gym.googlePlaceId },
          update: { 
            gymName: gym.gymName,
            gymAddress: gym.gymAddress,
            imageUrl: gym.imageUrl,
            rating: gym.rating,
            reviewsCount: gym.reviewsCount,
            website: gym.website,
            phone: gym.phone,
            updatedAt: new Date() 
          },
          create: { ...gym }
        });
      }
    }
  } catch (error) {
    console.error('Apify sync error, continuing with available records');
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
    take: Number(limit),
    orderBy: { updatedAt: 'desc' }
  });

  return formatPaginationResponse(finalGyms, finalTotal, Number(page), Number(limit));
};

const getNearbyGymsForAuthFromDbAndApify = async (userId: string, params: any) => {

  const result = await getNearbyGymsFromDbAndApify(params);

  if (!result.data || result.data.length === 0) return result;


  const favoriteGyms = await prisma.favoriteGyms.findMany({
    where: { userId, googlePlaceId: { in: result.data.map((g: any) => g.googlePlaceId) } },
    select: { googlePlaceId: true }
  });

  const favoriteSet = new Set(favoriteGyms.map(f => f.googlePlaceId));

  // isFavorite and Affiliated Trainers (Michael's Requirement)
  const enrichedData = result.data.map((gym: any) => ({
    ...gym,
    isFavorite: favoriteSet.has(gym.googlePlaceId),
    affiliatedTrainers: gym.trainers.map((t: any) => ({
      trainerId: t.userId,
      name: t.user.fullName,
      image: t.user.image
    }))
  }));

  return {
    ...result,
    data: enrichedData
  };
};

const searchAndSyncGyms = async (params: any) => {
  const { latitude, longitude, radius = 10, gymName } = params;
  const userLat = Number(latitude);
  const userLng = Number(longitude);
  const offset = (radius / 111);

  const gymsInDb = await prisma.gym.findMany({
    where: {
      latitude: { gte: userLat - offset, lte: userLat + offset },
      longitude: { gte: userLng - offset, lte: userLng + offset },
      ...(gymName && { gymName: { contains: gymName, mode: 'insensitive' } }),
    }
  });


  if (gymsInDb.length < 5) {
    try {
      const freshGyms = await fetchNearbyGymsFromApify(params);
      for (const gym of freshGyms) {
        await prisma.gym.upsert({
          where: { googlePlaceId: gym.googlePlaceId },
          update: { ...gym },
          create: { ...gym }
        });
      }
  
      return await prisma.gym.findMany({
        where: {
          latitude: { gte: userLat - offset, lte: userLat + offset },
          longitude: { gte: userLng - offset, lte: userLng + offset },
        }
      });
    } catch (e) {
      return gymsInDb; 
    }
  }
  return gymsInDb;
};


const affiliateTrainerWithGym = async (userId: string, googlePlaceId: string) => {
  const gym = await prisma.gym.findUnique({
    where: { googlePlaceId }
  });

  if (!gym) throw new Error("Gym not found in database. Sync might have failed.");

  const updatedTrainer = await prisma.trainer.update({
    where: { userId },
    data: { gymId: gym.id }
  });

  return { message: "Trainer affiliated successfully", gym };
};


const addManualGymAndAffiliate = async (userId: string, data: any) => {
  const { gymName, gymAddress, latitude, longitude, imageUrl, website, phone } = data;

  const manualPlaceId = `manual_${Date.now()}_${userId}`;

  return await prisma.$transaction(async (tx) => {
    const newGym = await tx.gym.create({
      data: {
        gymName,
        gymAddress,
        latitude: Number(latitude),
        longitude: Number(longitude),
        googlePlaceId: manualPlaceId,
        source: "MANUAL",
        isApproved: true,
        imageUrl: imageUrl || null,
        website: website || null,
        phone: phone || null,
      }
    });

    await tx.trainer.update({
      where: { userId },
      data: { gymId: newGym.id }
    });

    return newGym;
  });
};







export const gymService = {
  getNearbyGymsFromDbAndApify,
  getNearbyGymsForAuthFromDbAndApify,addManualGymAndAffiliate,affiliateTrainerWithGym,searchAndSyncGyms
};