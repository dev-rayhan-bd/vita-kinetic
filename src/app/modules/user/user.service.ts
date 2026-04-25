import { appliedReferralController } from './../appliedReferral/appliedReferral.controller';
import { User, UserStatus, UserRoleEnum, PlatFormType } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import httpStatus from 'http-status';
import { Secret } from 'jsonwebtoken';
import config from '../../../config';
import AppError from '../../errors/AppError';
import emailSender from '../../utils/emailSender';
import { generateToken, refreshToken } from '../../utils/generateToken';
import prisma from '../../utils/prisma';
import Stripe from 'stripe';
import generateOtpToken from '../../utils/generateOtpToken';
import verifyOtp from '../../utils/verifyOtp';
import { image } from 'pdfkit';
import { notificationService } from '../notification/notification.service';
import { on } from 'node:events';
import { deleteFileFromSpace } from '../../utils/deleteImage';

// Initialize Stripe with your secret API key
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

interface UserWithOptionalPassword extends Omit<User, 'password'> {
  password?: string;
}

const sendEmail = async (to: string, subject: string, html: string) => {
  await emailSender(subject, to, html);
};

const registerUserIntoDB = async (payload: {
  fullName: string;
  email: string;
  password: string;
  phoneNumber: string;
  role?: UserRoleEnum;
}) => {
  // 1. Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email: payload.email },
  });
  if (existingUser?.isDeleted) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'You cannot register with this email. Please contact support.',
    );
  }

  if (existingUser) {
    if (existingUser.isVerified === false) {
      // send OTP email inside transaction so failures roll back DB changes
      const { otp, otpToken } = generateOtpToken(payload.email);
      await emailSender(
        'Verify Your Email',
        existingUser.email,
        `
        <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
          <table width="100%" style="border-collapse: collapse;">
            <tr>
              <td style="background-color: #8FAF9A; padding: 20px; text-align: center; color: #000000; border-radius: 10px 10px 0 0;">
                <h2 style="margin: 0; font-size: 24px;">Verify your email</h2>
              </td>
            </tr>
            <tr>
              <td style="padding: 20px;">
                <p style="font-size: 16px; margin: 0;">Hello <strong>${existingUser.fullName}</strong>,</p>
                <p style="font-size: 16px;">Please verify your email.</p>
                <div style="text-align: center; margin: 20px 0;">
                  <p style="font-size: 18px;">Your OTP is: <span style="font-weight:bold">${otp}</span><br/> This OTP will expire in 5 minutes.</p>
                </div>
                <p style="font-size: 14px; color: #555;">If you did not request this change, please ignore this email.</p>
                <p style="font-size: 16px; margin-top: 20px;">Thank you,<br>VitaKinetic Team</p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #f5f5f5; padding: 15px; text-align: center; font-size: 12px; color: #888; border-radius: 0 0 10px 10px;">
                <p style="margin: 0;">&copy; ${new Date().getFullYear()} VitaKinetic Marketplace. All rights reserved.</p>
              </td>
            </tr>
          </table>
        </div>
        `,
      );

      const hashedPassword = await bcrypt.hash(payload.password, 12);
      //update existing user info if changed
      await prisma.user.update({
        where: { email: payload.email },
        data: {
          fullName: payload.fullName,
          password: hashedPassword,
          phoneNumber: payload.phoneNumber,
        },
      });

      return otpToken;
    }
    throw new AppError(httpStatus.CONFLICT, 'User already exists!');
  }

  // 2. Hash password
  const hashedPassword = await bcrypt.hash(payload.password, 12);

  // 3. Generate OTP + token (kept for frontend)
  const { otp, otpToken } = generateOtpToken(payload.email);

  // 4. Use a transaction so any failure (including email send) rolls back DB changes
  try {
    const { user } = await prisma.$transaction(async tx => {
      // create user with status PENDING
      const createdUser = await tx.user.create({
        data: {
          fullName: payload.fullName,
          email: payload.email,
          password: hashedPassword,
          phoneNumber: payload.phoneNumber,
          status: UserStatus.PENDING,
          role: payload.role,
          isVerified: false,
        },
      });

      if (!createdUser) {
        throw new AppError(httpStatus.BAD_REQUEST, 'User not created!');
      }

      // await tx.user.update({
      //   where: { id: createdUser.id },
      //   data: { isVerified: false },
      // });

      // send OTP email inside transaction so failures roll back DB changes
      await emailSender(
        'Verify Your Email',
        createdUser.email,
        `
        <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
          <table width="100%" style="border-collapse: collapse;">
            <tr>
              <td style="background-color: #8FAF9A; padding: 20px; text-align: center; color: #000000; border-radius: 10px 10px 0 0;">
                <h2 style="margin: 0; font-size: 24px;">Verify your email</h2>
              </td>
            </tr>
            <tr>
              <td style="padding: 20px;">
                <p style="font-size: 16px; margin: 0;">Hello <strong>${createdUser.fullName}</strong>,</p>
                <p style="font-size: 16px;">Please verify your email.</p>
                <div style="text-align: center; margin: 20px 0;">
                  <p style="font-size: 18px;">Your OTP is: <span style="font-weight:bold">${otp}</span><br/> This OTP will expire in 5 minutes.</p>
                </div>
                <p style="font-size: 14px; color: #555;">If you did not request this change, please ignore this email.</p>
                <p style="font-size: 16px; margin-top: 20px;">Thank you,<br>VitaKinetic Team</p>
              </td>
            </tr>
            <tr>
              <td style="background-color: #f5f5f5; padding: 15px; text-align: center; font-size: 12px; color: #888; border-radius: 0 0 10px 10px;">
                <p style="margin: 0;">&copy; ${new Date().getFullYear()} VitaKinetic Marketplace. All rights reserved.</p>
              </td>
            </tr>
          </table>
        </div>
        `,
      );

      // return created user so outer scope can return otpToken
      return { user: createdUser };
    });

    // If transaction committed successfully, return otpToken to frontend for verification
    return otpToken;
  } catch (error) {
    // Any thrown error will have already caused the transaction to rollback.
    throw error;
  }
};

