import prisma from '../../utils/prisma';
import { MessageType, SupportStatus } from '@prisma/client';
import AppError from '../../errors/AppError';
import httpStatus from 'http-status';
import emailSender from '../../utils/emailSender';
import { calculatePagination, formatPaginationResponse, getPaginationQuery } from '../../utils/pagination';

import { ISearchAndFilterOptions } from '../../interface/pagination.type';
import { notificationService } from '../notification/notification.service';

type CreateSupportPayload = {
  type: MessageType;
  message: string;
};

const createSupportIntoDb = async (
  userId: string,
  payload: CreateSupportPayload,
) => {
  // 1️⃣ Validate user exists
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      fullName: true,
      email: true,
      phoneNumber: true,
      isDeleted: true,
    },
  });

  if (!user || user.isDeleted) {
    throw new AppError(httpStatus.NOT_FOUND, 'User not found');
  }

  // 2️⃣ Prepare user display data safely
  const userName =
    user.fullName ||
    user.email?.split('@')[0] ||
    null;

  // 3️⃣ Create support ticket
  const support = await prisma.support.create({
    data: {
      message: payload.message.trim(),
      userName,
      userEmail: user.email,
      userPhone: user.phoneNumber ?? null,
      userId,
      type: payload.type,
      status: SupportStatus.OPEN,
    },
  });

  return {
    id: support.id,
    type: support.type,
    message: support.message,
    status: support.status,
    createdAt: support.createdAt,
    updatedAt: support.updatedAt,
  };
};


const getSupportListFromDb = async (userId: string, options: ISearchAndFilterOptions) => {
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);

  // Build the complete where clause manually
  const whereQuery: any = {
    userId: userId,
  };

  // Add search conditions
  if (options.searchTerm) {
    whereQuery.OR = [
      {
        message: {
          contains: options.searchTerm,
          mode: 'insensitive' as const,
        },
      },
      // {
      //   userName: {
      //     contains: options.searchTerm,
      //     mode: 'insensitive' as const,
      //   },
      // },
      // {
      //   userEmail: {
      //     contains: options.searchTerm,
      //     mode: 'insensitive' as const,
      //   },
      // },
      // {
      //   userPhone: {
      //     contains: options.searchTerm,
      //     mode: 'insensitive' as const,
      //   },
      // },
    ];
  }

  // Add filter conditions
  if (options.status) {
    whereQuery.status = options.status;
  }

  // Date range filter for creation date
  if (options.startDate || options.endDate) {
    whereQuery.createdAt = {};
    if (options.startDate) {
      whereQuery.createdAt.gte = new Date(options.startDate);
    }
    if (options.endDate) {
      whereQuery.createdAt.lte = new Date(options.endDate);
    }
  }

  // Sorting
  const orderBy = {
    [sortBy]: sortOrder,
  };

  // Fetch total count for pagination
  const total = await prisma.support.count({ where: whereQuery });

if (total === 0) {
  return formatPaginationResponse([], 0, page, limit);
}

  // Fetch paginated data
  const supports = await prisma.support.findMany({
    where: whereQuery,
    skip,
    take: limit,
    orderBy,
    include: {
      reply: {
        select: {
          id: true,
          message: true,
          status: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      },
      _count: {
        select: {
          reply: true,
        },
      },
    },
  });

  // Transform data to include additional fields
  const transformedSupports = supports.map(support => ({
    id: support.id,
    message: support.message,
    // userName: support.userName,
    // userEmail: support.userEmail,
    // userPhone: support.userPhone,
    status: support.status,
    type: support.type,
    createdAt: support.createdAt,
    updatedAt: support.updatedAt,
    
    // Reply statistics
    // totalReplies: support._count.reply,
    // hasReplies: support._count.reply > 0,
    reply: support.reply.length > 0 ? support.reply[0] : null,
    
    // Status indicators
    // isOpen: support.status === SupportStatus.OPEN,
    // isInProgress: support.status === SupportStatus.IN_PROGRESS,
    // isClosed: support.status === SupportStatus.CLOSED,
    
    // All replies
    // replies: support.reply,
  }));

  return formatPaginationResponse(transformedSupports, total, page, limit);
};

