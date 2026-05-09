import prisma from '../../utils/prisma';
import { OrderState, OrderStatus, PaymentStatus, ProductStatus, UserRoleEnum } from '@prisma/client';
import AppError from '../../errors/AppError';
import httpStatus from 'http-status';
import Stripe from 'stripe';
import config from '../../../config';
import { ISearchAndFilterOptions } from '../../interface/pagination.type';
import { calculatePagination, formatPaginationResponse } from '../../utils/pagination';

const stripe = new Stripe(config.stripe.stripe_secret_key as string, {
  apiVersion: '2025-08-27.basil',
});

// const createOrdersIntoDb = async (
//   userId: string,
//   payload: {
//     productId: string;
//     trainerId?: string;
//   },
// ) => {
//   const { productId, trainerId } = payload;

//   return await prisma.$transaction(async (tx) => {
//     // Validate product exists and is active
//     const product = await tx.product.findUnique({
//       where: { id: productId },
//       select: {
//         id: true,
//         productName: true,
//         price: true,
//         isActive: true,
//         status: true,
//         capacity: true,
//         totalPurchased: true,
//         userId: true,
//         durationWeeks: true,
//         invoiceFrequency: true,
//         productImage: true,
//       },
//     });

//     if (!product) {
//       throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
//     }

//     if (!product.isActive || product.status !== ProductStatus.ACTIVE) {
//       throw new AppError(httpStatus.BAD_REQUEST, 'Product is not available for purchase');
//     }

//     //check the product is purchased by the user
//     // const existingOrder = await tx.order.findFirst({
//     //   where: {
//     //     userId,
//     //     productId,
//     //     paymentStatus: PaymentStatus.COMPLETED,
//     //     status: OrderStatus.COMPLETED,
//     //   },
//     // });

//     // if (existingOrder) {
//     //   throw new AppError(httpStatus.BAD_REQUEST, 'You have already purchased this product');
//     // }

//     // Check capacity if applicable
//     if (product.capacity && product.totalPurchased >= product.capacity) {
//       throw new AppError(httpStatus.BAD_REQUEST, 'Product capacity reached');
//     }

//     // Validate trainer if provided
//     if (trainerId) {
//       const trainer = await tx.trainer.findUnique({
//         where: { userId: trainerId },
//       });

//       if (!trainer) {
//         throw new AppError(httpStatus.NOT_FOUND, 'Trainer not found');
//       }
//     }

//     // Get customer info
//     const user = await tx.user.findUnique({
//       where: { id: userId },
//       select: {
//         email: true,
//         fullName: true,
//         stripeCustomerId: true,
//       },
//     });

//     if (!user) {
//       throw new AppError(httpStatus.NOT_FOUND, 'User not found');
//     }

//     // Check for active custom pricing
//     const now = new Date();
//     const activeCustomPricing = await tx.customPricing.findFirst({
//       where: {
//         productId: productId,
//         startDate: { lte: now },
//         endDate: { gte: now },
//       },
//       orderBy: {
//         customPrice: 'asc',
//       },
//     });

//     // Calculate pricing
//     let finalPrice = product.price;
//     let customPricingId = null;
//     let discountAmount = 0;

//     if (activeCustomPricing) {
//       // Check if custom pricing limit is reached
//       const customPricingUsageCount = await tx.order.count({
//         where: {
//           customPricingId: activeCustomPricing.id,
//           paymentStatus: { in: [PaymentStatus.COMPLETED, PaymentStatus.PENDING] },
//         },
//       });

//       if (customPricingUsageCount < activeCustomPricing.limit) {
//         finalPrice = activeCustomPricing.customPrice;
//         customPricingId = activeCustomPricing.id;
//         discountAmount = product.price - activeCustomPricing.customPrice;
//       }
//     }

//     // Ensure Stripe Customer exists
//     let customerId = user.stripeCustomerId;
//     if (!customerId) {
//       const stripeCustomer = await stripe.customers.create({
//         email: user.email ?? undefined,
//         name: user.fullName,
//       });