//resend verification email
const resendUserVerificationEmail = async (email: string) => {
  const userData = await prisma.user.findUnique({
    where: { email },
  });

  if (!userData) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  if (!userData.email) {
    throw new AppError(httpStatus.CONFLICT, 'Email not set for this user');
  }

  // ✅ Generate OTP and token
  const otpToken = generateOtpToken(userData.email);

  // ✅ Send email with OTP
  await emailSender(
    'Verify Your Email',
    email,
    `<div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
        <table width="100%" style="border-collapse: collapse;">
          <tr>
            <td style="background-color: #8FAF9A; padding: 20px; text-align: center; color: #000000; border-radius: 10px 10px 0 0;">
              <h2 style="margin: 0; font-size: 24px;">Verify your email</h2>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px;">
              <p style="font-size: 16px; margin: 0;">Hello <strong>${userData.fullName}</strong>,</p>
              <p style="font-size: 16px;">Please verify your email.</p>
              <div style="text-align: center; margin: 20px 0;">
                <p style="font-size: 18px;">Your OTP is: <span style="font-weight:bold">${otpToken.otp}</span><br/> This OTP will expire in 5 minutes.</p>
              </div>
              <p style="font-size: 14px; color: #555;">If you did not request this change, please ignore this email.</p>
              <p style="font-size: 16px; margin-top: 20px;">Thank you,<br>VitaKinetic</p>
            </td>
          </tr>
          <tr>
            <td style="background-color: #f5f5f5; padding: 15px; text-align: center; font-size: 12px; color: #888; border-radius: 0 0 10px 10px;">
              <p style="margin: 0;">&copy; ${new Date().getFullYear()} Barbers Team. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </div>`,
  );

  // ✅ Return token for frontend to verify later
  return otpToken; // frontend must keep this for verification
};

const getMyProfileFromDB = async (id: string) => {
  const Profile = await prisma.user.findUnique({
    where: {
      id: id,
    },
    select: {
      id: true,
      role: true,
      fullName: true,
      email: true,
      phoneNumber: true,
      address: true,
      image: true,
      bio: true,
      fitnessGoals: true,
      socialAccounts: {
        select: {
          id: true,
          platformType: true,
          platformUrl: true,
        },
      },
      // trainers: {
      //   select: {
      //     gymId: true,
      //     gym: {
      //       select: {
      //         id: true,
      //         gymName: true,
      //         googlePlaceId: true,
      //         latitude: true,
      //         longitude: true,
      //       },
      //     },
      //   },
      // },
      // isProfileComplete: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  if (!Profile) {
    throw new AppError(httpStatus.NOT_FOUND, 'Profile not found');
  }
  if(Profile.role === UserRoleEnum.ADMIN || Profile.role === UserRoleEnum.SUPER_ADMIN) {
    return {
      id: Profile.id,
      fullName: Profile.fullName,
      email: Profile.email,
      phoneNumber: Profile.phoneNumber,
      address: Profile.address,
      image: Profile.image,
    }
  }

  if(Profile.role === UserRoleEnum.TRAINER) {
    return {
      id: Profile.id,
      fullName: Profile.fullName,
      email: Profile.email,
      phoneNumber: Profile.phoneNumber,
      address: Profile.address,
      image: Profile.image,
      bio: Profile.bio,
      socialAccounts: Profile.socialAccounts,
      createdAt: Profile.createdAt,
      updatedAt: Profile.updatedAt,
    }
  }

  // const trainerProfile = Profile.trainers[0];

  return {
    ...Profile,
    // gymId: trainerProfile?.gymId || null,
    // gym: trainerProfile?.gym || null,
  };
};

const getMyTrainerProfileFromDB = async (id: string) => {
  const Profile = await prisma.trainer.findUnique({
    where: {
      userId: id,
    },
    select: {
      id: true,
      specialtyId: true,
      experienceYears: true,
      portfolio: true,
      verifiedBadge: true,
      bookingLink: true,
      certifications: {
        select: {
          id: true,
          certificationUrl: true,
          orgName: true,
          credentialNo: true,
          acceptance: true,
        },
      },
      trainerSpecialties: {
        select: {
          specialty: {
            select: {
              id: true,
              specialtyName: true,
            },
          },
        },
      },
      trainerServiceTypes: {
        select: {
          serviceType: {
            select: {
              id: true,
              serviceName: true,
            },
          },
        },
      },
      user: {
        select: {
          onBoarding: true,
          stripeAccountId: true,
          referrals: {
            select: {
              id: true,
              referralCode: true,
              // createdAt: true,
              // updatedAt: true,
              appliedReferrals: {
                select: {
                  id: true,
                  userId: true,
                  referralId: true,
                },
              },
            },
          },
          appliedReferrals: {
            select: {
              referral: {
                select: {
                  id: true,
                  referralCode: true,
                },
              },
            },
          },
        },
      },
      gym: {
        select: {
          id: true,
          gymName: true,
          gymAddress: true,
          googlePlaceId: true,
          latitude: true,
          longitude: true,
        },
      },
    },
  });
  if (!Profile) {
    throw new AppError(httpStatus.NOT_FOUND, 'Profile not found');
  }
  return {
    id: Profile.id,
    // specialtyId: Profile.specialtyId,
    experienceYears: Profile.experienceYears,
    verifiedBadge: Profile.verifiedBadge,
    certifications: Profile.certifications,
    portfolio: Profile.portfolio,
    bookingLink: Profile.bookingLink,
    specialtyName: Profile.trainerSpecialties.map(ts => ({
      id: ts.specialty.id,
      specialtyName: ts.specialty.specialtyName,
    })),
    serviceTypes: Profile.trainerServiceTypes.map(tst => ({
      id: tst.serviceType.id,
      serviceName: tst.serviceType.serviceName,
    })),
    onBoarding: Profile.user.onBoarding,
    stripeAccountId: Profile.user.stripeAccountId,
    referralCode: Profile.user.referrals[0]?.referralCode || null, // assuming one referral code per user
    gymName: Profile.gym?.gymName || null,
    gymAddress: Profile.gym?.gymAddress || null,
    googlePlaceId: Profile.gym?.googlePlaceId || null,
    latitude: Profile.gym?.latitude || null,
    longitude: Profile.gym?.longitude || null,
    appliedReferralCode:
      Profile.user.appliedReferrals[0]?.referral.referralCode || null, // assuming one applied referral code per user
    myReferralUsedCount: Profile.user.referrals.reduce((count, referral) => {
      return count + referral.appliedReferrals.length;
    }, 0),
  };
};

const getMyProfileForSellerFromDB = async (id: string) => {
  const Profile = await prisma.user.findUnique({
    where: {
      id: id,
    },
    select: {
      id: true,
    },
  });
  if (!Profile) {
    throw new AppError(httpStatus.NOT_FOUND, 'Profile not found');
  }

  // flatten the response to include sellerProfile fields at top level
  return {
    id: Profile.id,
  };
};

const updateMyProfileIntoDB = async (id: string, payload: any, role: UserRoleEnum) => {
  const userData = payload;

  // update user data
  await prisma.$transaction(async (transactionClient: any) => {
    // Update user data
    const updatedUser = await transactionClient.user.update({
      where: { id },
      data: userData,
    });

    return { updatedUser };
  });

  // Fetch and return the updated user
  const updatedUser = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      fullName: true,
      email: true,
      phoneNumber: true,
      address: true,
      bio: true,
      fitnessGoals: true,
      socialAccounts: {
        select: {
          platformType: true,
          platformUrl: true,
        },
      },
    },
  });
  if (!updatedUser) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found after update');
  }

  if (role === UserRoleEnum.SUPER_ADMIN || role === UserRoleEnum.ADMIN) {
    // For admin users, ensure the profile is marked as complete
    return {
      fullName: updatedUser.fullName,
      phoneNumber: updatedUser.phoneNumber,
      address: updatedUser.address,
    }
  }


  // const userWithOptionalPassword = updatedUser as UserWithOptionalPassword;
  // delete userWithOptionalPassword.password;

  return updatedUser;
};

