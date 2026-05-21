import { UserRoleEnum, UserStatus, PaymentStatus, ProductStatus, OrderStatus } from '@prisma/client';
import AppError from '../../errors/AppError';
import httpStatus from 'http-status';
import { ISearchAndFilterOptions } from '../../interface/pagination.type';
import * as bcrypt from 'bcrypt';
import { calculatePagination } from '../../utils/pagination';
import {
  buildSearchQuery,
  buildFilterQuery,
  combineQueries,
  buildDateRangeQuery,
} from '../../utils/searchFilter';
import {
  formatPaginationResponse,
  getPaginationQuery,
} from '../../utils/pagination';
import { notificationService } from '../notification/notification.service';

import prisma from '../../utils/prisma';

import { deleteFileFromSpace } from '../../utils/deleteImage';
import config from '../../../config';




const getDashboardStatsFromDb = async (
  userId: string,
  earningsYear?: string,
  usersYear?: string,
) => {
  const currentYear = new Date().getFullYear();
  const targetEarningsYear = earningsYear ? parseInt(earningsYear, 10) : currentYear;
  const targetUsersYear = usersYear ? parseInt(usersYear, 10) : currentYear;


  const earningsYearStart = new Date(Date.UTC(targetEarningsYear, 0, 1));
  const earningsYearEnd = new Date(Date.UTC(targetEarningsYear, 11, 31, 23, 59, 59, 999));
  
  const usersYearStart = new Date(Date.UTC(targetUsersYear, 0, 1));
  const usersYearEnd = new Date(Date.UTC(targetUsersYear, 11, 31, 23, 59, 59, 999));

  const [totalUsers, totalTrainers] = await Promise.all([
    prisma.user.count({
      where: { role: UserRoleEnum.MEMBER, status: UserStatus.ACTIVE, isVerified: true, isDeleted: false },
    }),
    prisma.user.count({
      where: { role: UserRoleEnum.TRAINER, status: UserStatus.ACTIVE, isVerified: true, isDeleted: false },
    }),
  ]);

  const totalProductsCount = await prisma.product.count();
  const totalPurchasable = await prisma.product.count({
    where: { isActive: true, status: ProductStatus.ACTIVE },
  });

  const subscriptionPayments = await prisma.payment.findMany({
    where: {
      status: PaymentStatus.COMPLETED,
        paymentIntentId: { 
    not: null,
    isSet: true 
  },
      createdAt: { gte: earningsYearStart, lte: earningsYearEnd },

      OR: [
        { productId: null },
        { productId: { isSet: false } as any } 
      ]
    },
    select: { paymentAmount: true, createdAt: true },
  });

  // const totalEarningsAmount = subscriptionPayments.reduce((sum, p) => sum + (p.paymentAmount || 0), 0);
const totalEarningsAmount = subscriptionPayments.reduce(
  (sum, p) => sum + (p.paymentAmount || 0), // actual paid amount
  0
);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  
  const earningGrowth = monthNames.map((month, index) => {
    const monthlySum = subscriptionPayments
      .filter(p => new Date(p.createdAt).getUTCMonth() === index)
      .reduce((sum, p) => sum + (p.paymentAmount || 0), 0);

    return {
      label: `${month} ${targetEarningsYear}`,
      total: Number(monthlySum.toFixed(2)),
    };
  });

  
  const recentUsers = await prisma.user.findMany({
    where: {
      status: UserStatus.ACTIVE,
      isVerified: true,
      isDeleted: false,
      role: { in: [UserRoleEnum.MEMBER, UserRoleEnum.TRAINER] },
      createdAt: { gte: usersYearStart, lte: usersYearEnd },
    },
    select: { createdAt: true, role: true },
  });

  const userGrowthByMonth: any[] = [];
  monthNames.forEach((month, index) => {
    [UserRoleEnum.MEMBER, UserRoleEnum.TRAINER].forEach(role => {
      const count = recentUsers.filter(u => 
        new Date(u.createdAt).getUTCMonth() === index && u.role === role
      ).length;

      userGrowthByMonth.push({
        month: `${month} ${targetUsersYear}`,
        role: role,
        count: count,
      });
    });
  });


const totalVisitorsCount = await prisma.websiteVisitor.count({
  where: {
    isBot: false,
   
    ...(targetUsersYear && {
      createdAt: {
        gte: usersYearStart,
        lte: usersYearEnd
      }
    }),
  },
});

  return {
    totalUsers,
    totalTrainers,
    totalProducts: totalProductsCount,
    productStats: {
      purchasable: totalPurchasable,
      nonPurchasable: totalProductsCount - totalPurchasable,
    },
    totalVisitors: totalVisitorsCount,
    totalEarnings: Number(totalEarningsAmount.toFixed(2)),
    earningGrowth,
    userGrowthByMonth,
  };
};

const getAllUsersFromDb = async (
  userId: string,
  options: ISearchAndFilterOptions,
) => {
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

  const searchFields = ['fullName', 'email', 'phoneNumber', 'address'];
  const searchQuery = buildSearchQuery({
    searchTerm: options.searchTerm,
    searchFields,
  });


  const filterQuery: any = {
    isDeleted: false,
    isVerified: true, 
    NOT: {
      role: {
        in: [UserRoleEnum.SUPER_ADMIN, UserRoleEnum.ADMIN],
      },
    },
  };


  if (options.role) {
    filterQuery.role = options.role;
   
  }


  if (options.userStatus) {
    filterQuery.status = options.userStatus;
  }


  const whereQuery = combineQueries(
    filterQuery,
    searchQuery
  );


  const [users, total] = await prisma.$transaction([
    prisma.user.findMany({
      where: whereQuery,
      skip,
      take: Number(limit),
      orderBy: getPaginationQuery(sortBy, sortOrder).orderBy,
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        phoneNumber: true,
        status: true,
        bio: true,
        image: true,
        isProfileComplete: true, 
        address: true,
        createdAt: true,
      },
    }),
    prisma.user.count({ where: whereQuery }),
  ]);

  return formatPaginationResponse(users, total, page, limit);
};



