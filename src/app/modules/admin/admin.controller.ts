import httpStatus from 'http-status';
import sendResponse from '../../utils/sendResponse';
import catchAsync from '../../utils/catchAsync';
import { adminService } from './admin.service';
import { ISearchAndFilterOptions } from '../../interface/pagination.type';
import { uploadFileToS3 } from '../../utils/multipleFile';


const getDashboardStats = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getDashboardStatsFromDb(user.id,
    req.query.earningsYear as string,
    req.query.usersYear as string
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Dashboard stats retrieved successfully',
    data: result,
  });
});

const getAllUsers = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getAllUsersFromDb(user.id, req.query as ISearchAndFilterOptions);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User list retrieved successfully',
    data: result.data,
    meta: result.meta,
  });
});

const getAUser = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getAUsersFromDb(user.id, req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User details retrieved successfully',
    data: result,
  });
});

const getAllTrainers = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getAllTrainersFromDb(user.id, req.query as ISearchAndFilterOptions);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Trainer list retrieved successfully',
    data: result.data,
    meta: result.meta,
  });
});

const getAllPosts = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getAllPostsFromDb(user.id, req.query as ISearchAndFilterOptions);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Post list retrieved successfully',
    data: result.data,
    meta: result.meta,
  });
});

const getAllProducts = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getAllProductsFromDb(user.id, req.query as ISearchAndFilterOptions);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Product list retrieved successfully',
    data: result.data,
    meta: result.meta,
  });
});

const updateProductVisibility = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.updateProductVisibilityIntoDb(
    user.id,
    req.params.id,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Product visibility updated successfully',
    data: result,
  });
});

const updateTrainerStatus = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.updateTrainerStatusIntoDb(
    user.id,
    req.params.id,
    // req.body,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Trainer status updated successfully',
    data: result,
  });
});

const updateTrainerCertificationStatus = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.updateTrainerCertificationStatusIntoDb(
    user.id,
    req.params.id,
    req.body.certificationId,
    req.body.acceptance,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Trainer certification status updated successfully',
    data: result,
  });
});

const getATrainer  = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getATrainerFromDb(user.id, req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Trainer details retrieved successfully',
    data: result,
  });
});

const getAllOrders = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getAllOrdersFromDb(user.id, req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Order list retrieved successfully',
    data: result,
  });
});

const getAOrder  = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getAOrderFromDb(user.id, req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Order details retrieved successfully',
    data: result,
  });
});

const getAllNewsletterSubscribers = catchAsync(async (req, res) => {
  
  const result = await adminService.getAllNewsletterSubscribersFromDb(req.query as ISearchAndFilterOptions);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Newsletter Subscribers list retrieved successfully',
    data: result.data,
    meta: result.meta,
  });
});

const getAllAdmins = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.getAllAdminsFromDb(user.id, req.query as ISearchAndFilterOptions);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Admin list retrieved successfully',
    data: result.data,
    meta: result.meta,
  });
});


const createAdmin = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.createAdminIntoDb(
    user.id,
    req.body,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Admin created successfully',
    data: result,
  });
});

const updateUserStatus = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.updateUserStatusIntoDb(
    req.params.id,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Admin updated successfully',
    data: result,
  });
});

const updatePostStatus = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.updatePostStatusIntoDb(
    user.id,
    req.params.id,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Post status updated successfully',
    data: result,
  });
});

const deleteAdmin = catchAsync(async (req, res) => {
  const user = req.user as any;
  const result = await adminService.deleteAdminItemFromDb(
    user.id,
    req.params.id,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Admin deleted successfully',
    data: result,
  });
});
const toggleProductVisibility = catchAsync(async (req, res) => {
  const { id } = req.params; 
  const result = await adminService.toggleProductVisibilityFromDb(id);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: `Product ${result.isActive ? 'unblocked' : 'blocked'} successfully`,
    data: result,
  });
});
const getUniqueCertOrgs = catchAsync(async (req, res) => {
  const result = await adminService.getAllUniqueCertOrgsFromDb();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Unique certification organizations retrieved',
    data: result,
  });
});
const cleanupDatabase = catchAsync(async (req, res) => {
  const result = await adminService.cleanupOrphanedTrainerData();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Orphaned data cleaned up successfully',
    data: result,
  });
});



const updateUserFromAdmin = catchAsync(async (req, res) => {
  const targetUserId = req.params.id;
  const bodyData = req.body; 
  const file = req.file;


  if (file) {
    const uploadedFile = await uploadFileToS3(file, 'user-profile-images');
    bodyData.image = (uploadedFile as any).url || uploadedFile; 
  }

  const result = await adminService.updateUserFromAdmin(targetUserId, bodyData);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User details updated successfully',
    data: result,
  });
});


const getSearchTrends = catchAsync(async (req, res) => {
  const result = await adminService.getSearchTrendsFromDb(
    req.query as ISearchAndFilterOptions
  );
  
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Search trends and history retrieved successfully',
    data: result,
  });
});


const resetUserPasswordFromAdmin = catchAsync(async (req, res) => {
  const result = await adminService.resetUserPasswordFromAdmin(req.params.id, req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'User password has been reset',
    data: result,
  });
});
export const adminController = {
  toggleProductVisibility,
  getDashboardStats,
  getAllUsers,
  getSearchTrends,
  getAUser,
  getAllTrainers,
  getAllPosts,
  getAllProducts,
  updateProductVisibility,
  updateTrainerStatus,
  updateTrainerCertificationStatus,
  getATrainer,
  getAllOrders,
  getAOrder,
  getAllNewsletterSubscribers,
  getAllAdmins,
  createAdmin,
  updateUserStatus,
  updatePostStatus,
  deleteAdmin,
  getUniqueCertOrgs,
  cleanupDatabase,
  updateUserFromAdmin,
  resetUserPasswordFromAdmin,
};
