import prisma from '../../utils/prisma';
import { ProductStatus, UserRoleEnum, UserStatus } from '@prisma/client';
import AppError from '../../errors/AppError';
import httpStatus from 'http-status';
import { deleteFileFromSpace } from '../../utils/deleteImage';
import { ISearchAndFilterOptions } from '../../interface/pagination.type';
import { notificationService } from '../notification/notification.service';

const createProductIntoDb = async (userId: string, data: any) => {
  const { productName, productImage, productVideo, agreementPdf } = data;

  const cleanupFiles = async () => {
    const files = [productImage, productVideo, agreementPdf].filter(Boolean);
    await Promise.all(files.map(file => deleteFileFromSpace(file)));
  };

  // Check duplicate product
  const existingProduct = await prisma.product.findFirst({
    where: {
      userId,
      productName,
    },
  });

  if (existingProduct) {
    await cleanupFiles();
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'Product with the same name already exists',
    );
  }

  const product = await prisma.product.create({
    data: {
      ...data,
      userId,
    },
  });

  if (!product) {
    await cleanupFiles();
    throw new AppError(httpStatus.BAD_REQUEST, 'Product not created');
  }

  const [trainer, admins] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true },
    }),
    prisma.user.findMany({
      where: {
        role: { in: [UserRoleEnum.ADMIN, UserRoleEnum.SUPER_ADMIN] },
        status: UserStatus.ACTIVE,
      },
      select: { id: true },
    }),
  ]);

  if (admins.length) {
    await Promise.all(
      admins.map(admin =>
        notificationService.sendNotification(
          'New Product Pending Approval',
          `${trainer?.fullName || 'A trainer'} added ${product.productName}. Please review and approve or block it.`,
          admin.id,
        ),
      ),
    );
  }

  return product;
};

// const getProductListFromDb = async (
//   // userId: string,
//   options?: ISearchAndFilterOptions,
// ) => {
//   const limit = Number(options?.limit || 10);
//   const offset = options?.page
//     ? (Number(options.page) - 1) * limit
//     : Number(options?.offset || 0);

//   const whereClause: any = {
//     isActive: true,
//     status: ProductStatus.ACTIVE,
//   };

//   // Search filter
//   if (options?.searchTerm) {
//     whereClause.OR = [
//       { productName: { contains: options.searchTerm, mode: 'insensitive' } },
//       { description: { contains: options.searchTerm, mode: 'insensitive' } },
//     ];
//   }

//   // Product name filter
//   if (options?.productName) {
//     whereClause.productName = {
//       contains: options.productName,
//       mode: 'insensitive',
//     };
//   }

//   // Description filter
//   if (options?.description) {
//     whereClause.description = {
//       contains: options.description,
//       mode: 'insensitive',
//     };
//   }

//   // Price range filter
//   if (
//     options?.priceMin !== undefined ||
//     options?.priceMax !== undefined ||
//     options?.priceRange
//   ) {
//     whereClause.price = {};
//     if (options?.priceMin !== undefined) {
//       whereClause.price.gte = Number(options.priceMin);
//     }
//     if (options?.priceMax !== undefined) {
//       whereClause.price.lte = Number(options.priceMax);
//     }
//   }

//   // Invoice frequency filter
//   if (options?.invoiceFrequency) {
//     whereClause.invoiceFrequency = options.invoiceFrequency;
//   }

//   // Duration weeks filter
//   if (options?.durationWeeks !== undefined) {
//     const durationValue = String(options.durationWeeks);
//     whereClause.durationWeeks = parseInt(durationValue);
//   }

//   // Status filter
//   if (options?.status) {
//     whereClause.status = options.status;
//   }

//   // Service type filter (via trainer relationship)
//   if (options?.serviceName) {
//     whereClause.user = {
//       trainers: {
//         some: {
//           trainerServiceTypes: {
//             some: {
//               serviceType: {
//                 serviceName: options.serviceName,
//               },
//             },
//           },
//         },
//       },
//     };
//   }

//   const sortBy = options?.sortBy || 'createdAt';
//   const sortOrder = options?.sortOrder || 'desc';

//   // Filter by specific trainer ID
//   if (options?.trainerId) {
//     whereClause.userId = options.trainerId;
//   }

//   // Trainer name filter
//   if (options?.trainerName) {
//     whereClause.user = {
//       ...whereClause.user,
//       fullName: {
//         contains: options.trainerName,
//         mode: 'insensitive',
//       },
//     };
//   }

