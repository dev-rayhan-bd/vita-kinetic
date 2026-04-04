import { Request, Response } from 'express';
import { visitorService } from './visitor.service';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import httpStatus from 'http-status';

// Detect device type from user agent
const detectDeviceType = (userAgent?: string): string => {
  if (!userAgent) return 'unknown';

  const ua = userAgent.toLowerCase();
  if (/mobile|android|iphone|ipod|blackberry|windows phone/.test(ua)) {
    return 'mobile';
  } else if (/ipad|tablet|kindle|playbook|nexus 7|nexus 10/.test(ua)) {
    return 'tablet';
  } else {
    return 'desktop';
  }
};

const trackVisitor = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?.id || undefined;
  const ipAddress = req.ip || req.connection?.remoteAddress || undefined;
  const userAgent = req.get('user-agent');
  const referer = req.get('referer');
  const page = req.query.page as string || req.get('x-page-path') || '/';
  const deviceType = detectDeviceType(userAgent);

  // Simple bot detection (can be enhanced)
  const botPatterns = /bot|crawler|spider|scraper|curl|wget/i;
  const isBot = botPatterns.test(userAgent || '');

  const visitor = await visitorService.trackVisitorInDb({
    userId,
    ipAddress,
    userAgent,
    referer,
    page,
    deviceType,
    isBot,
  });

  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Visitor tracked successfully',
    data: visitor,
  });
});

const getVisitorStats = catchAsync(async (req: Request, res: Response) => {
  const days = req.query.days ? parseInt(req.query.days as string) : 30;

  const stats = await visitorService.getVisitorStatsFromDb({ days });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Visitor statistics retrieved successfully',
    data: stats,
  });
});

export const visitorController = {
  trackVisitor,
  getVisitorStats,
};