const updateUserRoleStatusIntoDB = async (id: string, payload: any) => {
  const result = await prisma.user.update({
    where: {
      id: id,
    },
    data: payload,
  });
  return result;
};

// const updateTrainerProfileIntoDB = async (
//   userId: string,
//   payload: {
//     trainerSpecialty?: string[];
//     experienceYears?: number;
//     trainerServiceType?: string[];
//     bookingLink?: string;
//     certifications?: Array<{
//       certificationUrl: string;
//       orgName: string;
//       credentialNo: string;
//       acceptance?: boolean;
//     }>;
//     gymName?: string;
//     gymAddress?: string;
//     googlePlaceId?: string;
//     latitude?: number;
//     longitude?: number;
//   },
//   fileUrl: {
//     portfolio?: string[];
//   },
// ) => {
//   // 1️⃣ Find trainer by userId (ownership check)
//   const existingTrainer = await prisma.trainer.findUnique({
//     where: { userId },
//     include: {
//       gym: true,
//     },
//   });

//   if (!existingTrainer) {
//     throw new AppError(httpStatus.NOT_FOUND, 'Trainer profile not found!');
//   }

//   // 2️⃣ Build update data (partial update)
//   const updateData: any = {
//     ...(payload.experienceYears && {
//       experienceYears: payload.experienceYears,
//     }),
//     ...payload.bookingLink && { bookingLink: payload.bookingLink },
//     ...(fileUrl?.portfolio && {
//       portfolio: fileUrl.portfolio,
//     }),
//   };

//   const hasGymName = payload.gymName !== undefined;
//   const hasGymAddress = payload.gymAddress !== undefined;
//   const hasGooglePlaceId = payload.googlePlaceId !== undefined;
//   const hasLatitude = payload.latitude !== undefined;
//   const hasLongitude = payload.longitude !== undefined;

//   const hasAnyGymField =
//     hasGymName ||
//     hasGymAddress ||
//     hasGooglePlaceId ||
//     hasLatitude ||
//     hasLongitude;
//   const hasAllGymFields =
//     hasGymName &&
//     hasGymAddress &&
//     hasGooglePlaceId &&
//     hasLatitude &&
//     hasLongitude;

//   if (hasAnyGymField && !hasAllGymFields) {
//     throw new AppError(
//       httpStatus.BAD_REQUEST,
//       'gymName, gymAddress, googlePlaceId, latitude, and longitude must all be provided together.',
//     );
//   }

//   // 3️⃣ Transaction for consistency
//   const result = await prisma.$transaction(async tx => {
//     if (hasAllGymFields) {
//       const existingGym = await tx.gym.findUnique({
//         where: {
//           googlePlaceId: payload.googlePlaceId!,
//         },
//       });

//       const gym =
//         existingGym ||
//         (await tx.gym.create({
//           data: {
//             gymName: payload.gymName!,
//             gymAddress: payload.gymAddress!,
//             googlePlaceId: payload.googlePlaceId!,
//             latitude: payload.latitude!,
//             longitude: payload.longitude!,
//           },
//         }));

//       updateData.gymId = gym.id;
//     }

//     // Update trainer profile
//     const updatedTrainer = await tx.trainer.update({
//       where: { userId: existingTrainer.userId },
//       data: updateData,
//       include: {
//         trainerSpecialties: {
//           include: {
//             specialty: true,
//           },
//         },
//         trainerServiceTypes: {
//           include: {
//             serviceType: true,
//           },
//         },
//         gym: true,
//       },
//     });