//   // Filter products only from trainers (users with trainer role)
//   if (options?.onlyTrainers === true) {
//     whereClause.user = {
//       ...whereClause.user,
//       trainers: {
//         some: {},
//       },
//     };
//   }

//   const [result, total] = await Promise.all([
//     prisma.product.findMany({
//       where: whereClause,
//       include: {
//         user: {
//           select: {
//             id: true,
//             fullName: true,
//             email: true,
//             image: true,
//            trainers: {
//             select: {
//               verifiedBadge: true,
//             },
//           },
//             // trainers: {
//             //   select: {
//             //     trainerServiceTypes: {
//             //       select: {
//             //         serviceType: {
//             //           select: {
//             //             id: true,
//             //             serviceName: true,
//             //           },
//             //         },
//             //       },
//             //     },
//             //   },
//             // },
            
//           },
//         },
//       },
//       take: limit,
//       skip: offset,
//       orderBy: {
//         [sortBy]: sortOrder,
//       },
//     }),
//     prisma.product.count({ where: whereClause }),
//   ]);

//   const totalPages = Math.ceil(total / limit);
//   const page = Number(options?.page || Math.floor(offset / limit) + 1);

//   // Get active custom pricing for each product
//   const now = new Date();
//   const productIds = result.map(p => p.id);
//   const activeCustomPricings = await prisma.customPricing.findMany({
//     where: {
//       productId: { in: productIds },
//       startDate: { lte: now },
//       endDate: { gte: now },
//     },
//     orderBy: {
//       customPrice: 'asc',
//     },
//   });

//   // Create a map of productId to active custom pricing
//   const customPricingMap = new Map();
//   activeCustomPricings.forEach(cp => {
//     if (!customPricingMap.has(cp.productId)) {
//       customPricingMap.set(cp.productId, cp);
//     }
//   });

//   // Calculate top selling product within the filtered result set (trainer-specific if trainerId is provided)
//   const maxTotalPurchased = result.length > 0 
//     ? Math.max(...result.map(p => p.totalPurchased)) 
//     : 0;

//   // Flatten the response data
//   const flattenedResult = result.map(product => {
//     // const trainer = product.user?.trainers?.[0];
//     // const serviceTypes = trainer?.trainerServiceTypes?.map(tst => tst.serviceType) || [];
//   const trainerData = product?.user?.trainers?.[0];
//     const { user, ...productWithoutUser } = product;
//     const activeCustomPricing = customPricingMap.get(product.id);
//   // calculation Spots Available (Capacity - TotalPurchased)
//   const capacity = product.capacity || 0;
//   const purchased = product.totalPurchased || 0;
//   const remainingSpots = Math.max(0, capacity - purchased);
  
//   // format: "3/10"
//   const spotsAvailable = capacity > 0 ? `${remainingSpots}/${capacity}` : "Unlimited";
//     return {
//       ...productWithoutUser,
//       trainerName: user?.fullName,
//       trainerEmail: user?.email,
//       trainerImage: user?.image,
//       trainerId: user?.id,
//        verifiedBadge: trainerData?.verifiedBadge,
//       // serviceTypes: serviceTypes,
//       // Active custom pricing info
//       activeClients: spotsAvailable,
//       hasActiveDiscount: !!activeCustomPricing,
//       activePrice: activeCustomPricing?.customPrice || product.price,
//       originalPrice: product.price,
//       discountEndDate: activeCustomPricing?.endDate || null,
//       customPricingLimit: activeCustomPricing?.limit || null,
//       topSellingProduct: product.totalPurchased === maxTotalPurchased && maxTotalPurchased > 0,
//     };
//   });

//   return {
//     data: flattenedResult,
//     meta: {
//       page,
//       limit,
//       total,
//       totalPages,
//       hasNextPage: page < totalPages,
//       hasPrevPage: page > 1,
//     },
//   };
// };





