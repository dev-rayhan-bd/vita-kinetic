import { User, UserRoleEnum } from '@prisma/client';
import express from 'express';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { adminController } from './admin.controller';
import { adminValidation } from './admin.validation';
import { multerUploadMultiple } from '../../utils/multipleFile';
import { parseBody } from '../../middlewares/parseBody';

const router = express.Router();

router.get(
  '/dashboard-stats',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getDashboardStats,
);

router.get(
  '/users',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getAllUsers,
);
router.get(
  '/users/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getAUser,
);

router.get(
  '/trainers',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getAllTrainers,
);

router.get(
  '/posts',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getAllPosts,
)

router.get(
  '/products',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getAllProducts,
)


router.patch(
  '/products/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  // validateRequest(adminValidation.updateProductVisibilitySchema),
  adminController.updateProductVisibility,
)

router.patch(
  '/trainers/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  // validateRequest(adminValidation.updateTrainerStatusSchema),
  adminController.updateTrainerStatus,
)

router.patch(
  '/trainers/certification/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  validateRequest(adminValidation.updateTrainerCertificationStatusSchema),
  adminController.updateTrainerCertificationStatus,
)

router.get(
  '/trainers/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getATrainer,
);

router.get(
  '/orders',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getAllOrders,
);
router.get(
  '/orders/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getAOrder,
);

router.get(
  '/newsletter-subscribers',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getAllNewsletterSubscribers,
);

router.patch(
  '/users/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.updateUserStatus,
);

router.patch(
  '/posts/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.updatePostStatus,
);

router.get(
  '/all-admins',
  auth(UserRoleEnum.SUPER_ADMIN),
  adminController.getAllAdmins,
)

router.post(
  '/add-new-admin',
  auth(UserRoleEnum.SUPER_ADMIN),
  validateRequest(adminValidation.createAdminSchema),
  adminController.createAdmin,
);

router.delete('/all-admins/:id', auth(UserRoleEnum.SUPER_ADMIN), adminController.deleteAdmin);
router.patch(
  '/products/toggle-status/:id',
  auth(UserRoleEnum.ADMIN, UserRoleEnum.SUPER_ADMIN),
  adminController.toggleProductVisibility,
);
router.get(
  '/unique-cert-orgs',
  // auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getUniqueCertOrgs
);

router.post(
  '/db-cleanup',
  auth(UserRoleEnum.SUPER_ADMIN), 
  adminController.cleanupDatabase,
);

router.get(
  '/search-trends',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  adminController.getSearchTrends
);


router.patch(
  '/update-user/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  multerUploadMultiple.single('image'), 
  parseBody,                         
  validateRequest(adminValidation.updateUserSchema),
  adminController.updateUserFromAdmin
);

router.patch(
  '/reset-password/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  validateRequest(adminValidation.resetPasswordSchema),
  adminController.resetUserPasswordFromAdmin
);


export const adminRoutes = router;