const getAUsersFromDb = async (userId: string, targetUserId: string) => {
  const result = await prisma.user.findFirst({
    where: {
      id: targetUserId,
      role: UserRoleEnum.MEMBER,
      status: UserStatus.ACTIVE,
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      phoneNumber: true,
      status: true,
      bio: true,
      image: true,
      fitnessGoals: true,
      address: true,
      createdAt: true,
    },
  });
  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found');
  }
  return result;
};

// const getAllTrainersFromDb = async (
//   userId: string,
//   options: ISearchAndFilterOptions,
// ) => {
//   const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

//   const searchQuery = options.searchTerm
//     ? {
//         OR: [
//           { fullName: { contains: options.searchTerm, mode: 'insensitive' as const } },
//           { email: { contains: options.searchTerm, mode: 'insensitive' as const } },
//         ],
//       }
//     : {};

//   const filterQuery: any = {
//     role: UserRoleEnum.TRAINER,
//     isVerified: true,
//     isDeleted: false,
//   };


//   const trainerSubConditions: any[] = [];
//   const certificationsNestedWhere: any = {};

//   if (options.certification) {
//     const certFilter = { orgName: { equals: options.certification, mode: 'insensitive' as const } };
//     trainerSubConditions.push({ certifications: { some: certFilter } });
//     certificationsNestedWhere.orgName = { equals: options.certification, mode: 'insensitive' as const };
//   }

//   if (options.certificationStatus) {
//     const status = options.certificationStatus.toLowerCase();
//     if (status === 'verified') {
//       trainerSubConditions.push({ certifications: { some: { acceptance: true } } });
//       certificationsNestedWhere.acceptance = true;
//     } else if (status === 'pending') {
//       trainerSubConditions.push({
//         certifications: { some: { acceptance: false }, none: { acceptance: true } },
//       });
//       certificationsNestedWhere.acceptance = false;
//     } else if (status === 'none') {
//       trainerSubConditions.push({ certifications: { none: {} } });
//     }
//   }

//   if (trainerSubConditions.length > 0) {
//     filterQuery.trainers = { some: { AND: trainerSubConditions } };
//   }


//   const [allUsers, total] = await prisma.$transaction([
//     prisma.user.findMany({
//       where: { ...filterQuery, ...searchQuery },
//       include: {
//         trainers: {
//           include: {
//             trainerSpecialties: { include: { specialty: true } },
//             trainerServiceTypes: { include: { serviceType: true } },
//             certifications: { where: certificationsNestedWhere },
        
//             orders: {
//               where: {
//                 paymentStatus: PaymentStatus.COMPLETED,
//                 status: OrderStatus.COMPLETED
//               },
//               select: { totalPrice: true }
//             }
//           },
//         },
//       },
//       orderBy: { [sortBy]: sortOrder },
//       skip,
//       take: Number(limit),
//     }),
//     prisma.user.count({ where: { ...filterQuery, ...searchQuery } }),
//   ]);


//   const formattedData = allUsers.map(user => {

//     const trainerProfile = user.trainers[0]; 
//     const certifications = trainerProfile?.certifications || [];
    

//     const totalRevenue = trainerProfile?.orders?.reduce((sum, order) => sum + (order.totalPrice || 0), 0) || 0;

//     let certStatus = 'No Certificate';
//     if (certifications.length > 0) {
//        certStatus = certifications.some(c => c.acceptance === true) ? 'Verified' : 'Pending';
//     }

//     return {
//       id: trainerProfile?.id || user.id,
//       userId: user.id,
//       fullName: user.fullName,
//       email: user.email,
//       phoneNumber: user.phoneNumber,
//       address: user.address,
//       status: user.status,
//       isProfileComplete: user.isProfileComplete,
//       experienceYears: trainerProfile?.experienceYears || 0,
//       viewCount: trainerProfile?.views || 0,
//       verifiedBadge: trainerProfile?.verifiedBadge || false,
//       certificationStatus: certStatus,
//       specialty: trainerProfile?.trainerSpecialties?.map(ts => ts.specialty) || [],
//       serviceTypes: trainerProfile?.trainerServiceTypes?.map(tst => tst.serviceType) || [],
//       certifications: certifications,
//       subscription: {
//         isSubscribed: user.isSubscribed,
//         plan: user.isSubscribed ? user.subscriptionPlan : 'FREE',
//         subscriptionEnd: user.subscriptionEnd,
//       },
     
//       totalRevenue: Number(totalRevenue.toFixed(2)),
//       createdAt: user.createdAt,
//     };
//   });

//   return formatPaginationResponse(formattedData, total, page, limit);
// };