const getProductListFromDb = async (options?: ISearchAndFilterOptions) => {
  const limit = Number(options?.limit || 10);
  const offset = options?.page
    ? (Number(options.page) - 1) * limit
    : Number(options?.offset || 0);

  const whereClause: any = {
    isActive: true,
    status: ProductStatus.ACTIVE,
  };

  if (options?.searchTerm) {
    whereClause.OR = [
      { productName: { contains: options.searchTerm, mode: 'insensitive' } },
      { description: { contains: options.searchTerm, mode: 'insensitive' } },
    ];
  }
  if (options?.productName) {
    whereClause.productName = { contains: options.productName, mode: 'insensitive' };
  }
  if (options?.description) {
    whereClause.description = { contains: options.description, mode: 'insensitive' };
  }
  if (options?.priceMin !== undefined || options?.priceMax !== undefined) {
    whereClause.price = {};
    if (options?.priceMin !== undefined) whereClause.price.gte = Number(options.priceMin);
    if (options?.priceMax !== undefined) whereClause.price.lte = Number(options.priceMax);
  }
  if (options?.invoiceFrequency) whereClause.invoiceFrequency = options.invoiceFrequency;
  if (options?.durationWeeks !== undefined) whereClause.durationWeeks = parseInt(String(options.durationWeeks));
  if (options?.status) whereClause.status = options.status;
  if (options?.serviceName) {
    whereClause.user = { trainers: { some: { trainerServiceTypes: { some: { serviceType: { serviceName: options.serviceName } } } } } };
  }
  if (options?.trainerId) whereClause.userId = options.trainerId;
  if (options?.trainerName) {
    whereClause.user = { ...whereClause.user, fullName: { contains: options.trainerName, mode: 'insensitive' } };
  }
  if (options?.onlyTrainers === true) {
    whereClause.user = { ...whereClause.user, trainers: { some: {} } };
  }

  const sortBy = options?.sortBy || 'createdAt';
  const sortOrder = options?.sortOrder || 'desc';

  const [result, total] = await Promise.all([
    prisma.product.findMany({
      where: whereClause,
      skip: offset,
      take: limit,
      orderBy: { [sortBy]: sortOrder },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            image: true,
  
            trainers: {
              select: {
                verifiedBadge: true,
              },
            },
          },
        },
      },
    }),
    prisma.product.count({ where: whereClause }),
  ]);

  const totalPages = Math.ceil(total / limit);
  const page = Number(options?.page || Math.floor(offset / limit) + 1);

  const now = new Date();
  const productIds = result.map(p => p.id);
  const activeCustomPricings = await prisma.customPricing.findMany({
    where: {
      productId: { in: productIds },
      startDate: { lte: now },
      endDate: { gte: now },
    },
    orderBy: { customPrice: 'asc' },
  });

  const customPricingMap = new Map();
  activeCustomPricings.forEach(cp => {
    if (!customPricingMap.has(cp.productId)) customPricingMap.set(cp.productId, cp);
  });

  // find highest selling product for each trainer ---
  const trainerIds = Array.from(new Set(result.map(p => p.userId)));

  const maxSalesData = await prisma.product.groupBy({
    by: ['userId'],
    _max: {
      totalPurchased: true,
    },
    where: {
      userId: { in: trainerIds },
    },
  });

  const maxSalesMap = new Map(
    maxSalesData.map(item => [item.userId, item._max.totalPurchased || 0])
  );

  // (Flattening) ---
  const flattenedResult = result.map(product => {
    const { user, ...productWithoutUser } = product;
    const activeCustomPricing = customPricingMap.get(product.id);
    const trainerData = user?.trainers?.[0];
    
    // highest selling product for this trainer?
    const trainerMaxSales = maxSalesMap.get(product.userId) || 0;

    return {
      ...productWithoutUser,
      trainerName: user?.fullName,
      trainerEmail: user?.email,
      trainerImage: user?.image,
      trainerId: user?.id,
      verifiedBadge: trainerData?.verifiedBadge || false,
      
      hasActiveDiscount: !!activeCustomPricing,
      activePrice: activeCustomPricing?.customPrice || product.price,
      originalPrice: product.price,
      discountEndDate: activeCustomPricing?.endDate || null,
      customPricingLimit: activeCustomPricing?.limit || null,
      
 
      topSellingProduct: product.totalPurchased > 0 && product.totalPurchased === trainerMaxSales,
    };
  });

  return {
    data: flattenedResult,
    meta: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
};
const getProductsByTrainerFromDb = async (
  trainerId: string,
  options: ISearchAndFilterOptions = {},
) => {
  // Normalize sortOrder to ensure it's 'asc' or 'desc'
  const normalizedOptions = {
    ...options,
    sortBy: options.sortBy || 'createdAt',
    sortOrder: (options.sortOrder?.toLowerCase() === 'asc' ? 'asc' : 'desc') as 'asc' | 'desc',
    trainerId: trainerId,
  };
  // 2️⃣ Use the existing getProductListFromDb with trainerId filter
  return await getProductListFromDb(normalizedOptions);
}



