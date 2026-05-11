// import axios from 'axios';

// import httpStatus from 'http-status';
// import config from '../../config';
// import AppError from '../errors/AppError';

// export const fetchNearbyGymsFromApify = async ({ lat, lng, radiusKm = 10 }: any) => {
//   const apifyToken = config.apify?.token;
//   const apifyActorId = config.apify?.actor_id;

//   if (!apifyToken || !apifyActorId) {
//     throw new AppError(httpStatus.BAD_REQUEST, 'Apify configuration missing.');
//   }

//   const actorInput = {
//     customGeolocation: {
//       type: 'Point',
//       coordinates: [lng.toString(), lat.toString()],
//       radiusKm,
//     },
//     searchStringsArray: ['gym', 'fitness center'],
//     maxResults: 20,
//   };

//   try {
//     const { data: runData } = await axios.post(
//       `https://api.apify.com/v2/acts/${apifyActorId}/runs`, 
//       actorInput, 
//       { headers: { Authorization: `Bearer ${apifyToken}` } }
//     );

//     const runId = runData.data.id;
//     let status = runData.data.status;

//     // Wait for Apify to finish
//     while (status !== 'SUCCEEDED' && status !== 'FAILED') {
//       await new Promise(res => setTimeout(res, 3000));
//       const { data: checkData } = await axios.get(`https://api.apify.com/v2/acts/${apifyActorId}/runs/${runId}`, {
//         headers: { Authorization: `Bearer ${apifyToken}` }
//       });
//       status = checkData.data.status;
//     }

//     if (status === 'FAILED') return [];

//     const datasetId = runData.data.defaultDatasetId;
//     const { data: items } = await axios.get(`https://api.apify.com/v2/datasets/${datasetId}/items`, {
//       headers: { Authorization: `Bearer ${apifyToken}` }
//     });


//     return items.map((item: any) => ({
//       gymName: item.title || item.name || 'Unknown Gym',
//       gymAddress: item.address || '',
//       googlePlaceId: item.placeId || item.place_id || item.googlePlaceId,
//       latitude: item.location?.lat || item.latitude || 0,
//       longitude: item.location?.lng || item.longitude || 0,
//       imageUrl: item.imageUrl || null,
//       rating: item.totalScore || 0,
//       reviewsCount: item.reviewsCount || 0,
//       website: item.website || null,
//       phone: item.phone || null,
      
//     })).filter((g: any) => g.googlePlaceId);

//   } catch (error) {
//     console.error('Apify Fetch Error:', error);
//     return [];
//   }
// };
import axios from 'axios';
import httpStatus from 'http-status';
import config from '../../config';
import AppError from '../errors/AppError';

export const fetchNearbyGymsFromApify = async ({ lat, lng, radiusKm = 10 }: any) => {
  const apifyToken = config.apify?.token;
  const apifyActorId = config.apify?.actor_id;

  if (!apifyToken || !apifyActorId) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Apify configuration missing.');
  }



  

const actorInput = {
    customGeolocation: {
      type: 'Point',
      coordinates: [lng.toString(), lat.toString()],
      radiusKm,
    },
    searchStringsArray: ['gym', 'fitness center'],
    maxResults: 40, 
    maxCrawledPlacesPerSearch: 20,
    includeWebResults: false, 
};





  try {
    console.log(`--- Starting Apify Run for Lat: ${lat}, Lng: ${lng} ---`);
    
    const { data: runData } = await axios.post(
      `https://api.apify.com/v2/acts/${apifyActorId}/runs`, 
      actorInput, 
      { headers: { Authorization: `Bearer ${apifyToken}` } }
    );

    const runId = runData.data.id;
    let status = runData.data.status;


    let attempts = 0;
    const maxAttempts = 20; // highest wait time is 60 seconds (3sec * 20 attempts = 60sec)

    while (status !== 'SUCCEEDED' && status !== 'FAILED' && attempts < maxAttempts) {
      await new Promise(res => setTimeout(res, 3000));
      const { data: checkData } = await axios.get(
        `https://api.apify.com/v2/acts/${apifyActorId}/runs/${runId}`, 
        { headers: { Authorization: `Bearer ${apifyToken}` } }
      );
      status = checkData.data.status;
      attempts++;
    }

    if (status !== 'SUCCEEDED') {
      console.error(`Apify run did not succeed. Status: ${status}`);
      return [];
    }


    const datasetId = runData.data.defaultDatasetId;
    const { data: items } = await axios.get(
      `https://api.apify.com/v2/datasets/${datasetId}/items`, 
      { headers: { Authorization: `Bearer ${apifyToken}` } }
    );

    console.log(`--- Apify fetched ${items.length} gyms successfully ---`);

    return items.map((item: any) => ({
      gymName: item.title || item.name || 'Unknown Gym',
      gymAddress: item.address || '',
      googlePlaceId: item.placeId || item.place_id || item.googlePlaceId,
      latitude: item.location?.lat || item.latitude || 0,
      longitude: item.location?.lng || item.longitude || 0,
      imageUrl: item.imageUrl || null,
      rating: item.totalScore || 0,
      reviewsCount: item.reviewsCount || 0,
      website: item.website || null,
      phone: item.phone || null,
      source: "APIFY"
    })).filter((g: any) => g.googlePlaceId);

  } catch (error: any) {
    console.error('Apify Fetch Error:', error?.response?.data || error.message);
    return [];
  }
};