const getAllTrainersFromDb = async (
  userId: string,
  options: ISearchAndFilterOptions,
) => {
  // ১. পেজিনেশন প্যারামিটার বের করা
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

  // ২. সার্চ লজিক
  const searchQuery = options.searchTerm
    ? {
        OR: [
          { fullName: { contains: options.searchTerm, mode: 'insensitive' as const } },
          { email: { contains: options.searchTerm, mode: 'insensitive' as const } },
        ],
      }
    : {};

  // ৩. বেস ফিল্টার (সফট ডিলিট বাদে সব ট্রেইনার)
  const filterQuery: any = {
    role: UserRoleEnum.TRAINER,
    isVerified: true,
    isDeleted: false,
  };

  // ৪. ট্রেইনার এবং সার্টিফিকেশন ফিল্টার কন্ডিশন
  const trainerSubConditions: any[] = [];
  const certificationsNestedWhere: any = {};

  if (options.certification) {
    const certFilter = { orgName: { equals: options.certification, mode: 'insensitive' as const } };
    trainerSubConditions.push({ certifications: { some: certFilter } });
    certificationsNestedWhere.orgName = { equals: options.certification, mode: 'insensitive' as const };
  }

  if (options.certificationStatus) {
    const status = options.certificationStatus.toLowerCase();
    if (status === 'verified') {
      trainerSubConditions.push({ certifications: { some: { acceptance: true } } });
      certificationsNestedWhere.acceptance = true;
    } else if (status === 'pending') {
      trainerSubConditions.push({
        certifications: { some: { acceptance: false }, none: { acceptance: true } },
      });
      certificationsNestedWhere.acceptance = false;
    } else if (status === 'none') {
      trainerSubConditions.push({ certifications: { none: {} } });
    }
  }

  if (trainerSubConditions.length > 0) {
    filterQuery.trainers = { some: { AND: trainerSubConditions } };
  }

  if (options.subscriptionPlan && options.subscriptionPlan !== 'ALL') {
    filterQuery.isSubscribed = options.subscriptionPlan === 'PAID';
  }

  // ৫. ডাটাবেস থেকে সব ম্যাচিং ডাটা আনা (সর্টিং ও পেজিনেশন মেমোরিতে হবে এরর এড়াতে)
  const allUsers = await prisma.user.findMany({
    where: { ...filterQuery, ...searchQuery },
    include: {
      trainers: {
        include: {
          trainerSpecialties: { include: { specialty: true } },
          trainerServiceTypes: { include: { serviceType: true } },
          certifications: { where: certificationsNestedWhere },
          orders: {
            where: { paymentStatus: PaymentStatus.COMPLETED, status: OrderStatus.COMPLETED },
            select: { totalPrice: true }
          }
        },
      },
    },
  });

  // ৬. ডাটা ফরম্যাটিং এবং রেভিনিউ ক্যালকুলেশন
  let formattedData = allUsers.map(user => {
    const trainer = user.trainers[0]; 
    const certifications = trainer?.certifications || [];
    const totalRevenue = trainer?.orders?.reduce((sum, order) => sum + (order.totalPrice || 0), 0) || 0;

    let certStatus = 'No Certificate';
    if (certifications.length > 0) {
       certStatus = certifications.some(c => c.acceptance === true) ? 'Verified' : 'Pending';
    }

    return {
      id: trainer?.id || user.id,
      userId: user.id,
      fullName: user.fullName,
      email: user.email,
      phoneNumber: user.phoneNumber,
      address: user.address,
      status: user.status,
      isProfileComplete: user.isProfileComplete,
      experienceYears: trainer?.experienceYears || 0,
      viewCount: trainer?.views || 0,
      verifiedBadge: trainer?.verifiedBadge || false,
      certificationStatus: certStatus,
      // 🛠️ Orphan data check (null specialty ফিক্স)
      specialty: trainer?.trainerSpecialties?.map(ts => ts.specialty).filter(s => s !== null) || [],
      serviceTypes: trainer?.trainerServiceTypes?.map(tst => tst.serviceType).filter(s => s !== null) || [],
      certifications: certifications,
      subscription: {
        isSubscribed: user.isSubscribed,
        plan: user.isSubscribed ? user.subscriptionPlan : 'FREE',
        subscriptionEnd: user.subscriptionEnd,
      },
      totalRevenue: Number(totalRevenue.toFixed(2)),
      createdAt: user.createdAt,
    };
  });

 
  formattedData.sort((a: any, b: any) => {
    let valA, valB;

    if (sortBy === 'experienceYears') {
      valA = a.experienceYears; valB = b.experienceYears;
    } else if (sortBy === 'totalRevenue') {
      valA = a.totalRevenue; valB = b.totalRevenue;
    } else if (sortBy === 'viewCount') {
      valA = a.viewCount; valB = b.viewCount;
    } else if (sortBy === 'fullName') {
      valA = a.fullName.toLowerCase(); valB = b.fullName.toLowerCase();
    } else {
      valA = new Date(a.createdAt).getTime(); valB = new Date(b.createdAt).getTime();
    }

    if (sortOrder === 'asc') return valA > valB ? 1 : -1;
    return valA < valB ? 1 : -1;
  });


  const total = formattedData.length;
  const paginatedData = formattedData.slice(skip, skip + Number(limit));

  return formatPaginationResponse(paginatedData, total, Number(page), Number(limit));
};
const getAllUniqueCertOrgsFromDb = async () => {
  const orgs = await prisma.trainerCertification.findMany({
    where: { acceptance: true }, 
    distinct: ['orgName'],
    select: { orgName: true }
  });
  
  //  ["NASM", "ACE", "ISSA"] 
  return orgs.map(o => o.orgName);
};