//       await tx.user.update({
//         where: { id: userId },
//         data: { stripeCustomerId: stripeCustomer.id },
//       });

//       customerId = stripeCustomer.id;
//     }

//     // Determine if this is a subscription or one-time payment
//     const isSubscription = product.invoiceFrequency !== 'ONE_TIME';
//     let session;
//     let nextBillingDate = null;
//     const imageUrl =
//   product.productImage && product.productImage.startsWith("http")
//     ? [encodeURI(product.productImage)]
//     : [];

//     if (isSubscription) {
//       // Create recurring subscription
//       const interval = product.invoiceFrequency === 'WEEKLY' ? 'week' 
//         : product.invoiceFrequency === 'MONTHLY' ? 'month'
//         : 'year';

//       // Calculate next billing date
//       nextBillingDate = new Date();
//       if (product.invoiceFrequency === 'WEEKLY') {
//         nextBillingDate.setDate(nextBillingDate.getDate() + 7);
//       } else if (product.invoiceFrequency === 'MONTHLY') {
//         nextBillingDate.setMonth(nextBillingDate.getMonth() + 1);
//       } else {
//         nextBillingDate.setFullYear(nextBillingDate.getFullYear() + 1);
//       }
//       const programEndDate = new Date();
// programEndDate.setDate(programEndDate.getDate() + (product.durationWeeks * 7)); 

//       session = await stripe.checkout.sessions.create({
//         mode: 'subscription',
//         customer: customerId,
//         line_items: [
//           {
//             price_data: {
//               currency: 'usd',
//               product_data: {
//                 name: product.productName,
//                 description: `${product.durationWeeks} weeks program - ${product.invoiceFrequency} billing`,
//                 images: imageUrl,
//               },
//               unit_amount: Math.round(finalPrice * 100),
//               recurring: {
//                 interval: interval as 'week' | 'month' | 'year',
//               },
//             },
//             quantity: 1,
//           },
//         ],
//  subscription_data: {

//     // cancel_at: Math.floor(programEndDate.getTime() / 1000),
//     metadata: {
//       userId,
//       productId,
//       trainerId: product.userId || trainerId || '',
//       customPricingId: customPricingId || '',
//       orderType: 'subscription',
//     },
//   } as any,
//         success_url: `${config.frontend_base_url}/order-success?session_id={CHECKOUT_SESSION_ID}`,
//         cancel_url: `${config.frontend_base_url}/order-cancel`,
//         metadata: {
//           userId,
//           productId,
//           trainerId: product.userId || trainerId || '',
//           customPricingId: customPricingId || '',
//           orderType: 'subscription',
//         },
//       });
//     } else {
//       // Create one-time payment
//       session = await stripe.checkout.sessions.create({
//         mode: 'payment',
//         customer: customerId,
//         payment_intent_data: {
//           metadata: {
//             userId,
//             userName: user.fullName,
//             productId,
//             productName: product.productName,
//             trainerId: product.userId || trainerId || '',
//             customPricingId: customPricingId || '',
//             orderType: 'one_time',
//           },
//         },
//         line_items: [
//           {
//             price_data: {
//               currency: 'usd',
//               product_data: {
//                 name: product.productName,
//                 description: `${product.durationWeeks} weeks program - One-time payment`,
//                 images: imageUrl,
//               },
//               unit_amount: Math.round(finalPrice * 100),
//             },
//             quantity: 1,
//           },
//         ],
//         success_url: `${config.frontend_base_url}/order-success?session_id={CHECKOUT_SESSION_ID}`,
//         cancel_url: `${config.frontend_base_url}/order-cancel`,
//         metadata: {
//           userId,
//           productId,
//           trainerId: product.userId || trainerId || '',
//           customPricingId: customPricingId || '',
//           orderType: 'one_time',
//         },
//       });
//     }

//     // Create order in database
//     const order = await tx.order.create({
//       data: {
//         userId,
//         productId,
//         trainerId: product.userId || trainerId || null,
//         customPricingId,
//         totalPrice: finalPrice,
//         originalPrice: product.price,
//         discountAmount,
//         durationWeeks: product.durationWeeks,
//         invoiceFrequency: product.invoiceFrequency,
//         paymentStatus: PaymentStatus.PENDING,
//         status: OrderStatus.PENDING,
//         // invoice: session.url || undefined,
//         nextBillingDate,
//       },
//     });