// const getProductByIdFromDb = async (userId: string, productId: string) => {
//   const result = await prisma.product.findUnique({
//     where: {
//       id: productId,
//       userId: userId,
//     },
//   });
//   if (!result) {
//     throw new AppError(httpStatus.NOT_FOUND, 'product not found');
//   }
//   return result;
// };
const getProductByIdFromDb = async (userId: string, productId: string) => {
  // 1. Fetch the specific product belonging to this trainer
  const result = await prisma.product.findUnique({
    where: {
      id: productId,
      userId: userId, // Ensuring ownership
    },
  });

  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, 'product not found');
  }

  // 2. Logic: Check if it's the Top Selling product for THIS trainer
  const trainerStats = await prisma.product.aggregate({
    where: { 
      userId: userId 
    },
    _max: {
      totalPurchased: true
    }
  });

  const maxPurchasedCount = trainerStats._max.totalPurchased || 0;
  
  // Logic: Must have at least 1 sale and be equal to the max sales count
  const isTopSelling = result.totalPurchased > 0 && result.totalPurchased === maxPurchasedCount;

  // 3. Logic: Calculate Spots Available
  const capacity = result.capacity || 0;
  const activeClients = result.activeClients || 0;
  const remainingSpots = Math.max(0, capacity - activeClients);
  
  // Format: "3/10" or "Unlimited"
  const spotsAvailable = capacity > 0 ? `${remainingSpots}/${capacity}` : "Unlimited";

  // 4. Return the complete object with new fields
  return {
    ...result,
    topSellingProduct: isTopSelling,
    spotsAvailable: spotsAvailable,
  };
};

// const getAProductByPublicFromDb = async (productId: string) => {
//   const result = await prisma.product.findUnique({
//     where: {
//       id: productId,
//       isActive: true,
//     },
//     include: {
//       user: {
//         select: {
//           id: true,
//           fullName: true,
//           email: true,
//           image: true,
//           trainers: {
//             select: {
//                verifiedBadge: true,
//               trainerServiceTypes: {
//                 select: {
//                   serviceType: {
//                     select: {
//                       id: true,
//                       serviceName: true,
//                     },
//                   },
//                 },
//               },
//             },
//           },
//         },
//       },
//       reviews: {
//         select: {
//           id: true,
//           rating: true,
//           comment: true,
//           createdAt: true,
//           user: {
//             select: {
//               id: true,
//               fullName: true,
//               email: true,
//               image: true,
//             },
//           },
//         },
//       },
//     },
//   });
//   if (!result) {
//     throw new AppError(httpStatus.NOT_FOUND, 'product not found');
//   }

//   // update product view count
//   await prisma.product.update({
//     where: {
//       id: productId,
//     },
//     data: {
//       views: {
//         increment: 1,
//       },
//     },
//   });

//   // Get active custom pricing for this product
//   const now = new Date();
//   const activeCustomPricing = await prisma.customPricing.findFirst({
//     where: {
//       productId: productId,
//       startDate: { lte: now },
//       endDate: { gte: now },
//     },
//     orderBy: {
//       customPrice: 'asc',
//     },
//   });

//   // Flatten the response data
//   const { user, ...productWithoutUser } = result;
//   const trainer = result?.user?.trainers?.[0];
//   const detailCapacity = result.capacity || 0;
// const detailPurchased = result.totalPurchased || 0;
// const detailRemaining = Math.max(0, detailCapacity - detailPurchased);
// const spotsAvailableDetail = detailCapacity > 0 ? `${detailRemaining}/${detailCapacity}` : "Unlimited";
//   return {
//     ...productWithoutUser,
//     reviews: result.reviews || [],
//     trainerName: user?.fullName,
//     trainerEmail: user?.email,
//     trainerImage: user?.image,
//     trainerId: user?.id,
//      verifiedBadge: trainer?.verifiedBadge,
//     // serviceTypes: serviceTypes,
//     // Active custom pricing info
//     activeClients:spotsAvailableDetail,
//     hasActiveDiscount: !!activeCustomPricing,
//     activePrice: activeCustomPricing?.customPrice || result.price,
//     originalPrice: result.price,
//     discountEndDate: activeCustomPricing?.endDate || null,
//     customPricingLimit: activeCustomPricing?.limit || null,
//   };
// };