const getAllPostsFromDb = async (
  userId: string,
  options: ISearchAndFilterOptions,
) => {
  // Calculate pagination values
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

  // Build search query for searchable fields
  const searchFields = ['content'];
  const baseSearchQuery = buildSearchQuery({
    searchTerm: options.searchTerm,
    searchFields,
  });

  // For nested search, we need to handle user name separately
  const searchQuery = options.searchTerm
    ? {
        OR: [
          baseSearchQuery,
          {
            user: {
              fullName: {
                contains: options.searchTerm,
                mode: 'insensitive' as const,
              },
            },
          },
        ],
      }
    : baseSearchQuery;

  // Handle view range filter (using reachCount)
  const viewsFilter: any = {};
  if (options.minViews !== undefined) {
    viewsFilter.gte = Number(options.minViews);
  }
  if (options.maxViews !== undefined) {
    viewsFilter.lte = Number(options.maxViews);
  }

  // Build filter query
  const filterFields: Record<string, any> = {
    ...(options.content && {
      content: {
        contains: options.content,
        mode: 'insensitive' as const,
      },
    }),
    ...(Object.keys(viewsFilter).length > 0 && { reachCount: viewsFilter }),
    ...(options.role && {
      user: {
        role: options.role,
      },
    }),
  };
  const filterQuery = buildFilterQuery(filterFields);

  // Handle date preset filtering
  let dateQuery: any = {};
  if (options.datePreset) {
    const now = new Date();
    let startDate: Date;

    switch (options.datePreset) {
      case 'today':
        startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case 'yesterday':
        startDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - 1,
        );
        const endOfYesterday = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate(),
        );
        dateQuery = {
          createdAt: {
            gte: startDate,
            lt: endOfYesterday,
          },
        };
        break;
      case 'last7days':
        startDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - 7,
        );
        break;
      case 'last30days':
        startDate = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() - 30,
        );
        break;
      default:
        startDate = now;
    }

    // For non-yesterday presets, use gte (greater than or equal to start date)
    if (options.datePreset !== 'yesterday') {
      dateQuery = {
        createdAt: {
          gte: startDate,
        },
      };
    }
  }

  // Combine all queries
  const whereQuery = combineQueries({}, searchQuery, filterQuery, dateQuery);

  // Sorting
  const orderBy = getPaginationQuery(sortBy, sortOrder).orderBy;

  // Fetch total count for pagination
  const total = await prisma.post.count({ where: whereQuery });

  // Fetch paginated data
  const posts = await prisma.post.findMany({
    where: whereQuery,
    skip,
    take: limit,
    orderBy,
    select: {
      id: true,
      content: true,
      image: true,
      impressionCount: true,
      reachCount: true,
      likeCount: true,
      commentCount: true,
      shareCount: true,
      isPublished: true,
      createdAt: true,
      updatedAt: true,
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          image: true,
        },
      },
    },
  });

  return formatPaginationResponse(posts, total, page, limit);
};