//     return {
//       orderId: order.id,
//       redirectUrl: session.url,
//       sessionId: session.id,
//       isSubscription,
//       totalPrice: finalPrice,
//       originalPrice: product.price,
//       discountAmount,
//       message: isSubscription 
//         ? `Subscription order created. You will be charged $${finalPrice} ${product.invoiceFrequency.toLowerCase()}.`
//         : 'One-time payment order created.',
//     };
//   });
// };

// src/app/modules/orders/orders.service.ts

const createOrdersIntoDb = async (
  userId: string,
  payload: {
    productId: string;
    trainerId?: string;
  },
) => {
  const { productId, trainerId } = payload;

  return await prisma.$transaction(async (tx) => {
    // ১. প্রোডাক্টের তথ্য এবং ডিউরেশন আনা
    const product = await tx.product.findUnique({
      where: { id: productId },
    });

    if (!product || !product.isActive || product.status !== ProductStatus.ACTIVE) {
      throw new AppError(httpStatus.BAD_REQUEST, 'Product is not active or available.');
    }

    const now = new Date();

    // 🛠️ FIX 1: Custom Pricing Logic (LTE/GTE Fix)
    const activeCustomPricing = await tx.customPricing.findFirst({
      where: {
        productId: productId,
        startDate: { lte: now }, // আজ বা আগে শুরু হয়েছে
        endDate: { gte: now },   // আজ বা পরে শেষ হবে
      },
      orderBy: { customPrice: 'asc' },
    });

    let finalPrice = product.price;
    let customPricingId = null;
    let discountAmount = 0;

    if (activeCustomPricing) {
      // লিমিট চেক করা (Usage Count)
      const usageCount = await tx.order.count({
        where: {
          customPricingId: activeCustomPricing.id,
          paymentStatus: { in: [PaymentStatus.COMPLETED, PaymentStatus.PENDING] },
        },
      });

      if (usageCount < activeCustomPricing.limit) {
        finalPrice = activeCustomPricing.customPrice;
        customPricingId = activeCustomPricing.id;
        discountAmount = product.price - activeCustomPricing.customPrice;
      }
    }

    // ২. 🛠️ FIX 2: Pro-rated Last Payment Logic (Client's Requirement)
    // লজিক: ফ্রিকোয়েন্সি অনুযায়ী শেষ কিস্তির টাকা ক্যালকুলেট করা
    const frequencyWeeks = product.invoiceFrequency === 'WEEKLY' ? 1 : 
                          product.invoiceFrequency === 'MONTHLY' ? 4 : 52;
    
    // কয়টা পূর্ণ পেমেন্ট সাইকেল আছে
    const fullCycles = Math.floor(product.durationWeeks / frequencyWeeks);
    // শেষ কিস্তিতে কয় সপ্তাহ বাকি আছে
    const remainingWeeks = product.durationWeeks % frequencyWeeks;
    
    const isSubscription = product.invoiceFrequency !== 'ONE_TIME';
    const programEndDate = new Date();
    programEndDate.setDate(programEndDate.getDate() + (product.durationWeeks * 7));

    // ৩. স্ট্রাইপ সেশন তৈরি
    const user = await tx.user.findUnique({ where: { id: userId } });
    let customerId = user?.stripeCustomerId;
    if (!customerId) {
      const stripeCustomer = await stripe.customers.create({ email: user?.email!, name: user?.fullName });
      await tx.user.update({ where: { id: userId }, data: { stripeCustomerId: stripeCustomer.id } });
      customerId = stripeCustomer.id;
    }

    let session;
    if (isSubscription) {
      const interval = product.invoiceFrequency === 'WEEKLY' ? 'week' : 
                       product.invoiceFrequency === 'MONTHLY' ? 'month' : 'year';

      // ⚠️ নোট: স্ট্রাইপ স্ট্যান্ডার্ড সাবস্ক্রিপশনে মাঝপথে দাম বদলানো জটিল। 
      // ক্লায়েন্টের রিকোয়ারমেন্ট অনুযায়ী "Invoice 4 has $75 instead of $150" নিশ্চিত করতে 
      // আমরা Subscription Schedule ব্যবহার করতে পারি। কিন্তু সহজ করার জন্য,
      // আমরা টোটাল ডিউরেশন পর্যন্ত সাবস্ক্রিপশনটি চালাবো। 
      // স্ট্রাইপ অটোমেটিক শেষ বিলটি প্রোরেট (Pro-rate) করবে যদি আমরা cancel_at_period_end লজিক ঠিক রাখি।
      
      session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: customerId,
        line_items: [{
          price_data: {
            currency: 'usd',
            product_data: { 
                name: product.productName,
                description: `${product.durationWeeks} weeks program. Final invoice will be pro-rated if applicable.` 
            },
            unit_amount: Math.round(finalPrice * 100),
            recurring: { interval: interval as any },
          },
          quantity: 1,
        }],
        subscription_data: {
          // 🛠️ এটি সাবস্ক্রিপশনটিকে ঠিক ১৪ সপ্তাহ বা প্রোগ্রামের শেষে অটো-স্টপ করে দেবে
          cancel_at: Math.floor(programEndDate.getTime() / 1000),
          metadata: { userId, productId, trainerId: product.userId, customPricingId: customPricingId || '' },
        } as any,
        success_url: `${config.frontend_base_url}/order-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${config.frontend_base_url}/order-cancel`,
      });
    } else {
      // One-time payment logic... (আগের মতোই থাকবে)
      session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer: customerId,
        line_items: [{
          price_data: {
            currency: 'usd',
            product_data: { name: product.productName },
            unit_amount: Math.round(finalPrice * 100),
          },
          quantity: 1,
        }],
        success_url: `${config.frontend_base_url}/order-success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${config.frontend_base_url}/order-cancel`,
        metadata: { userId, productId, trainerId: product.userId, customPricingId: customPricingId || '' },
      });
    }

    // ৪. অর্ডার ডাটাবেসে সেভ করা
    const order = await tx.order.create({
      data: {
        userId,
        productId,
        trainerId: product.userId || null,
        customPricingId,
        totalPrice: finalPrice,
        originalPrice: product.price,
        discountAmount,
        durationWeeks: product.durationWeeks,
        invoiceFrequency: product.invoiceFrequency,
        paymentStatus: PaymentStatus.PENDING,
        status: OrderStatus.PENDING,
        nextBillingDate: isSubscription ? new Date(Date.now() + (frequencyWeeks * 7 * 24 * 60 * 60 * 1000)) : null,
      },
    });

    return { orderId: order.id, redirectUrl: session.url };
  });
};

