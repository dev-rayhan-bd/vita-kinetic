import express from 'express';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { gymController } from './gym.controller';
import { gymValidation } from './gym.validation';
import { UserRoleEnum } from '@prisma/client';

const router = express.Router();

router.get(
  '/nearby-gyms',
  validateRequest(gymValidation.nearbyGymsSchema),
  gymController.getNearbyGyms,
);

router.get(
  '/nearby-gyms-auth',
  auth(),
  validateRequest(gymValidation.nearbyGymsSchema),
  gymController.getNearbyGymsAuth,
);

router.get('/search', auth(), gymController.searchGyms);
router.patch('/affiliate', auth(UserRoleEnum.TRAINER), gymController.affiliateExisting);
router.post('/manual-add', auth(UserRoleEnum.TRAINER), gymController.addManual); 
export const gymRoutes = router;
