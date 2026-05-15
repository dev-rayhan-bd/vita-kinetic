import httpStatus from "http-status";
import AppError from "../../errors/AppError";
import prisma from "../../utils/prisma";
import { UserStatus } from "@prisma/client";
import { calculatePagination, formatPaginationResponse } from "../../utils/pagination";
import { ISearchAndFilterOptions } from "../../interface/pagination.type";







const deleteInappropriateMessage = async (chatId: string) => {
  return await prisma.chat.delete({
    where: { id: chatId },
  });
};


const blockUser = async (targetUserId: string) => {
  return await prisma.user.update({
    where: { id: targetUserId },
    data: { status: UserStatus.BLOCKED },
  });
};



const addReportReason = async (title: string) => {
  return await prisma.reportReason.create({
    data: { title }
  });
};

const getReportReasons = async () => {
  return await prisma.reportReason.findMany({
    where: { isActive: true },
    orderBy: { title: 'asc' }
  });
};

const deleteReportReason = async (id: string) => {
  return await prisma.reportReason.delete({ where: { id } });
};

const reportMessage = async (userId: string, data: { reportedUserId: string, chatId?: string, reasonId: string }) => {

  const reasonExists = await prisma.reportReason.findUnique({
    where: { id: data.reasonId }
  });

  if (!reasonExists) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid report reason ID");
  }

  return await prisma.chatReport.create({
    data: {
      reporterId: userId,
      reportedUserId: data.reportedUserId,
      chatId: data.chatId,
      reasonId: data.reasonId,
    },
  });
};






const updateReportStatus = async (id: string, status: any) => {
  return await prisma.chatReport.update({
    where: { id },
    data: { status }
  });
};

// const getAllReportsFromDb = async (options: ISearchAndFilterOptions) => {
//   const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

//   const whereConditions: any = {};

//   // Status Filter
//   if (options.status) {
//     whereConditions.status = options.status;
//   }

//   // Date Filter
//   if (options.startDate || options.endDate) {
//     whereConditions.createdAt = {
//       ...(options.startDate && { gte: new Date(options.startDate) }),
//       ...(options.endDate && { lte: new Date(options.endDate) }),
//     };
//   }

//   const [result, total] = await Promise.all([
//     prisma.chatReport.findMany({
//       where: whereConditions,
//       skip,
//       take: limit,
//       orderBy: { [sortBy]: sortOrder },
//       include: {
//         reporter: { select: { fullName: true, email: true, image: true } },
//         reportedUser: { select: { fullName: true, email: true, image: true } },
//         reportReason: { select: { title: true } },
//       },
//     }),
//     prisma.chatReport.count({ where: whereConditions }),
//   ]);

//   return formatPaginationResponse(result, total, page, limit);
// };

const getAllReportsFromDb = async (options: ISearchAndFilterOptions) => {

  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

  const whereConditions: any = {};


  if (options.status) {
    whereConditions.status = options.status;
  }


  if (options.startDate || options.endDate) {
    whereConditions.createdAt = {};
    
    if (options.startDate) {
      const start = new Date(options.startDate as string);
      start.setHours(0, 0, 0, 0);
      whereConditions.createdAt.gte = start;
    }
    
    if (options.endDate) {
      const end = new Date(options.endDate as string);
      end.setHours(23, 59, 59, 999);
      whereConditions.createdAt.lte = end;
    }
  }

  const [result, total] = await Promise.all([
    prisma.chatReport.findMany({
      where: whereConditions,
      skip,
      take: limit,
   
      orderBy: {
        [sortBy]: sortOrder, 
      },
      include: {
        reporter: { select: { fullName: true, email: true, image: true } },
        reportedUser: { select: { fullName: true, email: true, image: true } },
        reportReason: { select: { title: true } },
       chat: true 
      },
    }),
    prisma.chatReport.count({ where: whereConditions }),
  ]);

  return formatPaginationResponse(result, total, page, limit);
};



export const moderationService = {
  reportMessage,
  deleteInappropriateMessage,
  blockUser,
  addReportReason,
  getReportReasons,
  deleteReportReason,
  getAllReportsFromDb,
  updateReportStatus,
};