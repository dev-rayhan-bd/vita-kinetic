import httpStatus from 'http-status';
import sendResponse from '../../utils/sendResponse';
import catchAsync from '../../utils/catchAsync';
import { gymService } from './gym.service';






// const getNearbyGyms = catchAsync(async (req, res) => {
//   const lat = Array.isArray(req.query.latitude)
//     ? String(req.query.latitude[0])
//     : String(req.query.latitude);
//   const lng = Array.isArray(req.query.longitude)
//     ? String(req.query.longitude[0])
//     : String(req.query.longitude);
//   const radiusKm = req.query.radiusKm
//     ? Number(req.query.radiusKm)
//     : undefined;
//   const gymName = Array.isArray(req.query.gymName)
//     ? String(req.query.gymName[0])
//     : req.query.gymName
//       ? String(req.query.gymName)
//       : undefined;
//   const avgRating = req.query.avgRating
//     ? Number(req.query.avgRating)
//     : undefined;

//   const result = await gymService.getNearbyGymsFromDbAndApify({
//     lat,
//     lng,
//     radiusKm,
//     gymName,
//     avgRating,
//   });

//   sendResponse(res, {
//     statusCode: httpStatus.OK,
//     success: true,
//     message: 'Nearby gyms retrieved successfully',
//     data: result,
//   });
// });
const getNearbyGyms = catchAsync(async (req, res) => {
  const result = await gymService.getNearbyGymsFromDbAndApify({
  
    lat: req.query.latitude as string,
    lng: req.query.longitude as string,

   
    radiusKm: req.query.radiusKm ? Number(req.query.radiusKm) : 10,

  
    gymName: req.query.gymName as string,

    avgRating: req.query.avgRating ? Number(req.query.avgRating) : undefined,
     page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });
  
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Nearby gyms retrieved successfully',
    data: result,
  });
});

const getNearbyGymsAuth = catchAsync(async (req, res) => {
  const user = req.user as any;

  const result = await gymService.getNearbyGymsForAuthFromDbAndApify(user.id, {

    lat: req.query.latitude as string,
    lng: req.query.longitude as string,
    
  
    radiusKm: req.query.radiusKm ? Number(req.query.radiusKm) : 10,
    
  
    gymName: req.query.gymName as string,
    
 
    avgRating: req.query.avgRating ? Number(req.query.avgRating) : undefined,
     page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 10,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Nearby gyms with favorite status retrieved successfully',
    data: result,
  });
});
// const getNearbyGymsAuth = catchAsync(async (req, res) => {
//   const user = req.user as any;
//   const lat = Array.isArray(req.query.latitude)
//     ? String(req.query.latitude[0])
//     : String(req.query.latitude);
//   const lng = Array.isArray(req.query.longitude)
//     ? String(req.query.longitude[0])
//     : String(req.query.longitude);
//   const radiusKm = req.query.radiusKm
//     ? Number(req.query.radiusKm)
//     : undefined;
//   const gymName = Array.isArray(req.query.gymName)
//     ? String(req.query.gymName[0])
//     : req.query.gymName
//       ? String(req.query.gymName)
//       : undefined;
//   const avgRating = req.query.avgRating
//     ? Number(req.query.avgRating)
//     : undefined;

//   const result = await gymService.getNearbyGymsForAuthFromDbAndApify(user.id, {
//     lat,
//     lng,
//     radiusKm,
//     gymName,
//     avgRating,
//   });

//   sendResponse(res, {
//     statusCode: httpStatus.OK,
//     success: true,
//     message: 'Nearby gyms retrieved successfully',
//     data: result,
//   });
// });

const searchGyms = catchAsync(async (req, res) => {
  const result = await gymService.searchAndSyncGyms(req.query);
  sendResponse(res, { statusCode: 200, success: true, data: result });
});


const affiliateExisting = catchAsync(async (req, res) => {
  const result = await gymService.affiliateTrainerWithGym(req.user.id, req.body.googlePlaceId);
  sendResponse(res, { statusCode: 200, success: true, data: result });
});


const addManual = catchAsync(async (req, res) => {
  const result = await gymService.createManualGymAndAffiliate(req.user.id, req.body);
  sendResponse(res, { statusCode: 201, success: true, data: result });
});
export const gymController = {
  getNearbyGyms,
  getNearbyGymsAuth,searchGyms,affiliateExisting,addManual
};