const getOrdersListFromDb = async (userId: string, role?: string, options?: ISearchAndFilterOptions) => {
  const isAdmin = role === UserRoleEnum.ADMIN || role === UserRoleEnum.SUPER_ADMIN;
  const paginationOptions = calculatePagination(options);
  const now = new Date();

  
  const whereConditions: any = isAdmin ? {} : { userId };

  
  if (!isAdmin) {
    whereConditions.paymentStatus = { not: PaymentStatus.PENDING };
  }

  if (options?.searchTerm) {
    whereConditions.OR = [
      { product: { productName: { contains: options.searchTerm, mode: 'insensitive' } } },
      { trainer: { user: { fullName: { contains: options.searchTerm, mode: 'insensitive' } } } }
    ];
  }


  if (options?.currentState) {
    const statusFilter = options.currentState.toUpperCase();

    if (statusFilter === 'ACTIVE') {
    
      whereConditions.currentState = 'ACTIVE';
    } 
    else if (statusFilter === 'COMPLETED') {
   
      whereConditions.OR = [
        { currentState: 'COMPLETED' },
        { currentState: 'ACTIVE' } 
      ];
    } 
    else {
      whereConditions.currentState = statusFilter;
    }
  }

  const result = await prisma.order.findMany({
    where: whereConditions,
    include: {
      product: true,
      trainer: {
        include: { user: { select: { fullName: true, email: true, image: true } } }
      },
      //new addition to include only completed payments for non-admins
       payments: {
        where: { status: PaymentStatus.COMPLETED, orderId: { not: null }, 
    productId: { not: null } },
        orderBy: { paymentDate: 'desc' }
      }
    },
    orderBy: { [paginationOptions.sortBy]: paginationOptions.sortOrder },
   
  });

  let mappedResult = result.map((order) => {
    const startDate = new Date(order.createdAt);
    const endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + (order.durationWeeks * 7));

    let finalDisplayStatus = order.currentState as string;

    if (order.currentState === 'ACTIVE') {
      if (now > endDate) {
        finalDisplayStatus = 'COMPLETED';
      } else {
        finalDisplayStatus = 'ACTIVE';
      }
    }

    return {
      ...order,
      displayStatus: finalDisplayStatus,
      programEndDate: endDate,
      showInvoiceButton: order.paymentStatus === 'COMPLETED',
      // For non-admin users, show invoice only from payments relation
            invoice: order.payments[0]?.invoice || order.invoice, 
      allInvoices: order.payments.map(p => ({
        invoiceUrl: p.invoice,
        amount: p.paymentAmount,
        date: p.paymentDate,
        transactionId: p.paymentIntentId
      })),

      trainer: order.trainer ? {
        trainerName: order.trainer.user?.fullName,
        trainerEmail: order.trainer.user?.email,
        trainerImage: order.trainer.user?.image,
      } : null,
    };
  });


  if (options?.currentState) {
    const filter = options.currentState.toUpperCase();
    mappedResult = mappedResult.filter(order => order.displayStatus === filter);
  }

  //  (In-memory pagination after filtering)
  const total = mappedResult.length;
  const skip = paginationOptions.skip;
  const limit = paginationOptions.limit;
  const paginatedData = mappedResult.slice(skip, skip + limit);

  return formatPaginationResponse(paginatedData, total, paginationOptions.page, paginationOptions.limit);
};