const getAProductByPublicFromDb = async (productId: string) => {
  const result = await prisma.product.findUnique({
    where: {
      id: productId,
      isActive: true,
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          image: true,
          trainers: {
            select: {
              verifiedBadge: true,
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
      },
      reviews: {
        select: {
          id: true,
          rating: true,
          comment: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              image: true,
            },
          },
        },
      },
    },
  });

  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, 'product not found');
  }

  
  await prisma.product.update({
    where: { id: productId },
    data: { views: { increment: 1 } },
  });


  const trainerStats = await prisma.product.aggregate({
    where: { 
      userId: result.userId,
      isActive: true,
      status: ProductStatus.ACTIVE 
    },
    _max: { totalPurchased: true }
  });
  const maxPurchasedCount = trainerStats._max.totalPurchased || 0;
  const isTopSelling = result.totalPurchased > 0 && result.totalPurchased === maxPurchasedCount;


  const capacity = result.capacity || 0;
  const activeClients = result.activeClients || 0;
  const remainingSpots = Math.max(0, capacity - activeClients);
  const spotsAvailable = capacity > 0 ? `${remainingSpots}/${capacity}` : "Unlimited";


  const now = new Date();
  const activeCustomPricing = await prisma.customPricing.findFirst({
    where: {
      productId: productId,
      startDate: { lte: now },
      endDate: { gte: now },
    },
    orderBy: { customPrice: 'asc' },
  });


  const { user, ...productWithoutUser } = result;
  const trainer = user?.trainers?.[0];

  return {
    ...productWithoutUser,
    trainerName: user?.fullName,
    trainerEmail: user?.email,
    trainerImage: user?.image,
    trainerId: user?.id,
    verifiedBadge: trainer?.verifiedBadge || false,
   
    topSellingProduct: isTopSelling, 
    spotsAvailable: spotsAvailable,
    
 
    hasActiveDiscount: !!activeCustomPricing,
    activePrice: activeCustomPricing?.customPrice || result.price,
    originalPrice: result.price,
    discountEndDate: activeCustomPricing?.endDate || null,
    customPricingLimit: activeCustomPricing?.limit || null,

    reviews: result.reviews || [],
  };
};


const getMyAllProductsNameFromDb = async (userId: string) => {
  const result = await prisma.product.findMany({
    where: {
      userId: userId,
      isActive: true,
      status: ProductStatus.ACTIVE,
    },
    select: {
      id: true,
      productName: true,
    },
  });
  return { data: result };
}

// const getMyProductsFromDb = async (
//   userId: string,
//   options?: ISearchAndFilterOptions,
// ) => {
//   const limit = Number(options?.limit || 10);
//   const offset = options?.page
//     ? (Number(options.page) - 1) * limit
//     : Number(options?.offset || 0);

//   const whereClause: any = {
//     userId: userId,
//     // isActive: true,
//   };

//   // Search filter
//   if (options?.searchTerm) {
//     whereClause.OR = [
//       { productName: { contains: options.searchTerm, mode: 'insensitive' } },
//       { description: { contains: options.description, mode: 'insensitive' } },
//     ];
//   }

//   // Product name filter
//   if (options?.productName) {
//     whereClause.productName = {
//       contains: options.productName,
//       mode: 'insensitive',
//     };
//   }

//   // Description filter
//   if (options?.description) {
//     whereClause.description = {
//       contains: options.description,
//       mode: 'insensitive',
//     };
//   }

//   if (options?.status) {
//     whereClause.status = options.status;
//   };

//   if (options?.isActive !== undefined) {
//     let parsedIsActive: boolean | undefined;

//     if (typeof options.isActive === 'boolean') {
//       parsedIsActive = options.isActive;
//     } else if (typeof options.isActive === 'string') {
//       const value = options.isActive.trim().toLowerCase();
//       if (value === 'true') parsedIsActive = true;
//       if (value === 'false') parsedIsActive = false;
//     }

//     if (parsedIsActive !== undefined) {
//       whereClause.isActive = parsedIsActive;
//     }
//   }
    

//   // Price range filter
//   if (
//     options?.priceMin !== undefined ||
//     options?.priceMax !== undefined ||
//     options?.priceRange
//   ) {
//     whereClause.price = {};
//     if (options?.priceMin !== undefined) {
//       whereClause.price.gte = Number(options.priceMin);
//     }
//     if (options?.priceMax !== undefined) {
//       whereClause.price.lte = Number(options.priceMax);
//     }
//   }

//   const sortBy = options?.sortBy || 'createdAt';
//   const sortOrder = options?.sortOrder || 'desc';

//  const [result, total, orders, adminApprovedCount, selfApprovedCount] =
//     await Promise.all([
//       prisma.product.findMany({
//         where: whereClause,
//         take: limit,
//         skip: offset,
//         orderBy: {
//           [sortBy]: sortOrder,
//         },
//       }),
//       prisma.product.count({ where: whereClause }),
//       prisma.order.findMany({
//         where: {
//           product: {
//             userId: userId,
//           },
//         },
//       }),
//       prisma.product.count({
//         where: {
//           AND: [whereClause, { isActive: true }],
//         },
//       }),
//       prisma.product.count({
//         where: {
//           AND: [whereClause, { status: ProductStatus.ACTIVE }],
//         },
//       }),
//     ]);