const getAllProductsFromDb = async (
  userId: string,
  options: ISearchAndFilterOptions,
) => {
  // Calculate pagination values
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

  //base query to only fetch visible products
  const baseQuery = {
    // isActive: false,
    userId: { not: userId },
  };
  // Build search query for searchable fields - handle nested relations properly
  const searchQuery = options.searchTerm
    ? {
        OR: [
          {
            productName: {
              contains: options.searchTerm,
              mode: 'insensitive' as const,
            },
          },
          {
            description: {
              contains: options.searchTerm,
              mode: 'insensitive' as const,
            },
          },
          {
            user: {
              fullName: {
                contains: options.searchTerm,
                mode: 'insensitive' as const,
              },
            },
          },
          {
            user: {
              email: {
                contains: options.searchTerm,
                mode: 'insensitive' as const,
              },
            },
          },
          {
            user: {
              trainers: {
                some: {
                  trainerSpecialties: {
                    some: {
                      specialty: {
                        specialtyName: {
                          contains: options.searchTerm,
                          mode: 'insensitive' as const,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      }
    : {};

  // Build filter query
  // Handle price range filter
  const priceFilter: any = {};
  if (options.priceMin !== undefined) {
    priceFilter.gte = Number(options.priceMin);
  }
  if (options.priceMax !== undefined) {
    priceFilter.lte = Number(options.priceMax);
  }

  // Handle views range filter
  const viewsFilter: any = {};
  if (options.minViews !== undefined) {
    viewsFilter.gte = Number(options.minViews);
  }
  if (options.maxViews !== undefined) {
    viewsFilter.lte = Number(options.maxViews);
  }

  // Handle rating range filter
  const ratingFilter: any = {};
  if (options.minRating !== undefined) {
    ratingFilter.gte = Number(options.minRating);
  }
  if (options.maxRating !== undefined) {
    ratingFilter.lte = Number(options.maxRating);
  }

  const filterFields: Record<string, any> = {
    ...(options.productName && {
      productName: {
        contains: options.productName,
        mode: 'insensitive' as const,
      },
    }),
    ...(Object.keys(priceFilter).length > 0 && { price: priceFilter }),
    ...(Object.keys(viewsFilter).length > 0 && { views: viewsFilter }),
    ...(Object.keys(ratingFilter).length > 0 && { avgRating: ratingFilter }),
    ...(options.isActive !== undefined && {
      isActive: options.isActive === 'true' || options.isActive === true,
    }),
     ...(options.status && { status: options.status }), 
  };
  const filterQuery = buildFilterQuery(filterFields);

  // Filter by specialty name (creator's specialty) - integrate into filterQuery
  const specialtyFilterQuery: Record<string, any> = {};
  if (options.specialtyName) {
    specialtyFilterQuery.user = {
      trainers: {
        some: {
          trainerSpecialties: {
            some: {
              specialty: {
                specialtyName: {
                  contains: options.specialtyName,
                  mode: 'insensitive' as const,
                },
              },
            },
          },
        },
      },
    };
  }

  // Date range filtering
  // const dateQuery = buildDateRangeQuery({
  //   startDate: options.startDate,
  //   endDate: options.endDate,
  //   dateField: 'createdAt',
  // });

  // Combine all queries
  const whereQuery = combineQueries(
    baseQuery,
    searchQuery,
    filterQuery,
    specialtyFilterQuery,
    // dateQuery,
  );

  // Sorting
  const orderBy = getPaginationQuery(sortBy, sortOrder).orderBy;

  // Fetch total count for pagination
  const total = await prisma.product.count({ where: whereQuery });

  // Fetch paginated data
  const products = await prisma.product.findMany({
    where: whereQuery,
    skip,
    take: limit,
    orderBy,
    select: {
      id: true,
      productName: true,
      description: true,
      durationWeeks: true,
      bulletPoints: true,
      totalPurchased: true,
      status: true,
      views: true,
      price: true,
      capacity: true,
      avgRating: true,
      ratingCount: true,
      productImage: true,
      productVideo: true,
      agreementPdf: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      // userId: true,
      user: {
        select: {
          id: true,
          fullName: true,
          image: true,
          email: true,
          trainers: {
            select: {
              id: true,
              userId: true,
              experienceYears: true,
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
            },
          },
        },
      },
    },
  });

  // Flatten the products to include trainer info at the top level
  const flattenedProducts = products.map(product => {
    const trainer = product.user?.trainers?.[0];
    return {
      id: product.id,
      productName: product.productName,
      productStatus: product.status,
      description: product.description,
      durationWeeks: product.durationWeeks,
      status: product.status,
      bulletPoints: product.bulletPoints,
      totalPurchased: product.totalPurchased,
      views: product.views,
      price: product.price,
      capacity: product.capacity,
      avgRating: product.avgRating,
      ratingCount: product.ratingCount,
      productImage: product.productImage,
      productVideo: product.productVideo,
      agreementPdf: product.agreementPdf,
      isActive: product.isActive,
      isApprovedByTrainer: product.status,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      trainer: {
        trainerId: product.user.id,
        trainerName: product.user.fullName,
        trainerEmail: product.user.email,
        trainerImage: product.user.image,
        certifications: trainer?.certifications || [],
        experienceYears: trainer?.experienceYears,
        specialty: trainer?.trainerSpecialties?.map(ts => ts.specialty) || [],
      },
    };
  });

  return formatPaginationResponse(flattenedProducts, total, page, limit);
};

const updateProductVisibilityIntoDb = async (
  userId: string,
  productId: string,
) => {
  const product = await prisma.product.findUnique({
    where: {
      id: productId,
    },
  });
  if (!product) {
    throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
  }

  const updatedProduct = await prisma.product.update({
    where: {
      id: productId,
    },
    data: {
      isActive: !product.isActive,
    },
  });
  if (!updatedProduct) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'Failed to update product visibility',
    );
  }

  await notificationService.sendNotification(
    updatedProduct.isActive ? 'Product Approved' : 'Product Blocked',
    updatedProduct.isActive
      ? `Your product ${updatedProduct.productName} has been approved and is now visible.`
      : `Your product ${updatedProduct.productName} has been blocked by admin.`,
    updatedProduct.userId,
  );

  return updatedProduct;
};

const updateTrainerStatusIntoDb = async (
  userId: string,
  trainerId: string,
  // payload: { isProfileComplete: boolean },
) => {
  const trainer = await prisma.user.findUnique({
    where: {
      id: trainerId,
    },
  });
  if (!trainer) {
    throw new AppError(httpStatus.NOT_FOUND, 'Trainer not found');
  }

  const updatedTrainer = await prisma.user.update({
    where: {
      id: trainerId,
    },
    data: {
      isProfileComplete: !trainer.isProfileComplete,
    },
    include: {
      trainers: {
        select: {
          id: true,
          userId: true,
          specialtyId: true,
          portfolio: true,
          certifications: true,
          experienceYears: true,
          createdAt: true,
          updatedAt: true,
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
        },
      },
    },
  });
  if (!updatedTrainer) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'Failed to update trainer status',
    );
  }

  return {
    isProfileComplete: updatedTrainer.isProfileComplete,
    ...updatedTrainer.trainers[0],
  };
};

// const updateTrainerCertificationStatusIntoDb = async (
//   userId: string,
//   trainerId: string,
//   certificationId: string,
//   acceptance: boolean) => {
//   //find the trainer first to ensure the certification belongs to the trainer and also to get the userId for notification
//   const trainer = await prisma.user.findUnique({
//     where: {
//       id: trainerId,
//     },
//     include: {
//       trainers: {
//         select: {
//           id: true,
//           userId: true,
//           specialtyId: true,
//           portfolio: true,
//           certifications: true,
//           experienceYears: true,
//           createdAt: true,
//           updatedAt: true,
//         },
//       },
//     },
//   });
//   if (!trainer) {
//     throw new AppError(httpStatus.NOT_FOUND, 'Trainer not found');
//   }

//   console.log('Trainer certifications:', trainer.trainers[0]?.certifications);

//   const certification = await prisma.trainerCertification.findUnique({
//     where: {
//       id: certificationId,
//     },
//   });
//   if (!certification) {
//     throw new AppError(httpStatus.NOT_FOUND, 'Certification not found');
//   }

//   const updatedCertification = await prisma.trainerCertification.update({
//     where: {
//       id: certificationId,
//     },
//     data: {
//       acceptance: acceptance,
//     },
//   });
//   if (!updatedCertification) {
//     throw new AppError(
//       httpStatus.BAD_REQUEST,
//       'Failed to update trainer certification status',
//     );
//   }

//   // if any certification is accepted then mark the trainer user as verified, otherwise unverify
//   const trainerCertifications = await prisma.trainerCertification.findMany({
//     where: {
//       trainerId: trainerId,
//     },
//   });
//   const hasAcceptedCertification = trainerCertifications.some(
//     cert => cert.acceptance === true,
//   );

//   console.log('hasAcceptedCertification:', hasAcceptedCertification);
//   await prisma.trainer.update({
//     where: {
//       userId: trainerId,
//     },
//     data: {
//       verifiedBadge: hasAcceptedCertification,
//     },
//   });
//   await prisma.trainerCertification.update({
//     where: {
//       id: certificationId,
//     },
//     data: {
//       userId: userId,
//     },
//   });

//   return updatedCertification;
// };

const updateTrainerCertificationStatusIntoDb = async (
  userId: string, 
  trainerId: string,
  certificationId: string,
  acceptance: boolean
) => {

  const cert = await prisma.trainerCertification.findUnique({
    where: { id: certificationId },
  });

  if (!cert) {
    throw new AppError(httpStatus.NOT_FOUND, 'Certification record not found');
  }

  // >>>>>>>>>>>  (acceptance: false) <<<<<<<<<<<
  if (acceptance === false) {
    //delete file from S3/Spaces
    if (cert.certificationUrl) {
      await deleteFileFromSpace(cert.certificationUrl);
    }

  
    await prisma.trainerCertification.delete({
      where: { id: certificationId },
    });

   
    const otherCerts = await prisma.trainerCertification.findMany({
      where: { trainerId: trainerId },
    });
    
    const hasRemainingAccepted = otherCerts.some(c => c.acceptance === true);

    await prisma.trainer.update({
      where: { userId: trainerId },
      data: {
        verifiedBadge: hasRemainingAccepted,
        certificationVerified: hasRemainingAccepted,
      },
    });

    return { message: 'Certification rejected and deleted successfully' };
  }

  // >>>>>>>>>>> if (acceptance: true) 
  const updatedCertification = await prisma.trainerCertification.update({
    where: { id: certificationId },
    data: {
      acceptance: true,
      userId: userId, 
    },
  });

  await prisma.trainer.update({
    where: { userId: trainerId },
    data: {
      verifiedBadge: true,
      certificationVerified: true,
    },
  });

  return updatedCertification;
};
const getATrainerFromDb = async (userId: string, trainerId: string) => {
  const result = await prisma.user.findUnique({
    where: {
      id: trainerId,
    },
    select: {
      id: true,
      fullName: true,
      email: true,
      phoneNumber: true,
      address: true,
      isProfileComplete: true,
      createdAt: true,
      trainers: {
        select: {
          id: true,
          userId: true,
          specialtyId: true,
          portfolio: true,
          certifications: true,
          experienceYears: true,
          createdAt: true,
          updatedAt: true,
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
        },
      },
    },
  });
  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, 'Trainer not found');
  }

  // Flatten the result
  const trainer = result.trainers[0];
  if (!trainer) {
    throw new AppError(httpStatus.NOT_FOUND, 'Trainer profile not found');
  }

  return {
    id: trainer.id,
    userId: result.id,
    fullName: result.fullName,
    email: result.email,
    phoneNumber: result.phoneNumber,
    address: result.address,
    isProfileComplete: result.isProfileComplete,
    specialtyId: trainer.specialtyId,
    portfolio: trainer.portfolio,
    certifications: trainer.certifications,
    experienceYears: trainer.experienceYears,
    specialty: trainer.trainerSpecialties.map(ts => ts.specialty),
    serviceTypes: trainer.trainerServiceTypes.map(tst => tst.serviceType),
    createdAt: trainer.createdAt,
    updatedAt: trainer.updatedAt,
  };
};

const getAllOrdersFromDb = async (userId: string, adminId: string) => {
  const result = await prisma.order.findMany({
    include: {
      // items: {
      //   include: {
      //     product: { select: { id: true, productName: true, price: true } },
      //   },
      // },
      user: {
        select: { id: true, fullName: true, email: true },
      },
    },
  });
  if (result.length === 0) {
    return { message: 'No order found' };
  }
  return result;
};

const getAOrderFromDb = async (userId: string, orderId: string) => {
  const result = await prisma.order.findFirst({
    where: {
      id: orderId,
    },
  });
  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, 'Order not found');
  }
  return result;
};

const getAllNewsletterSubscribersFromDb = async (
  options: ISearchAndFilterOptions,
) => {
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

  // Build search query for newsletter subscriber fields
  const searchFields = ['email'];
  const searchQuery = buildSearchQuery({
    searchTerm: options.searchTerm,
    searchFields,
  });

  // Build filter query
  const filterFields: Record<string, any> = {
    // Add any newsletter subscriber-specific filters here
  };
  const filterQuery = buildFilterQuery(filterFields);

  // Combine all queries
  const whereQuery = combineQueries(searchQuery, filterQuery);

  // Sorting
  const orderBy = getPaginationQuery(sortBy, sortOrder).orderBy;

  // Fetch total count for pagination
  const total = await prisma.newsletterSubscriber.count({ where: whereQuery });

  // Fetch paginated data
  const subscribers = await prisma.newsletterSubscriber.findMany({
    where: whereQuery,
    skip,
    take: limit,
    orderBy,
    select: {
      id: true,
      email: true,
      createdAt: true,
    },
  });

  return formatPaginationResponse(subscribers, total, page, limit);
};

const getAllAdminsFromDb = async (
  userId: string,
  options: ISearchAndFilterOptions,
) => {
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);
  const searchFields = ['fullName', 'email'];
  const searchQuery = buildSearchQuery({
    searchTerm: options.searchTerm,
    searchFields,
  });
  const filterFields: Record<string, any> = {
    ...(options.fullName && {
      fullName: {
        contains: options.fullName,
        mode: 'insensitive' as const,
      },
    }),
    ...(options.email && {
      email: {
        contains: options.email,
        mode: 'insensitive' as const,
      },
    }),
  };
  const filterQuery = buildFilterQuery(filterFields);
  const whereQuery = combineQueries(
    {
      role: UserRoleEnum.ADMIN,
      status: UserStatus.ACTIVE,
      NOT: {
        role: UserRoleEnum.SUPER_ADMIN,
      },
    },
    searchQuery,
    filterQuery,
  );
  const orderBy = getPaginationQuery(sortBy, sortOrder).orderBy;
  const total = await prisma.user.count({ where: whereQuery });
  const admins = await prisma.user.findMany({
    where: whereQuery,
    skip,
    take: limit,
    orderBy,
    select: {
      id: true,
      fullName: true,
      email: true,
      phoneNumber: true,
      status: true,
      createdAt: true,
    },
  });
  return formatPaginationResponse(admins, total, page, limit);
};