//     // 4️⃣ Update service types (if provided)
//     if (payload.trainerServiceType && payload.trainerServiceType.length > 0) {
//       // Remove old mappings
//       await tx.trainerServiceType.deleteMany({
//         where: { trainerId: existingTrainer.userId },
//       });

//       // Insert new mappings
//       await tx.trainerServiceType.createMany({
//         data: payload.trainerServiceType.map(serviceTypeId => ({
//           trainerId: existingTrainer.userId,
//           serviceTypeId,
//         })),
//       });
//     }
//     // 5️⃣ Update specialties mapping if provided
//     if (payload.trainerSpecialty && payload.trainerSpecialty.length > 0) {
//       // Remove old mappings
//       await tx.trainerSpecialty.deleteMany({
//         where: { trainerId: existingTrainer.userId },
//       });
//       // Insert new mappings
//       await tx.trainerSpecialty.createMany({
//         data: payload.trainerSpecialty.map(specialtyId => ({
//           trainerId: existingTrainer.userId,
//           specialtyId,
//         })),
//       });
//     }

//     // 6️⃣ Update certifications if provided
//     if (payload.certifications && payload.certifications.length > 0) {
//       // Filter out certifications without URLs
//       const validCertifications = payload.certifications.filter(
//         cert => cert.certificationUrl && cert.certificationUrl.trim().length > 0
//       );

//       // Remove old certifications
//       await tx.trainerCertification.deleteMany({
//         where: { trainerId: existingTrainer.userId },
//       });

//       // Create new certifications only if valid ones exist
//       if (validCertifications.length > 0) {
//         await tx.trainerCertification.createMany({
//           data: validCertifications.map(cert => ({
//             trainerId: existingTrainer.userId,
//             userId,
//             certificationUrl: cert.certificationUrl,
//             orgName: cert.orgName,
//             credentialNo: cert.credentialNo,
//             acceptance: cert.acceptance ?? false,
//           })),
//         });
//       }
//     }

//     // Fetch complete trainer profile with all relations
//     const completeTrainer = await tx.trainer.findUnique({
//       where: { userId: existingTrainer.userId },
//       include: {
//         user: true,
//         gym: true,
//         trainerSpecialties: {
//           include: {
//             specialty: true,
//           },
//         },
//         trainerServiceTypes: {
//           include: {
//             serviceType: true,
//           },
//         },
//       },
//     });

//     // Fetch certifications separately
//     const certifications = await tx.trainerCertification.findMany({
//       where: { trainerId: existingTrainer.userId },
//     });

//     return {
//       ...completeTrainer,
//       certifications,
//     };
//   });

//   await notificationService.sendNotification(
//     'Profile Updated',
//     'Your trainer profile has been updated successfully.',
//     userId,
//   );

//   return result;
// };


const updateTrainerProfileIntoDB = async (
  userId: string,
  payload: {
    trainerSpecialty?: string[];
    experienceYears?: number;
    trainerServiceType?: string[];
    bookingLink?: string;
    certifications?: Array<{
      id?: string;
      certificationUrl?: string;
      orgName?: string;
      credentialNo?: string;
    }>;
    gymName?: string;
    gymAddress?: string;
    googlePlaceId?: string;
    latitude?: number;
    longitude?: number;
  },
  fileUrl: {
    portfolio?: string[];
  },
) => {
  const existingTrainer = await prisma.trainer.findUnique({
    where: { userId },
  });

  if (!existingTrainer) {
    throw new AppError(httpStatus.NOT_FOUND, 'Trainer profile not found!');
  }

  const result = await prisma.$transaction(async tx => {

    const updateData: any = {};
    if (payload.experienceYears) updateData.experienceYears = payload.experienceYears;
    if (payload.bookingLink) updateData.bookingLink = payload.bookingLink;
  
    if (fileUrl?.portfolio && fileUrl.portfolio.length > 0) {
      updateData.portfolio = [...(existingTrainer.portfolio || []), ...fileUrl.portfolio];
    }

    if (payload.gymName && payload.googlePlaceId) {
      const existingGym = await tx.gym.findUnique({ where: { googlePlaceId: payload.googlePlaceId } });
      const gym = existingGym || await tx.gym.create({
        data: {
          gymName: payload.gymName!,
          gymAddress: payload.gymAddress!,
          googlePlaceId: payload.googlePlaceId!,
          latitude: payload.latitude!,
          longitude: payload.longitude!,
        },
      });
      updateData.gymId = gym.id;
    }

    const updatedTrainer = await tx.trainer.update({
      where: { userId },
      data: updateData,
    });

  
 
if (payload.trainerServiceType) {
  await tx.trainerServiceType.deleteMany({ where: { trainerId: userId } });
  

  if (payload.trainerServiceType.length > 0) { 
    await tx.trainerServiceType.createMany({
      data: payload.trainerServiceType.map(id => ({ trainerId: userId, serviceTypeId: id }))
    });
  }
}

    // if (payload.trainerSpecialty) {
    //   await tx.trainerSpecialty.deleteMany({ where: { trainerId: userId } });
    //   await tx.trainerSpecialty.createMany({
    //     data: payload.trainerSpecialty.map(id => ({ trainerId: userId, specialtyId: id }))
    //   });
    // }
if (payload.trainerSpecialty) {
  await tx.trainerSpecialty.deleteMany({ where: { trainerId: userId } });
  
 
  if (payload.trainerSpecialty.length > 0) {
    await tx.trainerSpecialty.createMany({
      data: payload.trainerSpecialty.map(id => ({ trainerId: userId, specialtyId: id }))
    });
  }
}

    if (payload.certifications && payload.certifications.length > 0) {
      for (const cert of payload.certifications) {
        if (cert.id) {
     
          await tx.trainerCertification.update({
            where: { id: cert.id, trainerId: userId },
            data: {
              orgName: cert.orgName,
              credentialNo: cert.credentialNo,
              certificationUrl: cert.certificationUrl,
              acceptance: false,
            }
          });
        } else {
          await tx.trainerCertification.create({
            data: {
              trainerId: userId,
              userId: userId,
              certificationUrl: cert.certificationUrl!,
              orgName: cert.orgName || 'N/A',
              credentialNo: cert.credentialNo || 'N/A',
            }
          });
        }
      }
    }


    return await tx.trainer.findUnique({
      where: { userId },
      include: {
        gym: true,
        trainerSpecialties: { include: { specialty: true } },
        trainerServiceTypes: { include: { serviceType: true } },
        certifications: true,
      }
    });
  });

  await notificationService.sendNotification('Profile Updated', 'Your profile is updated.', userId);
  return result;
};


