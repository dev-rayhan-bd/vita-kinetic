import express from 'express';
import { visitorController } from './visitor.controller';
import auth from '../../middlewares/auth';

const router = express.Router();

// Track visitor - no auth required, but will capture userId if authenticated
router.get('/track', visitorController.trackVisitor);

// Get visitor stats - admin only
router.get(
  '/stats',
  auth('ADMIN'),
  visitorController.getVisitorStats,
);

export const visitorRoutes = router;