const createAdminIntoDb = async (
  userId: string,
  payload: { fullName: string; email: string; password: string },
) => {
  const adminData = {
    fullName: payload.fullName,
    email: payload.email,
    password: payload.password,
    role: UserRoleEnum.ADMIN,
    status: UserStatus.ACTIVE,
    isProfileComplete: true,
    isVerified: true,
  };
  const existingUser = await prisma.user.findUnique({
    where: { email: payload.email },
  });
  if (existingUser) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Email already in use');
  }

  // Hash the password before storing (in production, use a proper hashing function like bcrypt)
  const hashedPassword = await bcrypt.hash(payload.password, 12);
  adminData.password = hashedPassword;

  const newAdmin = await prisma.user.create({
    data: adminData,
  });
  if (!newAdmin) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Failed to create admin');
  }
  const adminModel = await prisma.admin.create({
    data: {
      userId: newAdmin.id,
      role: UserRoleEnum.ADMIN,
      isSuperAdmin: false,
      systemOwner: false,
    },
  });
  if (!adminModel) {
    // Rollback user creation if admin creation fails
    await prisma.user.delete({ where: { id: newAdmin.id } });
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'Failed to create admin profile',
    );
  }
  return newAdmin;
};

// const updateUserStatusIntoDb = async (userId: string) => {
//   const user = await prisma.user.findUnique({
//     where: { id: userId },
//   });
//   if (!user) {
//     throw new AppError(httpStatus.NOT_FOUND, 'User not found');
//   }
//   const newStatus =
//     user.status === UserStatus.ACTIVE ? UserStatus.BLOCKED : UserStatus.ACTIVE;