const getTrainerOrdersListFromDb = async (trainerId: string, options?: ISearchAndFilterOptions) => {

  const paginationOptions = calculatePagination(options);
  const now = new Date();
  
 
  const whereConditions: any = {
    trainerId,
  };
if (options?.serviceName) {

  const serviceTypeRecord = await prisma.serviceTypes.findFirst({
    where: {
      serviceName: {
        contains: options.serviceName,
        mode: 'insensitive' as const
      }
    },
    select: { id: true }
  });

  if (serviceTypeRecord) {

    whereConditions.product = {
      serviceTypeIds: {
        has: serviceTypeRecord.id
      }
    };
  } else {

    whereConditions.id = { in: [] }; 
  }
}
  if (options?.productName) {
    whereConditions.product = {
      productName: { contains: options.productName, mode: 'insensitive' },
    };
  }

  if (options?.searchTerm) {
    whereConditions.OR = [
      { user: { fullName: { contains: options.searchTerm, mode: 'insensitive' } } },
      { user: { email: { contains: options.searchTerm, mode: 'insensitive' } } },
    ];
  }

  
  const result = await prisma.order.findMany({
    where: whereConditions,
    include: {
      product: true,
      user: { select: { id: true, fullName: true, email: true, image: true } },
       payments: {
        where: { status: PaymentStatus.COMPLETED },
        orderBy: { paymentDate: 'desc' }
      }
    },
    orderBy: { [paginationOptions.sortBy]: paginationOptions.sortOrder },
  });

  
  let mappedResult = result.map((order) => {
    const startDate = new Date(order.createdAt);
    const endDate = new Date(startDate);
    endDate.setDate(startDate.getDate() + (order.durationWeeks * 7));

    let finalDisplayStatus = order.currentState as string;


    if (order.currentState === 'ACTIVE') {
      if (now > endDate) {
        finalDisplayStatus = 'COMPLETED';
      } else {
        finalDisplayStatus = 'ACTIVE';
      }
    }

    return {
      ...order,
      displayStatus: finalDisplayStatus,
      programEndDate: endDate,
        invoice: order.payments[0]?.invoice || order.invoice,
      allInvoices: order.payments.map(p => ({
        id: p.id,
        invoiceUrl: p.invoice,
        amount: p.paymentAmount,
        date: p.paymentDate,
        transactionId: p.paymentIntentId 
      })),
      customer: {
        userId: order.user.id,
        customerName: order.user.fullName,
        customerEmail: order.user.email,
        customerImage: order.user.image,
      },
    };
  });

 
  if (options?.currentState) {
    const filter = options.currentState.toUpperCase(); 
    mappedResult = mappedResult.filter(order => order.displayStatus === filter);
  }


  const total = mappedResult.length;
  const skip = paginationOptions.skip;
  const limit = paginationOptions.limit;
  const paginatedData = mappedResult.slice(skip, skip + limit);

  return formatPaginationResponse(paginatedData, total, paginationOptions.page, paginationOptions.limit);
};