//   const totalPages = Math.ceil(total / limit);
//   const page = Number(options?.page || Math.floor(offset / limit) + 1);


//   // Calculate summary statistics
//   const totalSales = orders.length;
//   const totalRevenue = orders.reduce((sum, order) => sum + order.totalPrice, 0);

  

//   const flattenedResult = result.map(product => ({
//     id: product.id,
//     productName: product.productName,
//     description: product.description,
//     productImage: product.productImage,
//     durationWeeks: product.durationWeeks,
//     price: product.price,
//     totalPurchases: product.totalPurchased,
//     totalRevenue: product.totalRevenue,
//     views: product.views,
//     ratingCount: product.ratingCount,
//     avgRating: product.avgRating,
//     createdAt: product.createdAt,
//     updatedAt: product.updatedAt,
//     status: product.status,
//     isActive: product.isActive,
//   }));

//   return {
//     data: flattenedResult.map(product => ({
//       ...product,
//     })),
//     summary: {
//       totalProducts: total,
//       totalSales,
//       totalRevenue: Number(totalRevenue.toFixed(2)),
//       adminApproved: adminApprovedCount,
//       selfApproved: selfApprovedCount,
//     },
//     meta: {
//       page,
//       limit,
//       total,
//       totalPages,
//       hasNextPage: page < totalPages,
//       hasPrevPage: page > 1,
//     },
//   };
// }


// const getMyProductsFromDb = async (userId: string, options?: ISearchAndFilterOptions) => {
//   const limit = Number(options?.limit || 10);
//   const offset = options?.page
//     ? (Number(options.page) - 1) * limit
//     : Number(options?.offset || 0);

//   const whereClause: any = {
//     userId: userId,
//   };

//   if (options?.searchTerm) {
//     whereClause.OR = [
//       { productName: { contains: options.searchTerm, mode: 'insensitive' } },
//       { description: { contains: options.searchTerm, mode: 'insensitive' } },
//     ];
//   }
//   if (options?.productName) {
//     whereClause.productName = { contains: options.productName, mode: 'insensitive' };
//   }
//   if (options?.description) {
//     whereClause.description = { contains: options.description, mode: 'insensitive' };
//   }
//   if (options?.status) whereClause.status = options.status;
  
//   if (options?.isActive !== undefined) {
//     let parsedIsActive: boolean | undefined;
//     if (typeof options.isActive === 'boolean') parsedIsActive = options.isActive;
//     else if (typeof options.isActive === 'string') {
//       const value = options.isActive.trim().toLowerCase();
//       if (value === 'true') parsedIsActive = true;
//       if (value === 'false') parsedIsActive = false;
//     }
//     if (parsedIsActive !== undefined) whereClause.isActive = parsedIsActive;
//   }

//   if (options?.priceMin !== undefined || options?.priceMax !== undefined) {
//     whereClause.price = {};
//     if (options?.priceMin !== undefined) whereClause.price.gte = Number(options.priceMin);
//     if (options?.priceMax !== undefined) whereClause.price.lte = Number(options.priceMax);
//   }

//   const sortBy = options?.sortBy || 'createdAt';
//   const sortOrder = options?.sortOrder || 'desc';


//   const [result, total, allOrders, globalCounts] = await Promise.all([
  
//     prisma.product.findMany({
//       where: whereClause,
//       take: limit,
//       skip: offset,
//       orderBy: { [sortBy]: sortOrder },
//     }),
  
//     prisma.product.count({ where: whereClause }),

//     prisma.order.findMany({
//       where: { product: { userId: userId } },
//       select: { totalPrice: true }
//     }),
    
//     prisma.product.aggregate({
//       where: { userId: userId },
//       _count: {
//         id: true, // Total Products
//       },
//     })
//   ]);

//   const totalActiveGlobal = await prisma.product.count({
//     where: {
//       userId: userId,
//       isActive: true,
//       status: ProductStatus.ACTIVE
//     }
//   });

 
//   const totalSales = allOrders.length;
//   const totalRevenue = allOrders.reduce((sum, order) => sum + (order.totalPrice || 0), 0);

  
//   const trainerStats = await prisma.product.aggregate({
//     where: { userId: userId },
//     _max: { totalPurchased: true }
//   });
//   const maxPurchasedCount = trainerStats._max.totalPurchased || 0;

 
//   const flattenedResult = result.map(product => {
//     return {
//       id: product.id,
//       productName: product.productName,
//       description: product.description,
//       productImage: product.productImage,
//       durationWeeks: product.durationWeeks,
//       price: product.price,
//       totalPurchases: product.totalPurchased,
//       totalRevenue: product.totalRevenue,
//       views: product.views,
//       ratingCount: product.ratingCount,
//       avgRating: product.avgRating,
//       createdAt: product.createdAt,
//       updatedAt: product.updatedAt,
//       status: product.status,
//       isActive: product.isActive,
//       // Michael's Flame Emoji Logic
//       topSellingProduct: product.totalPurchased > 0 && product.totalPurchased === maxPurchasedCount,
//     };
//   });