const deleteMultipleTrainerCertificationsFromDB = async (userId: string, certIds: string[]) => {

  const certs = await prisma.trainerCertification.findMany({
    where: {
      id: { in: certIds },
      trainerId: userId,
    },
  });

  if (certs.length === 0) {
    throw new AppError(httpStatus.NOT_FOUND, 'No matching certifications found or unauthorized');
  }


  for (const cert of certs) {
    if (cert.certificationUrl) {
      try {
        await deleteFileFromSpace(cert.certificationUrl);
      } catch (error) {
        console.error(`Failed to delete file from S3: ${cert.certificationUrl}`, error);
      }
    }
  }

  const deleteResult = await prisma.trainerCertification.deleteMany({
    where: {
      id: { in: certIds },
      trainerId: userId,
    },
  });

  return deleteResult;
};
;





const changePassword = async (
  user: any,
  userId: string,
  payload: {
    oldPassword: string;
    newPassword: string;
  },
) => {
  const userData = await prisma.user.findUnique({
    where: {
      id: userId,
      email: user.email,
      status: UserStatus.ACTIVE,
    },
  });
  if (!userData) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found');
  }

  if (userData.password === null) {
    throw new AppError(httpStatus.CONFLICT, 'Password not set for this user');
  }

  const isCorrectPassword: boolean = await bcrypt.compare(
    payload.oldPassword,
    userData.password,
  );

  if (!isCorrectPassword) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Incorrect old password');
  }

  const newPasswordSameAsOld: boolean = await bcrypt.compare(
    payload.newPassword,
    userData.password,
  );

  if (newPasswordSameAsOld) {
    throw new AppError(
      httpStatus.CONFLICT,
      'New password must be different from the old password',
    );
  }

  const hashedPassword: string = await bcrypt.hash(payload.newPassword, 12);

  await prisma.user.update({
    where: {
      id: userData.id,
    },
    data: {
      password: hashedPassword,
    },
  });

  return {
    message: 'Password changed successfully!',
  };
};

const forgotPassword = async (payload: { email: string }) => {
  const userData = await prisma.user.findUnique({
    where: { email: payload.email },
  });

  if (!userData) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  if (!userData.email) {
    throw new AppError(httpStatus.CONFLICT, 'Email not set for this user');
  }

  // ✅ Generate OTP + JWT token
  const otpToken = generateOtpToken(userData.email);

  // ✅ Send email
  await emailSender(
    'Reset Your Password',
    userData.email,
    `<div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
      <table width="100%" style="border-collapse: collapse;">
        <tr>
          <td style="background-color: #8FAF9A; padding: 20px; text-align: center; color: #fff; border-radius: 10px 10px 0 0;">
            <h2 style="margin: 0; font-size: 24px;">Reset Password OTP</h2>
          </td>
        </tr>
        <tr>
          <td style="padding: 20px;">
            <p style="font-size: 16px; margin: 0;">Hello <strong>${userData.fullName}</strong>,</p>
            <p style="font-size: 16px;">Please verify your email to reset your password.</p>
            <div style="text-align: center; margin: 20px 0;">
              <p style="font-size: 18px;">Your OTP is: <span style="font-weight:bold">${otpToken.otp}</span><br/>This OTP will expire in 5 minutes.</p>
            </div>
            <p style="font-size: 14px; color: #555;">If you did not request this change, please ignore this email. No further action is needed.</p>
            <p style="font-size: 16px; margin-top: 20px;">Thank you,<br>VitaKinetic</p>
          </td>
        </tr>
        <tr>
          <td style="background-color: #f5f5f5; padding: 15px; text-align: center; font-size: 12px; color: #888; border-radius: 0 0 10px 10px;">
            <p style="margin: 0;">&copy; ${new Date().getFullYear()} VitaKinetic Team. All rights reserved.</p>
          </td>
        </tr>
      </table>
    </div>`,
  );

  // ✅ Return token to frontend for later verification
  return otpToken; // frontend must send this back with OTP for verification
};

//resend otp
const resendOtpIntoDB = async (payload: { email: string }) => {
  const userData = await prisma.user.findUnique({
    where: { email: payload.email },
  });

  if (!userData) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  if (!userData.email) {
    throw new AppError(httpStatus.CONFLICT, 'Email not set for this user');
  }

  // ✅ Generate OTP + JWT token
  const otpToken = generateOtpToken(userData.email);

  // ✅ Send email
  await emailSender(
    'Reset Password OTP',
    userData.email,
    `<div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #000000; border-radius: 10px;">
      <table width="100%" style="border-collapse: collapse;">
        <tr>
          <td style="background-color: #8FAF9A; padding: 20px; text-align: center; color: #fff; border-radius: 10px 10px 0 0;">
            <h2 style="margin: 0; font-size: 24px;">Reset Password OTP</h2>
          </td>
        </tr>
        <tr>
          <td style="padding: 20px;">
            <p style="font-size: 16px; margin: 0;">Hello <strong>${userData.fullName}</strong>,</p>
            <p style="font-size: 16px;">Please verify your email to reset your password.</p>
            <div style="text-align: center; margin: 20px 0;">
              <p style="font-size: 18px;">Your OTP is: <span style="font-weight:bold">${otpToken.otp}</span><br/>This OTP will expire in 5 minutes.</p>
            </div>
            <p style="font-size: 14px; color: #555;">If you did not request this change, please ignore this email. No further action is needed.</p>
            <p style="font-size: 16px; margin-top: 20px;">Thank you,<br>VitaKinetic</p>
          </td>
        </tr>
        <tr>
          <td style="background-color: #f5f5f5; padding: 15px; text-align: center; font-size: 12px; color: #888; border-radius: 0 0 10px 10px;">
            <p style="margin: 0;">&copy; ${new Date().getFullYear()} VitaKinetic Team. All rights reserved.</p>
          </td>
        </tr>
      </table>
    </div>`,
  );

  // ✅ Return token to frontend for verification
  return otpToken;
};

