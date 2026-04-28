import express from 'express';
import auth from '../../middlewares/auth';
import validateRequest from '../../middlewares/validateRequest';
import { gymController } from './gym.controller';
import { gymValidation } from './gym.validation';
import { UserRoleEnum } from '@prisma/client';
import { multerUploadMultiple } from '../../utils/multipleFile';
import { parseBody } from '../../middlewares/parseBody';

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
router.post(
  '/manual-add',
  auth(UserRoleEnum.TRAINER),
  multerUploadMultiple.single('gymImage'), 
  parseBody,
  gymController.addManualGym
);
export const gymRoutes = router;