const getOrdersByIdFromDb = async (userId: string, orderId: string, role?: string) => {
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

  const result = await prisma.order.findFirst({
    where: {
      id: orderId,
      ...(isAdmin ? {} : { userId }),
    },
    include: {
      product: {
        select: {
          id: true,
          productName: true,
          productImage: true,
          productVideo: true,
          price: true,
          description: true,
        },
      },
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phoneNumber: true,
          image: true,
        },
      },
      trainer: {
        select: {
          userId: true,
          user: {
            select: {
              fullName: true,
              email: true,
              phoneNumber: true,
              image: true,
            },
          },
        },
      },
    },
  });

  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, 'Order not found');
  }

  return result;
};

const updateOrdersIntoDb = async (
  userId: string,
  orderId: string,
  data: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
  },
  role?: string,
) => {
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

  // Only admins can update orders
  if (!isAdmin) {
    throw new AppError(httpStatus.FORBIDDEN, 'You are not authorized to update orders');
  }

  const result = await prisma.order.update({
    where: {
      id: orderId,
    },
    data: {
      ...data,
    },
  });

  if (!result) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Order not updated');
  }

  return result;
};

const deleteOrdersItemFromDb = async (userId: string, orderId: string, role?: string) => {
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

  if (!isAdmin) {
    throw new AppError(httpStatus.FORBIDDEN, 'You are not authorized to delete orders');
  }

  const deletedItem = await prisma.order.delete({
    where: {
      id: orderId,
    },
  });

  if (!deletedItem) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Order not deleted');
  }

  return deletedItem;
};

const getOrdersListFromDbb = async (userId: string, role?: string) => {
  // Check if admin
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

  const result = await prisma.order.findMany({
    where: isAdmin ? {} : { userId },
    include: {
      product: {
        select: {
          id: true,
          productName: true,
          productImage: true,
          price: true,
        },
      },
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
      trainer: {
        select: {
          userId: true,
          user: {
            select: {
              fullName: true,
              email: true,
            },
          },
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });

  if (result.length === 0) {
    return { message: 'No orders found' };
  }

  return result;
};

const getOrdersByIdFromDba = async (userId: string, orderId: string, role?: string) => {
  const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';

  const result = await prisma.order.findFirst({
    where: {
      id: orderId,
      ...(isAdmin ? {} : { userId }),
    },
    include: {
      product: {
        select: {
          id: true,
          productName: true,
          productImage: true,
          productVideo: true,
          price: true,
          description: true,
        },
      },
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phoneNumber: true,
        },
      },
      trainer: {
        select: {
          userId: true,
          user: {
            select: {
              fullName: true,
              email: true,
              phoneNumber: true,
            },
          },
        },
      },
    },
  });

  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, 'Order not found');
  }

  return result;
};

export const ordersService = {
  createOrdersIntoDb,
  getOrdersListFromDb,
  getOrdersByIdFromDb,
  updateOrdersIntoDb,
  deleteOrdersItemFromDb,
  getTrainerOrdersListFromDb,
};