const verifyOtpInDB = async (bodyData: {
  email: string;
  otp: number;
  otpToken: string;
}) => {
  const userData = await prisma.user.findUnique({
    where: { email: bodyData.email },
  });

  if (!userData) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  // Validate OTP (must include expiry check inside verifyOtp)
  const isValid = verifyOtp(bodyData.email, bodyData.otp, bodyData.otpToken);
  if (!isValid) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid or expired OTP!');
  }

  // Update user as verified and active
  const updatedUser = await prisma.user.update({
    where: { email: bodyData.email },
    data: {
      status: UserStatus.ACTIVE,
      isVerified: true,
      isProfileComplete: userData.role === UserRoleEnum.MEMBER ? true : false,
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      stripeCustomerId: true,
      isProfileComplete: true,
      role: true,
      image: true,
    },
  });

  // Ensure Stripe customer exists
  if (!updatedUser.stripeCustomerId) {
    const customer = await stripe.customers.create({
      name: updatedUser.fullName,
      email: updatedUser.email,
      address: {
        city: 'Default City',
        country: 'America', // fallback for now
      },
      metadata: {
        userId: updatedUser.id,
        role: updatedUser.role,
      },
    });

    await prisma.user.update({
      where: { id: updatedUser.id },
      data: { stripeCustomerId: customer.id },
    });

    updatedUser.stripeCustomerId = customer.id;
  }
  // 7. Issue tokens
  const accessToken = await generateToken(
    {
      id: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
      purpose: 'access',
    },
    config.jwt.access_secret as Secret,
    config.jwt.access_expires_in as string,
  );

  const refreshTokenValue = await refreshToken(
    { id: updatedUser.id, email: updatedUser.email, role: updatedUser.role, purpose: 'refresh' },
    config.jwt.refresh_secret as Secret,
    config.jwt.refresh_expires_in as string,
  );

  return {
    id: updatedUser.id,
    name: updatedUser.fullName,
    email: updatedUser.email,
    image: updatedUser.image,
    role: updatedUser.role,
    isProfileComplete: updatedUser.isProfileComplete,
    accessToken: accessToken,
    refreshToken: refreshTokenValue,
  };
};

// verify otp
const verifyOtpForgotPasswordInDB = async (payload: {
  email: string;
  otp: number;
  otpToken: string;
}) => {
  const userData = await prisma.user.findUnique({
    where: { email: payload.email },
  });

  if (!userData) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  // ✅ Verify OTP using JWT token
  const isValid = verifyOtp(payload.email, payload.otp, payload.otpToken);
  if (!isValid) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid or expired OTP!');
  }

  // ✅ Clear any existing OTP flags if needed (optional)
  await prisma.user.update({
    where: { email: payload.email },
    data: {
      isVerifiedForPasswordReset: true, // flag to allow password reset
    },
  });

  return;
};

// Define a type for the payload to improve type safety
interface SocialLoginPayload {
  fullName: string;
  email: string;
  image?: string | null;
  role?: UserRoleEnum;
  fcmToken?: string | null;
  phoneNumber?: string | null;
  address?: string | null;
   plateForm?: PlatFormType;
}

// const socialLoginIntoDB = async (payload: SocialLoginPayload) => {

//   if (
//     payload.role === UserRoleEnum.ADMIN ||
//     payload.role === UserRoleEnum.SUPER_ADMIN
//   ) {
//     throw new AppError(
//       httpStatus.FORBIDDEN,
//       'Admin accounts cannot be created via social sign-up.',
//     );
//   }


//   let userRecord = await prisma.user.findUnique({
//     where: { email: payload.email },
//   });

//   if (userRecord) {

//     if (userRecord.status === UserStatus.BLOCKED) {
//       throw new AppError(
//         httpStatus.FORBIDDEN,
//         'Your account is blocked. Please contact support.',
//       );
//     }

  
//     userRecord = await prisma.user.update({
//       where: { id: userRecord.id },
//       data: {
//         fcmToken: payload.fcmToken ?? userRecord.fcmToken,
//         image: payload.image ?? userRecord.image,
//       },
//     });
//   } else {

//     userRecord = await prisma.user.create({
//       data: {
//         fullName: payload.fullName,
//         email: payload.email,
//         image: payload.image ?? null,
//         status: UserStatus.ACTIVE,
//         role: payload.role || UserRoleEnum.MEMBER, // ডিফল্ট MEMBER
//         fcmToken: payload.fcmToken ?? null,
//         phoneNumber: payload.phoneNumber ?? null,
//         address: payload.address ?? null,
//         plateForm: payload.plateForm,
//         isVerified: true, 
    
//           isProfileComplete: (payload.role === "MEMBER" || !payload.role) ? true : false,
//       },
//     });
//   }


//   const accessToken = await generateToken(
//     {
//       id: userRecord.id,
//       email: userRecord.email,
//       role: userRecord.role,
//       purpose: 'access',
//     },
//     config.jwt.access_secret as Secret,
//     config.jwt.access_expires_in as string,
//   );