//   const totalPages = Math.ceil(total / limit);
//   const pageNumber = Number(options?.page || Math.floor(offset / limit) + 1);

//   return {
//     data: flattenedResult,
//     summary: {

//       totalProducts: globalCounts._count.id,      
//       totalActiveProducts: totalActiveGlobal,    
//       activeTotalLabel: `${totalActiveGlobal}/${globalCounts._count.id}`, 
//       totalSales,
//       totalRevenue: Number(totalRevenue.toFixed(2)),
//     },
//     meta: {
//       page: pageNumber,
//       limit,
//       total, 
//       totalPages,
//       hasNextPage: pageNumber < totalPages,
//       hasPrevPage: pageNumber > 1,
//     },
//   };
// };
const getMyProductsFromDb = async (userId: string, options?: ISearchAndFilterOptions) => {
  const limit = Number(options?.limit || 10);
  const offset = options?.page
    ? (Number(options.page) - 1) * limit
    : Number(options?.offset || 0);

  // 1. Filtering Logic for Search and List
  const whereClause: any = {
    userId: userId,
  };

  if (options?.searchTerm) {
    whereClause.OR = [
      { productName: { contains: options.searchTerm, mode: 'insensitive' } },
      { description: { contains: options.searchTerm, mode: 'insensitive' } },
    ];
  }
  if (options?.productName) {
    whereClause.productName = { contains: options.productName, mode: 'insensitive' };
  }
  if (options?.description) {
    whereClause.description = { contains: options.description, mode: 'insensitive' };
  }
  if (options?.status) whereClause.status = options.status;
  
  if (options?.isActive !== undefined) {
    let parsedIsActive: boolean | undefined;
    if (typeof options.isActive === 'boolean') parsedIsActive = options.isActive;
    else if (typeof options.isActive === 'string') {
      const value = options.isActive.trim().toLowerCase();
      if (value === 'true') parsedIsActive = true;
      if (value === 'false') parsedIsActive = false;
    }
    if (parsedIsActive !== undefined) whereClause.isActive = parsedIsActive;
  }

  if (options?.priceMin !== undefined || options?.priceMax !== undefined) {
    whereClause.price = {};
    if (options?.priceMin !== undefined) whereClause.price.gte = Number(options.priceMin);
    if (options?.priceMax !== undefined) whereClause.price.lte = Number(options.priceMax);
  }

  const sortBy = options?.sortBy || 'createdAt';
  const sortOrder = options?.sortOrder || 'desc';

  // 2. Fetch data, counts, and orders simultaneously
  const [result, total, allOrders, globalCounts] = await Promise.all([
    prisma.product.findMany({
      where: whereClause,
      take: limit,
      skip: offset,
      orderBy: { [sortBy]: sortOrder },
    }),
    prisma.product.count({ where: whereClause }),
    prisma.order.findMany({
      where: { product: { userId: userId } },
      select: { totalPrice: true }
    }),
    prisma.product.aggregate({
      where: { userId: userId },
      _count: { id: true }, // Total count for Global summary
    })
  ]);

  // 3. Global Active Count (For Dashboard Tile)
  // Logic: Product is Admin Approved AND Trainer Enabled
  const totalActiveGlobal = await prisma.product.count({
    where: {
      userId: userId,
      isActive: true,
      status: ProductStatus.ACTIVE
    }
  });

  // 4. Revenue and Sales calculation
  const totalSales = allOrders.length;
  const totalRevenue = allOrders.reduce((sum, order) => sum + (order.totalPrice || 0), 0);

  // 5. Identification for Top Selling (🔥 Flame Emoji Logic)
  const trainerStats = await prisma.product.aggregate({
    where: { userId: userId },
    _max: { totalPurchased: true }
  });
  const maxPurchasedCount = trainerStats._max.totalPurchased || 0;

  // 6. Transforming Data with all Michael's requirements
  const flattenedResult = result.map(product => {
    // A. Logic for Michael's status visibility (Blocked by Admin vs Inactive)
    let displayStatus = "";
    if (product.isActive === false) {
      displayStatus = "Blocked by Admin";
    } else {
      displayStatus = product.status === ProductStatus.ACTIVE ? "Active" : "Inactive";
    }

    // B. Logic for "Spots Available" (e.g., 3/10)
    const capacity = product.capacity || 0;
    const activeClients = product.activeClients || 0;
    const remainingSpots = Math.max(0, capacity - activeClients);
    const spotsAvailable = capacity > 0 ? `${remainingSpots}/${capacity}` : "Unlimited";

    return {
      id: product.id,
      productName: product.productName,
      description: product.description,
      productImage: product.productImage,
      durationWeeks: product.durationWeeks,
      price: product.price,
      totalPurchases: product.totalPurchased,
      totalRevenue: product.totalRevenue,
      views: product.views,
      ratingCount: product.ratingCount,
      avgRating: product.avgRating,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
      status: product.status,    // Trainer status
      isActive: product.isActive, // Admin approval status
      
      // New fields for Frontend UI
      displayStatus,      // Clear status label
      spotsAvailable,     // "3/10" format
      isBlockedByAdmin: !product.isActive,
      
      // Top Selling Badge (Flame Emoji 🔥)
      topSellingProduct: product.totalPurchased > 0 && product.totalPurchased === maxPurchasedCount,
    };
  });

  const totalPages = Math.ceil(total / limit);
  const pageNumber = Number(options?.page || Math.floor(offset / limit) + 1);

  return {
    data: flattenedResult,
    summary: {
      totalProducts: globalCounts._count.id,      
      totalActiveProducts: totalActiveGlobal,    
      activeTotalLabel: `${totalActiveGlobal}/${globalCounts._count.id}`, 
      totalSales,
      totalRevenue: Number(totalRevenue.toFixed(2)),
    },
    meta: {
      page: pageNumber,
      limit,
      total, 
      totalPages,
      hasNextPage: pageNumber < totalPages,
      hasPrevPage: pageNumber > 1,
    },
  };
};


