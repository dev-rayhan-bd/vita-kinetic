import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { moderationService } from "./moderation.services";


const reportMessage = catchAsync(async (req, res) => {
  const result = await moderationService.reportMessage(req.user.id, req.body);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: "Report submitted successfully",
    data: result,
  });
});



const deleteMessage = catchAsync(async (req, res) => {
  await moderationService.deleteInappropriateMessage(req.params.chatId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Inappropriate message deleted",
    data: null,
  });
});

const blockUser = catchAsync(async (req, res) => {
  await moderationService.blockUser(req.params.userId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "User has been blocked globally",
    data: null,
  });
});
const addReason = catchAsync(async (req, res) => {
  const result = await moderationService.addReportReason(req.body.title);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: "Report reason added",
    data: result,
  });
});

const getReasons = catchAsync(async (req, res) => {
  const result = await moderationService.getReportReasons();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Reasons retrieved successfully",
    data: result,
  });
});
const deleteReason = catchAsync(async (req, res) => {
  const { id } = req.params;
  await moderationService.deleteReportReason(id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Report reason deleted successfully",
    data: null,
  });
});

const getAllReports = catchAsync(async (req, res) => {
  const result = await moderationService.getAllReportsFromDb(req.query);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Reports retrieved successfully",
    meta: result.meta,
    data: result.data,
  });
});

const updateStatus = catchAsync(async (req, res) => {
  const result = await moderationService.updateReportStatus(req.params.id, req.body.status);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Report status updated successfully",
    data: result,
  });
});
export const moderationController = { reportMessage, getAllReports, deleteMessage, blockUser, addReason, getReasons, deleteReason ,updateStatus};