//   const updatedUser = await prisma.user.update({
//     where: { id: userId },
//     data: { status: newStatus },
//   });
//   if (!updatedUser) {
//     throw new AppError(httpStatus.BAD_REQUEST, 'Failed to update user status');
//   }
//   return updatedUser;
// };

// src/app/modules/admin/admin.service.ts

const updateUserStatusIntoDb = async (userId: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found');
  }


  const newStatus = user.status === UserStatus.ACTIVE ? UserStatus.BLOCKED : UserStatus.ACTIVE;

  const result = await prisma.$transaction(async (tx) => {

    const updatedUser = await tx.user.update({
      where: { id: userId },
      data: { status: newStatus },
    });

    if (user.role === UserRoleEnum.TRAINER) {
      await tx.product.updateMany({
        where: { userId: userId },
        data: { 

          isActive: newStatus === UserStatus.ACTIVE ? true : false 
        },
      });
    }

    return updatedUser;
  });

  const statusLabel = newStatus === UserStatus.ACTIVE ? 'unblocked' : 'blocked';
  console.log(`✅ User ${user.email} has been ${statusLabel}. Products updated accordingly.`);
  
  return result;
};










const updatePostStatusIntoDb = async (userId: string, postId: string) => {
  const post = await prisma.post.findUnique({
    where: { id: postId },
  });
  if (!post) {
    throw new AppError(httpStatus.NOT_FOUND, 'Post not found');
  }

  // Toggle the isPublished status (true -> false, false -> true)
  const updatedPost = await prisma.post.update({
    where: { id: postId },
    data: { isPublished: !post.isPublished },
  });
  if (!updatedPost) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Failed to update post status');
  }

  await notificationService.sendNotification(
    updatedPost.isPublished ? 'Post Restored' : 'Post Blocked',
    updatedPost.isPublished
      ? 'Your post has been restored by admin.'
      : 'Your post has been blocked by admin.',
    updatedPost.userId,
  );

  return updatedPost;
};

const deleteAdminItemFromDb = async (userId: string, adminId: string) => {
  const deletedItem = await prisma.admin.delete({
    where: {
      userId: adminId,
      role: UserRoleEnum.ADMIN,
      isSuperAdmin: false,
      systemOwner: false,
    },
  });
  if (!deletedItem) {
    throw new AppError(httpStatus.BAD_REQUEST, 'adminId, not deleted');
  }

  // delete the user associated with the admin profile
  const deletedUser = await prisma.user.delete({
    where: {
      id: deletedItem.userId,
    },
  });
  if (!deletedUser) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Failed to delete admin item');
  }

  return deletedUser;
};

const toggleProductVisibilityFromDb = async (productId: string) => {

  const product = await prisma.product.findUnique({
    where: { id: productId },
  });

  if (!product) {
    throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
  }


  const updatedProduct = await prisma.product.update({
    where: { id: productId },
    data: {
      isActive: !product.isActive,
    },
  });


  const statusLabel = updatedProduct.isActive ? 'unblocked/approved' : 'blocked';
  await notificationService.sendNotification(
    'Product Status Updated',
    `Your product "${product.productName}" has been ${statusLabel} by the admin.`,
    product.userId,
  );

  return updatedProduct;
}

//test data clean


