import { z } from 'zod';
import prisma from '../../utils/prisma';
import httpStatus from 'http-status';
import AppError from '../../errors/AppError';

const createSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required'),
    description: z.string().optional(),
  }),
});

const updateSchema = z.object({
  body: z.object({
    name: z.string().optional(),
    description: z.string().optional(),
  }),
});

const updateTrainerStatusSchema = z.object({
  body: z.object({
    isProfileComplete: z.boolean({
      required_error: 'isProfileComplete status is required',
    }),
  }),
});

const updateTrainerCertificationStatusSchema = z.object({
  body: z.object({
    certificationId: z.string({
      required_error: 'Certification ID is required',
    }),
    acceptance: z.boolean({
      required_error: 'Acceptance status is required',
    }),
  }),
});

const updateProductVisibilitySchema = z.object({
  body: z.object({
    isActive: z.boolean({
      required_error: 'isActive status is required',
    }),
  }),
});

const createAdminSchema = z.object({
  body: z.object({
    fullName: z.string().min(1, 'Name is required'),
    email: z.string().email('Invalid email address'),
    password: z.string().min(6, 'Password must be at least 6 characters long'),
  }),
});
// src/app/modules/admin/admin.service.ts

const toggleProductStatus = async (productId: string) => {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  
  if (!product) {
    throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
  }


  return await  prisma.product.update({
    where: { id: productId },
    data: {
      isActive: !product.isActive,
    },
  });
};



const updateUserSchema = z.object({
  body: z.object({
    fullName: z.string().optional(),
    phoneNumber: z.string().optional(),
    role: z.enum(['ADMIN', 'TRAINER', 'MEMBER']).optional(),
    status: z.enum(['ACTIVE', 'PENDING', 'BLOCKED']).optional(),
  }),
});

const resetPasswordSchema = z.object({
  body: z.object({
    password: z.string().min(6, 'Password must be at least 6 characters long'),
  }),
});

export const adminValidation = {
  createSchema,
  updateSchema,
  updateTrainerStatusSchema,
  updateProductVisibilitySchema,
  createAdminSchema,
  updateTrainerCertificationStatusSchema,
  updateUserSchema,
  resetPasswordSchema,
};