const updateProductIntoDb = async (
  userId: string,
  productId: string,
  data: any,
) => {
  const existingProduct = await prisma.product.findFirst({
    where: {
      id: productId,
      userId,
    },
  });

  if (!existingProduct) {
    throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
  }

  const updatedProduct = await prisma.product.update({
    where: {
      id: productId,
    },
    data: {
      ...data,
    },
  });

  if (!updatedProduct) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Product not updated');
  }

  return updatedProduct;
};

const deleteProductItemFromDb = async (userId: string, productId: string) => {
  // Check if product exists
  const existingProduct = await prisma.product.findUnique({
    where: {
      id: productId,
      userId: userId,
    },
  });

  if (!existingProduct) {
    throw new AppError(httpStatus.NOT_FOUND, 'product not found');
  }

  const deletedItem = await prisma.product.delete({
    where: {
      id: productId,
      userId: userId,
    },
  });
  if (!deletedItem) {
    throw new AppError(httpStatus.BAD_REQUEST, 'productId, not deleted');
  }

  // Delete associated files from S3 Spaces
  if (deletedItem.productImage) {
    await deleteFileFromSpace(deletedItem.productImage);
  }
  if (deletedItem.productVideo) {
    await deleteFileFromSpace(deletedItem.productVideo);
  }
  if (deletedItem.agreementPdf) {
    await deleteFileFromSpace(deletedItem.agreementPdf);
  }

  // add to the DeletedProducts table for record-keeping (optional)
  const deletedRecord = await prisma.deletedProduct.create({
    data: {
      productId: deletedItem.id,
      sellerId: deletedItem.userId,
      productName: deletedItem.productName,
      description: deletedItem.description,
      price: deletedItem.price,
      discount: 0, // New product schema doesn't have discount
      productImages: [deletedItem.productImage].filter(Boolean), // Array expected
      deletedAt: new Date(),
    },
  });
  if (!deletedRecord) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'Failed to record deleted product',
    );
  }

  return deletedItem;
};

const getAProductFromDb = async (userId: string, productId: string) => {
  const result = await prisma.product.findMany({
    where: {
      id: productId,
      isActive: true,
    },
  });
  return result;
};

export const productService = {
  createProductIntoDb,
  getProductListFromDb,
  getMyAllProductsNameFromDb,
  getProductsByTrainerFromDb,
  getMyProductsFromDb,
  getAProductByPublicFromDb,
  getProductByIdFromDb,
  updateProductIntoDb,
  deleteProductItemFromDb,
  getAProductFromDb,
};
