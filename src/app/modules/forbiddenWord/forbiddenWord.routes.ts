import express from 'express';
import auth from '../../middlewares/auth';
import { UserRoleEnum } from '@prisma/client';
import { forbiddenWordController } from './forbiddenWord.controller';

const router = express.Router();

router.post('/', auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN), forbiddenWordController.addWord);
router.get('/', auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN), forbiddenWordController.getAllWords);
router.delete('/:id', auth(UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN), forbiddenWordController.deleteWord);

export const forbiddenWordRoutes = router;