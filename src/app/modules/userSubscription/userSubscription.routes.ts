import { UserRoleEnum } from '@prisma/client';
import express, { Request, Response } from 'express';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { userSubscriptionController } from './userSubscription.controller'; 
import { userSubscriptionValidation } from './userSubscription.validation';
import checkSubscriptionForTrainers from '../../middlewares/checkSubscriptionForSalonOwners';
import prisma from '../../utils/prisma';

const router = express.Router();

router.post(
  '/',
  auth(UserRoleEnum.TRAINER),
  validateRequest(userSubscriptionValidation.createSchema),
  userSubscriptionController.createUserSubscription,
);

router.get(
  '/',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  userSubscriptionController.getUserSubscriptionList,
);

router.post(
  '/create-checkout-session',
  auth(UserRoleEnum.TRAINER),
  validateRequest(userSubscriptionValidation.createCheckoutSessionSchema),
  userSubscriptionController.createCheckoutSession,
);

router.get(
  '/payment-method/:sessionId',
  auth(UserRoleEnum.TRAINER),
  userSubscriptionController.getPaymentMethodFromSession,
);

router.get(
  '/own-plan',
  auth(UserRoleEnum.TRAINER),
  userSubscriptionController.getOwnSubscriptionPlan,
);

router.get(
  '/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  userSubscriptionController.getUserSubscriptionById,
);

router.put(
  '/renew-plan/:id',
  auth(UserRoleEnum.TRAINER),
  validateRequest(userSubscriptionValidation.updateSchema),
  userSubscriptionController.updateUserSubscription,
);

router.patch(
  '/cancel-automatic-renewal/:id',
  auth(UserRoleEnum.TRAINER),
  checkSubscriptionForTrainers(),
  userSubscriptionController.cancelAutomaticRenewal,
);

router.delete(
  '/:id',
  auth(UserRoleEnum.TRAINER),
  userSubscriptionController.deleteUserSubscription,
);
router.delete(
  '/admin/:id',
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN),
  userSubscriptionController.deleteUserSubscriptionForCustomer,
);

router.post(
  '/create-portal-session',
  auth(UserRoleEnum.TRAINER,UserRoleEnum.MEMBER), 
  userSubscriptionController.createPortalSession
);




// router.get('/', async (req: Request, res: Response) => {
//   try {
   
//     const allSubscriptions = await prisma.userSubscription.findMany({
//       select: { id: true, userId: true }
//     });

//     let deletedCount = 0;
//     for (const sub of allSubscriptions) {
//       const userExists = await prisma.user.findUnique({
//         where: { id: sub.userId }
//       });

//       if (!userExists) {
//         await prisma.userSubscription.delete({
//           where: { id: sub.id }
//         });
//         deletedCount++;
//       }
//     }
   

//     res.send({
//       Message: 'VitaKinetic server is live.',
//       CleanupStatus: `Deleted ${deletedCount} orphaned subscriptions successfully.`
//     });
//   } catch (error) {
//     res.status(500).send({ error: "Cleanup failed", details: error });
//   }
// });



export const userSubscriptionRoutes = router;