//   const refreshTokenValue = await refreshToken(
//     {
//       id: userRecord.id,
//       email: userRecord.email,
//       role: userRecord.role,
//       purpose: 'refresh',
//     },
//     config.jwt.refresh_secret as Secret,
//     config.jwt.refresh_expires_in as string,
//   );

//   // ৫. ফ্রন্টএন্ডের জন্য প্রপার রেসপন্স রিটার্ন
//   return {
//     id: userRecord.id,
//     name: userRecord.fullName,
//     email: userRecord.email,
//     role: userRecord.role,
//     image: userRecord.image,
//     isProfileComplete: userRecord.isProfileComplete,
//     accessToken,
//     refreshToken: refreshTokenValue,
//   };
// };

const socialLoginIntoDB = async (payload: SocialLoginPayload) => {

  if (
    payload.role === UserRoleEnum.ADMIN ||
    payload.role === UserRoleEnum.SUPER_ADMIN
  ) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      'Admin accounts cannot be created via social sign-up.',
    );
  }


  let userRecord = await prisma.user.findUnique({
    where: { email: payload.email },
  });

  if (userRecord) {

    if (userRecord.status === UserStatus.BLOCKED) {
      throw new AppError(
        httpStatus.FORBIDDEN,
        'Your account is blocked. Please contact support.',
      );
    }

  
    userRecord = await prisma.user.update({
      where: { id: userRecord.id },
      data: {
        fcmToken: payload.fcmToken ?? userRecord.fcmToken,
        image: payload.image ?? userRecord.image,
      },
    });
  } else {
 
    const roleToSet = payload.role || UserRoleEnum.MEMBER;
    
  
    const completeStatus = roleToSet === UserRoleEnum.MEMBER ? true : false;

    userRecord = await prisma.user.create({
      data: {
        fullName: payload.fullName,
        email: payload.email,
        image: payload.image ?? null,
        status: UserStatus.ACTIVE,
        role: roleToSet,
        fcmToken: payload.fcmToken ?? null,
        phoneNumber: payload.phoneNumber ?? null,
        address: payload.address ?? null,
        plateForm: payload.plateForm,
        isVerified: true, 
        isProfileComplete: completeStatus,
      },
    });
  }


  const accessToken = await generateToken(
    {
      id: userRecord.id,
      email: userRecord.email,
      role: userRecord.role,
      purpose: 'access',
    },
    config.jwt.access_secret as Secret,
    config.jwt.access_expires_in as string,
  );

  const refreshTokenValue = await refreshToken(
    {
      id: userRecord.id,
      email: userRecord.email,
      role: userRecord.role,
      purpose: 'refresh',
    },
    config.jwt.refresh_secret as Secret,
    config.jwt.refresh_expires_in as string,
  );


  return {
    id: userRecord.id,
    name: userRecord.fullName,
    email: userRecord.email,
    role: userRecord.role,
    image: userRecord.image,
    isProfileComplete: userRecord.isProfileComplete, // এখন এটি ডাটাবেসের লেটেস্ট ভ্যালু দিবে
    accessToken,
    refreshToken: refreshTokenValue,
  };
};

const updatePasswordIntoDb = async (payload: any) => {
  const userData = await prisma.user.findUnique({
    where: { email: payload.email },
  });

  if (!userData) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }
  // ✅ Verify OTP using JWT token
  const isValid = verifyOtp(payload.email, payload.otp, payload.otpToken);
  if (!isValid) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid or expired OTP!');
  }

  // Only allow password update if user has verified OTP (e.g., set a flag after OTP verification)
  if (userData.isVerifiedForPasswordReset !== true) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      'OTP verification required before updating password.',
    );
  }

  const hashedPassword: string = await bcrypt.hash(payload.password, 12);
  await prisma.user.update({
    where: { email: payload.email },
    data: {
      password: hashedPassword,
      isVerifiedForPasswordReset: false, // reset flag after password update
    },
  });

  return {
    message: 'Password updated successfully!',
  };
};

const deleteAccountFromDB = async (id: string) => {
  const userData = await prisma.user.findUnique({
    where: { id },
  });

  if (!userData) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  await prisma.user.delete({
    where: { id },
  });

  return { message: 'Account deleted successfully!' };
};

const updateProfileImageIntoDB = async (
  userId: string,
  profileImageUrl: string,
) => {
  const updatedUser = await prisma.user.update({
    where: { id: userId },
    data: {
      image: profileImageUrl,
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      image: true,
    },
  });

  if (!updatedUser) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Profile image not updated!');
  }

  return updatedUser;
};



// const trainerRegisterUserIntoDB = async (
//   userId: string,
//   payload: {
//     trainerSpecialty: string[];
//     experienceYears: number;
//     trainerServiceType?: string[]; 
//     certifications?: Array<{
//       certificationUrl: string;
//       orgName: string;
//       credentialNo: string;
//       acceptance?: boolean;
//     }>;
//   },
//   fileUrl: string,
// ) => {
//   // 1. Check if user exists
//   const existingUser = await prisma.user.findUnique({
//     where: { id: userId },
//   });
//   if (!existingUser) {
//     throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
//   }

//   // 2. Create trainer profile with transaction for atomicity
//   const trainerProfile = await prisma.$transaction(async tx => {
//     const trainer = await tx.trainer.create({
//       data: {
//         userId: userId,
//         experienceYears: payload.experienceYears,
//       },
//     });

//     // 3. Create service types (Now Optional)
//     // যদি ফ্রন্টএন্ড থেকে trainerServiceType পাঠানো হয়, তবেই ডাটাবেসে সেভ হবে
//     if (payload.trainerServiceType && payload.trainerServiceType.length > 0) {
//       await tx.trainerServiceType.createMany({
//         data: payload.trainerServiceType.map(serviceTypeId => ({
//           trainerId: trainer.userId,
//           serviceTypeId,
//         })),
//       });
//     }

