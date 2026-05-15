import express from 'express';
import auth from '../../middlewares/auth';
import { UserRoleEnum } from '@prisma/client';
import { moderationController } from './moderation.controller';

const router = express.Router();


router.post('/report', auth(), moderationController.reportMessage);


router.get('/reports', auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN), moderationController.getAllReports);
router.delete('/message/:chatId', auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN), moderationController.deleteMessage);
router.patch('/block-user/:userId', auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN), moderationController.blockUser);
router.get('/reasons', auth(), moderationController.getReasons);

router.post('/reasons', auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN), moderationController.addReason);
router.delete(
  '/reasons/:id', 
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN), 
  moderationController.deleteReason
);
router.patch(
  '/reports/:id/status', 
  auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN), 
  moderationController.updateStatus
);
export const moderationRoutes = router;