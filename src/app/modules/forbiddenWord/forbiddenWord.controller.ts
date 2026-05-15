import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { forbiddenWordService } from "./forbiddenWord.services";


const addWord = catchAsync(async (req, res) => {
  const result = await forbiddenWordService.addWord(req.body.word);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: "Word added to forbidden list",
    data: result,
  });
});

const getAllWords = catchAsync(async (req, res) => {
  const result = await forbiddenWordService.getAllWords();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Forbidden words retrieved",
    data: result,
  });
});

const deleteWord = catchAsync(async (req, res) => {
  await forbiddenWordService.deleteWord(req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Word removed from forbidden list",
    data: null,
  });
});

export const forbiddenWordController = { addWord, getAllWords, deleteWord };