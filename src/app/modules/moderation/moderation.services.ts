import httpStatus from "http-status";
import AppError from "../../errors/AppError";
import prisma from "../../utils/prisma";
import { UserStatus } from "@prisma/client";
import { calculatePagination, formatPaginationResponse } from "../../utils/pagination";
import { ISearchAndFilterOptions } from "../../interface/pagination.type";
import { notificationService } from "../notification/notification.service";







const deleteInappropriateMessage = async (chatId: string) => {

  const relatedReports = await prisma.chatReport.findMany({
    where: { chatId: chatId }
  });


  const chatMessage = await prisma.chat.findUnique({ where: { id: chatId } });
  if (chatMessage && chatMessage.senderId) {
    await notificationService.sendNotification(
      "Content Removed",
      "One of your messages was removed for violating our community guidelines.",
      chatMessage.senderId,
      JSON.stringify({ type: 'CONTENT_REMOVED' })
    );
  }


  await prisma.chat.delete({ where: { id: chatId } });


  for (const report of relatedReports) {
    await notificationService.sendNotification(
      "Report Outcome",
      "The content you reported has been removed. Thank you for your feedback.",
      report.reporterId,
      JSON.stringify({ type: 'ACTION_TAKEN' })
    );
  }
};


const blockUser = async (targetUserId: string) => {
  const updatedUser = await prisma.user.update({
    where: { id: targetUserId },
    data: { status: UserStatus.BLOCKED },
  });


  await notificationService.sendNotification(
    "Account Suspended",
    "Your account has been suspended due to multiple violations of our terms.",
    targetUserId,
    JSON.stringify({ type: 'ACCOUNT_BLOCKED' })
  );

  return updatedUser;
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

  const isUsed = await prisma.chatReport.findFirst({
    where: { reasonId: id }
  });

  if (isUsed) {

    throw new AppError(
      httpStatus.BAD_REQUEST, 
      "This reason cannot be deleted because it is already linked to existing reports"
    );
  }

  return await prisma.reportReason.delete({
    where: { id }
  });
};
const reportMessage = async (userId: string, data: { reportedUserId: string, chatId?: string, reasonId: string }) => {

  const reasonExists = await prisma.reportReason.findUnique({
    where: { id: data.reasonId }
  });

  if (!reasonExists) {
    throw new AppError(httpStatus.BAD_REQUEST, "Invalid report reason ID");
  }

const report = await prisma.chatReport.create({
    data: {
      reporterId: userId,
      reportedUserId: data.reportedUserId,
      chatId: data.chatId,
      reasonId: data.reasonId,
    },
  });

  await notificationService.sendNotification(
    "Report Received",
    "Thank you for reporting. Our team is reviewing the issue.",
    userId,
    JSON.stringify({ type: 'REPORT_SUBMITTED', reportId: report.id })
  );

  return report;
};






const updateReportStatus = async (id: string, status: any) => {
  const report = await prisma.chatReport.update({
    where: { id },
    data: { status },
    include: { reporter: true } 
  });

 
  if (status === 'RESOLVED') {
    await notificationService.sendNotification(
      "Report Update",
      "We have reviewed your report and taken necessary action. Thank you for keeping our community safe.",
      report.reporterId,
      JSON.stringify({ type: 'REPORT_RESOLVED', reportId: report.id })
    );
  }

  return report;
};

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