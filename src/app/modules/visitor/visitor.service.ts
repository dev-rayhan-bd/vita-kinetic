import prisma from '../../utils/prisma';
import AppError from '../../errors/AppError';
import httpStatus from 'http-status';


// const trackVisitorInDb = async (data: {
//   userId?: string;
//   ipAddress?: string;
//   userAgent?: string;
//   referer?: string;
//   page?: string;
//   deviceType?: string;
//   country?: string;
//   city?: string;
//   isBot?: boolean;
// }) => {

//   const today = new Date();
//   today.setHours(0, 0, 0, 0);


//   const existingVisitor = await prisma.websiteVisitor.findFirst({
//     where: {
//       OR: [

//         ...(data.userId ? [{ userId: data.userId }] : []),

//         { ipAddress: data.ipAddress }
//       ],
//       createdAt: {
//         gte: today, 
//       },
//     },
//   });


//   if (existingVisitor) {
//     console.log(`--- Visitor already tracked for today: ${data.ipAddress} ---`);
//     return existingVisitor;
//   }


//   const visitor = await prisma.websiteVisitor.create({
//     data: {
//       userId: data.userId || null,
//       ipAddress: data.ipAddress,
//       userAgent: data.userAgent,
//       referrer: data.referer,
//       page: data.page,
//       deviceType: data.deviceType,
//       country: data.country,
//       city: data.city,
//       isBot: data.isBot || false,
//     },
//   });

//   console.log(`--- New Unique Visitor Tracked: ${data.ipAddress} ---`);
//   return visitor;
// };

// src/app/modules/visitor/visitor.service.ts

const trackVisitorInDb = async (data: {
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
  referer?: string;
  page?: string;
  deviceType?: string;
  isBot?: boolean;
}) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);


  const existingVisitor = await prisma.websiteVisitor.findFirst({
    where: {
      AND: [
        { ipAddress: data.ipAddress },
        { userAgent: data.userAgent },
        { createdAt: { gte: today } },
        ...(data.userId ? [{ userId: data.userId }] : []),
      ],
    },
  });

  if (existingVisitor) {
    console.log(`--- Already tracked: ${data.ipAddress} on this device today ---`);
    return existingVisitor;
  }

  const visitor = await prisma.websiteVisitor.create({
    data: {
      userId: data.userId || null,
      ipAddress: data.ipAddress,
      userAgent: data.userAgent,
      referrer: data.referer,
      page: data.page,
      deviceType: data.deviceType,
      isBot: data.isBot || false,
    },
  });

  console.log(`--- New Visitor Tracked! IP: ${data.ipAddress} ---`);
  return visitor;
};
const getVisitorStatsFromDb = async (options?: { days?: number }) => {
  const days = options?.days || 30;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  // Total visitors
  const totalVisitors = await prisma.websiteVisitor.count();

  // Recent visitors (last N days)
  const recentVisitors = await prisma.websiteVisitor.count({
    where: {
      createdAt: { gte: startDate },
    },
  });

  // Unique visitors (by IP or userId)
  const uniqueVisitors = await prisma.websiteVisitor.findMany({
    where: {
      createdAt: { gte: startDate },
    },
    distinct: ['userId', 'ipAddress'],
    select: {
      userId: true,
      ipAddress: true,
    },
  });

  // Visitors by page
  const visitorsByPage = await prisma.websiteVisitor.groupBy({
    by: ['page'],
    _count: {
      id: true,
    },
    where: {
      createdAt: { gte: startDate },
    },
    orderBy: {
      _count: {
        id: 'desc',
      },
    },
  });

  // Visitors by device type
  const visitorsByDevice = await prisma.websiteVisitor.groupBy({
    by: ['deviceType'],
    _count: {
      id: true,
    },
    where: {
      createdAt: { gte: startDate },
    },
  });

  // Registered vs anonymous visitors
  const registeredVisitors = await prisma.websiteVisitor.count({
    where: {
      userId: { not: null },
      createdAt: { gte: startDate },
    },
  });

  const anonymousVisitors = await prisma.websiteVisitor.count({
    where: {
      userId: null,
      createdAt: { gte: startDate },
    },
  });

  return {
    totalVisitors,
    recentVisitors,
    uniqueVisitorsCount: uniqueVisitors.length,
    registeredVisitors,
    anonymousVisitors,
    visitorsByPage: visitorsByPage.map(v => ({
      page: v.page || 'unknown',
      count: v._count.id,
    })),
    visitorsByDevice: visitorsByDevice.map(v => ({
      deviceType: v.deviceType || 'unknown',
      count: v._count.id,
    })),
  };
};

export const visitorService = {
  trackVisitorInDb,
  getVisitorStatsFromDb,
};