const getAllSupportListFromDb = async (options: ISearchAndFilterOptions) => {
  const { page, limit, skip, sortBy, sortOrder } = calculatePagination(options);
  // Build the complete where clause manually
  const whereQuery: any = {};
  // Add search conditions
  if (options.searchTerm) {
    whereQuery.OR = [
      {
        message: {
          contains: options.searchTerm,
          mode: 'insensitive' as const,
        },
      },
      {
        userName: {
          contains: options.searchTerm,
          mode: 'insensitive' as const,
        },
      },
      {
        userEmail: {
          contains: options.searchTerm,
          mode: 'insensitive' as const,
        },
      },
      {
        userPhone: {
          contains: options.searchTerm,
          mode: 'insensitive' as const,
        },
      },
    ];
  }

  // Add filter conditions
  if (options.status) {
    whereQuery.status = options.status;
  }

  // Date range filter for creation date
  if (options.startDate || options.endDate) {
    whereQuery.createdAt = {};
    if (options.startDate) {
      whereQuery.createdAt.gte = new Date(options.startDate);
    }
    if (options.endDate) {
      whereQuery.createdAt.lte = new Date(options.endDate);
    }
  }

  // Sorting
  const orderBy = {
    [sortBy]: sortOrder,
  };

  // Fetch total count for pagination
  const total = await prisma.support.count({ where: whereQuery });

if (total === 0) {
  return formatPaginationResponse([], 0, page, limit);
}

  // Fetch paginated data
  const supports = await prisma.support.findMany({
    where: whereQuery,
    skip,
    take: limit,
    orderBy,
    include: {
      reply: {
        select: {
          id: true,
          message: true,
          status: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      },
      _count: {
        select: {
          reply: true,
        },
      },
    },
  });

  // Transform data to include additional fields
  const transformedSupports = supports.map(support => ({
    id: support.id,
    message: support.message,
    userName: support.userName,
    userEmail: support.userEmail,
    userPhone: support.userPhone,
    status: support.status,
    type: support.type,
    createdAt: support.createdAt,
    updatedAt: support.updatedAt,
    
    // Reply statistics
    // totalReplies: support._count.reply,
    // hasReplies: support._count.reply > 0,
    reply: support.reply.length > 0 ? support.reply[0] : null,
    
    // Status indicators
    // isOpen: support.status === SupportStatus.OPEN,
    // isInProgress: support.status === SupportStatus.IN_PROGRESS,
    // isClosed: support.status === SupportStatus.CLOSED,
    
    // All replies
    // replies: support.reply,
  }));

  return formatPaginationResponse(transformedSupports, total, page, limit);
}
  

const getSupportByIdFromDb = async (userId: string, supportId: string) => {
  const result = await prisma.support.findUnique({
    where: {
      id: supportId,
    },
    include: {
      reply: {
        select: {
          id: true,
          message: true,
          status: true,
          createdAt: true,
      },
    }
    },
  });
  if (!result) {
    throw new AppError(httpStatus.NOT_FOUND, 'support not found');
  }

  const updateStatus = await prisma.support.update({
    where: {
      id: supportId,
    },
    data: {
      status: SupportStatus.IN_PROGRESS,
    },
  });
  if (!updateStatus) {
    throw new AppError(httpStatus.BAD_REQUEST, 'status not updated');
  }

  return result;
};

const updateSupportIntoDb = async (
  userId: string,
  supportId: string,
  data: any,
) => {
  return await prisma.$transaction(async tx => {
    const findExisting = await tx.support.findUnique({
      where: {
        id: supportId,
      },
    });
    if (!findExisting) {
      throw new AppError(httpStatus.NOT_FOUND, 'support not found');
    }

    if (findExisting.status === SupportStatus.CLOSED) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        'This ticket is already closed',
      );
    }


    const result = await tx.support.update({
      where: {
        id: supportId,
      },
      data: {
        status: SupportStatus.CLOSED,
      },
    });
    if (!result) {
      throw new AppError(httpStatus.BAD_REQUEST, 'supportId, not updated');
    }

    const updateReply = await tx.reply.create({
      data: {
        message: data.message,
        userId: userId,
        supportId: supportId,
      },
    });
    if (!updateReply) {
      throw new AppError(httpStatus.BAD_REQUEST, 'reply not created');
    }
    // Send notification to user about ticket update
   if (findExisting.userId) {
      await notificationService.sendNotification(
        'Support Ticket Updated', 
        `Your support ticket has been answered and closed. Message: ${data.message.substring(0, 50)}...`, 
        findExisting.userId, 
        JSON.stringify({ type: 'SUPPORT_TICKET', supportId: supportId }) 
      );
    }
    await emailSender(
  "Support Ticket Updated",
  findExisting.userEmail, 
  `<p>Your support ticket (ID: ${supportId}) has been resolved and closed.</p>
   <p><strong>Admin Message:</strong> ${data.message}</p>`
)
    return {
      id: result.id,
      type: result.type,
      message: result.message,
      status: result.status,
      createdAt: result.createdAt,
      updatedAt: result.updatedAt,
      reply: {
        id: updateReply.id,
        message: updateReply.message,
        createdAt: updateReply.createdAt,
      },
    };
  });
};

const deleteSupportItemFromDb = async (userId: string, supportId: string) => {
  const deletedItem = await prisma.support.delete({
    where: {
      id: supportId,
    },
  });
  if (!deletedItem) {
    throw new AppError(httpStatus.BAD_REQUEST, 'supportId, not deleted');
  }

  return deletedItem;
};

export const supportService = {
  createSupportIntoDb,
  getSupportListFromDb,
  getAllSupportListFromDb,
  getSupportByIdFromDb,
  updateSupportIntoDb,
  deleteSupportItemFromDb,
};