const cleanupOrphanedTrainerData = async () => {

  const validSpecialties = await prisma.specialties.findMany({ select: { id: true } });
  const validServiceTypes = await prisma.serviceTypes.findMany({ select: { id: true } });

  const validSpecialtyIds = validSpecialties.map(s => s.id);
  const validServiceTypeIds = validServiceTypes.map(s => s.id);


  const result = await prisma.$transaction(async (tx) => {

    const deletedSpecialties = await tx.trainerSpecialty.deleteMany({
      where: {
        specialtyId: {
          notIn: validSpecialtyIds,
        },
      },
    });


    const deletedServices = await tx.trainerServiceType.deleteMany({
      where: {
        serviceTypeId: {
          notIn: validServiceTypeIds,
        },
      },
    });

    return {
      deletedOrphanedSpecialties: deletedSpecialties.count,
      deletedOrphanedServices: deletedServices.count,
    };
  });

  return result;
};




const updateUserFromAdmin = async (targetUserId: string, payload: any) => {
  const existingUser = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!existingUser) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found');
  }


  if (payload.image && existingUser.image) {
     await deleteFileFromSpace(existingUser.image);
  }

  const updatedUser = await prisma.user.update({
    where: { id: targetUserId },
    data: payload,
    select: {
      id: true,
      fullName: true,
      email: true,
      phoneNumber: true,
      role: true,
      status: true,
      image: true,
      isVerified: true,
      isProfileComplete: true
    },
  });

  return updatedUser;
};

const resetUserPasswordFromAdmin = async (targetUserId: string, payload: { password: string }) => {
  const user = await prisma.user.findUnique({ where: { id: targetUserId } });
  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found');
  }


  const hashedPassword = await bcrypt.hash(
    payload.password,
    Number(config.bcrypt_salt_rounds) || 12
  );

  await prisma.user.update({
    where: { id: targetUserId },
    data: { password: hashedPassword },
  });

  return { message: 'Password reset successfully' };
};




const trackSearch = async (searchTerm: string, category: string, userId?: string) => {
  if (!searchTerm || searchTerm.trim() === "") return;
  
  await prisma.searchLog.create({
    data: {
      searchTerm: searchTerm.toLowerCase().trim(),
      category,
      userId: userId || null
    }
  });
};




// const getSearchTrendsFromDb = async (options: ISearchAndFilterOptions) => {
//   const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

//   const whereConditions: any = {};

//   if (options.categoryName) {
//     whereConditions.category = options.categoryName.toUpperCase();
//   }

//   const topTrends = await prisma.searchLog.groupBy({
//     by: ['searchTerm', 'category'],
//     _count: {
//       searchTerm: true,
//     },
//     where: whereConditions,
//     orderBy: {
//       _count: {
//         searchTerm: 'desc',
//       },
//     },
//     take: 10,
//   });


//   const validSortFields = ['searchTerm', 'category', 'createdAt'];
//   const finalSortBy = validSortFields.includes(sortBy) ? sortBy : 'createdAt';

//   const [logs, total] = await prisma.$transaction([
//     prisma.searchLog.findMany({
//       where: whereConditions,
//       skip,
//       take: Number(limit),
//       orderBy: { [finalSortBy]: sortOrder }, 
  
//     }),
//     prisma.searchLog.count({ where: whereConditions }),
//   ]);

//   return {
//     mostSearched: topTrends.map(item => ({
//       keyword: item.searchTerm,
//       category: item.category,
//       searchCount: item._count.searchTerm,
//     })),
//     history: formatPaginationResponse(logs, total, Number(page), Number(limit)),
//   };
// };


const getSearchTrendsFromDb = async (options: ISearchAndFilterOptions) => {
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);


  const whereConditions: any = {};

  if (options.categoryName) {
    whereConditions.category = options.categoryName.toUpperCase();
  }

  if (options.startDate || options.endDate) {
    whereConditions.createdAt = {};
    if (options.startDate) {
      const start = new Date(options.startDate as string);
      start.setUTCHours(0, 0, 0, 0);
      whereConditions.createdAt.gte = start;
    }
    if (options.endDate) {
      const end = new Date(options.endDate as string);
      end.setUTCHours(23, 59, 59, 999);
      whereConditions.createdAt.lte = end;
    }
  }


  const topTrends = await prisma.searchLog.groupBy({
    by: ['searchTerm', 'category'],
    _count: { searchTerm: true },
    where: whereConditions,
    orderBy: {
      _count: {
        searchTerm: 'desc',
      },
    },
    take: 10,
  });


  const validSortFields = ['searchTerm', 'category', 'createdAt'];
  const finalSortBy = validSortFields.includes(sortBy) ? sortBy : 'createdAt';

  const [logs, total] = await prisma.$transaction([
    prisma.searchLog.findMany({
      where: whereConditions,
      skip,
      take: Number(limit),
      orderBy: { [finalSortBy]: sortOrder as any },
   
    }),
    prisma.searchLog.count({ where: whereConditions }),
  ]);

  return {
    mostSearched: topTrends.map(item => ({
      keyword: item.searchTerm,
      category: item.category,
      searchCount: item._count.searchTerm,
    })),
    history: formatPaginationResponse(logs, total, Number(page), Number(limit)),
  };
};


export const adminService = {
  toggleProductVisibilityFromDb,
  getDashboardStatsFromDb,
  getAllUsersFromDb,
  getAUsersFromDb,
  getAllTrainersFromDb,
  getAllPostsFromDb,
  getAllProductsFromDb,
  updateProductVisibilityIntoDb,
  updateTrainerStatusIntoDb,
  updateTrainerCertificationStatusIntoDb,
  getATrainerFromDb,
  getAllOrdersFromDb,
  getAOrderFromDb,
  getAllNewsletterSubscribersFromDb,
  getAllAdminsFromDb,
  createAdminIntoDb,
  updateUserStatusIntoDb,
  updatePostStatusIntoDb,
  deleteAdminItemFromDb,
  getAllUniqueCertOrgsFromDb,
  cleanupOrphanedTrainerData,
  updateUserFromAdmin,
  resetUserPasswordFromAdmin,
  getSearchTrendsFromDb,
  trackSearch
};
