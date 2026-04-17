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
    maxResults: 20,
  };

  try {
    const { data: runData } = await axios.post(
      `https://api.apify.com/v2/acts/${apifyActorId}/runs`, 
      actorInput, 
      { headers: { Authorization: `Bearer ${apifyToken}` } }
    );

    const runId = runData.data.id;
    let status = runData.data.status;

    // Wait for Apify to finish
    while (status !== 'SUCCEEDED' && status !== 'FAILED') {
      await new Promise(res => setTimeout(res, 3000));
      const { data: checkData } = await axios.get(`https://api.apify.com/v2/acts/${apifyActorId}/runs/${runId}`, {
        headers: { Authorization: `Bearer ${apifyToken}` }
      });
      status = checkData.data.status;
    }

    if (status === 'FAILED') return [];

    const datasetId = runData.data.defaultDatasetId;
    const { data: items } = await axios.get(`https://api.apify.com/v2/datasets/${datasetId}/items`, {
      headers: { Authorization: `Bearer ${apifyToken}` }
    });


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
      
    })).filter((g: any) => g.googlePlaceId);

  } catch (error) {
    console.error('Apify Fetch Error:', error);
    return [];
  }
};