//     // 4. Create specialties
//     if (payload.trainerSpecialty && payload.trainerSpecialty.length > 0) {
//       await tx.trainerSpecialty.createMany({
//         data: payload.trainerSpecialty.map(specialtyId => ({
//           trainerId: trainer.userId,
//           specialtyId,
//         })),
//       });
//     }

//     // 5. Create certification(s)
//     if (payload.certifications && payload.certifications.length > 0) {
//       await tx.trainerCertification.createMany({
//         data: payload.certifications.map(cert => ({
//           trainerId: trainer.userId,
//           userId,
//           certificationUrl: cert.certificationUrl,
//           orgName: cert.orgName,
//           credentialNo: cert.credentialNo,
//           acceptance: cert.acceptance ?? false,
//         })),
//       });
//     } else if (fileUrl) {
//       // Fallback: if no certifications provided but fileUrl exists
//       await tx.trainerCertification.create({
//         data: {
//           trainerId: trainer.userId,
//           userId,
//           certificationUrl: fileUrl,
//           orgName: 'Pending',
//           credentialNo: 'Pending',
//           acceptance: false,
//         },
//       });
//     }

//     return trainer;
//   });

//   // 6. Return complete trainer profile with all relations
//   const result = await prisma.user.findUnique({
//     where: { id: userId },
//     include: {
//       trainers: {
//         include: {
//           trainerSpecialties: {
//             include: {
//               specialty: {
//                 select: {
//                   id: true,
//                   specialtyName: true,
//                 },
//               },
//             },
//           },
//           trainerServiceTypes: {
//             include: {
//               serviceType: {
//                 select: {
//                   id: true,
//                   serviceName: true,
//                 },
//               },
//             },
//           },
//           certifications: true,
//         },
//       },
//     },
//   });

//   return result;
// };

const trainerRegisterUserIntoDB = async (
  userId: string,
  payload: {
    trainerSpecialty: string[];
    experienceYears: number;
    trainerServiceType?: string[];
    certifications?: Array<{
      certificationUrl: string;
      orgName: string;
      credentialNo: string;
      acceptance?: boolean;
    }>;
  },
  fileUrl: string,
) => {
  // 1. Check if user exists
  const existingUser = await prisma.user.findUnique({
    where: { id: userId },
  });
  if (!existingUser) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }

  // 2. Start transaction for data consistency
  const trainerProfile = await prisma.$transaction(async (tx) => {
    // A. Create the base trainer profile
    const trainer = await tx.trainer.create({
      data: {
        userId: userId,
        experienceYears: Number(payload.experienceYears),
      },
    });

    // B. IMPORTANT FIX: Update the User record to mark profile as complete
    // This ensures that future logins (social or normal) will return isProfileComplete: true
    await tx.user.update({
      where: { id: userId },
      data: { isProfileComplete: true },
    });

    // C. Create service types (Optional)
    if (payload.trainerServiceType && payload.trainerServiceType.length > 0) {
      await tx.trainerServiceType.createMany({
        data: payload.trainerServiceType.map((serviceTypeId) => ({
          trainerId: trainer.userId,
          serviceTypeId,
        })),
      });
    }

    // D. Create specialties
    if (payload.trainerSpecialty && payload.trainerSpecialty.length > 0) {
      await tx.trainerSpecialty.createMany({
        data: payload.trainerSpecialty.map((specialtyId) => ({
          trainerId: trainer.userId,
          specialtyId,
        })),
      });
    }

    // E. Create certifications
    if (payload.certifications && payload.certifications.length > 0) {
      await tx.trainerCertification.createMany({
        data: payload.certifications.map((cert) => ({
          trainerId: trainer.userId,
          userId,
          certificationUrl: cert.certificationUrl,
          orgName: cert.orgName,
          credentialNo: cert.credentialNo,
          acceptance: cert.acceptance ?? false,
        })),
      });
    } else if (fileUrl) {
      // Fallback: use provided fileUrl if no certifications array exists
      await tx.trainerCertification.create({
        data: {
          trainerId: trainer.userId,
          userId,
          certificationUrl: fileUrl,
          orgName: 'Pending',
          credentialNo: 'Pending',
          acceptance: false,
        },
      });
    }

    return trainer;
  });

  // 3. Return the complete trainer profile with all nested relations
  const result = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      trainers: {
        include: {
          trainerSpecialties: {
            include: {
              specialty: {
                select: {
                  id: true,
                  specialtyName: true,
                },
              },
            },
          },
          trainerServiceTypes: {
            include: {
              serviceType: {
                select: {
                  id: true,
                  serviceName: true,
                },
              },
            },
          },
          certifications: true,
        },
      },
    },
  });

  return result;
};

const getUserProfileImageForDelete = async (userId: string) => {
  const userData = await prisma.user.findUnique({
    where: { id: userId },
    select: { image: true },
  });
  if (!userData) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found!');
  }
  return userData.image;
};

const getTrainerProfileFilesForDelete = async (userId: string) => {
  const trainerData = await prisma.trainer.findUnique({
    where: { userId: userId },
    select: { certifications: true, portfolio: true },
  });
  if (!trainerData) {
    throw new AppError(httpStatus.NOT_FOUND, 'Trainer not found!');
  }
  return trainerData;
};



























export const UserServices = {
  registerUserIntoDB,

  deleteMultipleTrainerCertificationsFromDB,
  trainerRegisterUserIntoDB,
  getMyProfileFromDB,
  getMyProfileForSellerFromDB,
  updateMyProfileIntoDB,
  updateUserRoleStatusIntoDB,
  changePassword,
  forgotPassword,
  verifyOtpInDB,
  verifyOtpForgotPasswordInDB,
  socialLoginIntoDB,
  updatePasswordIntoDb,
  resendOtpIntoDB,
  resendUserVerificationEmail,
  deleteAccountFromDB,
  updateProfileImageIntoDB,
  getUserProfileImageForDelete,
  getTrainerProfileFilesForDelete,
  updateTrainerProfileIntoDB,
  getMyTrainerProfileFromDB,
};
