import prisma from "../../utils/prisma";
import { loadForbiddenWords } from "../../utils/forbiddenWordsCache";

const addWord = async (word: string) => {
  const result = await prisma.forbiddenWord.create({
    data: { word: word.toLowerCase().trim() }
  });
  await loadForbiddenWords();//update cache after adding a new word
  return result;
};

const getAllWords = async () => {
  return await prisma.forbiddenWord.findMany({ orderBy: { createdAt: 'desc' } });
};

const deleteWord = async (id: string) => {
  const result = await prisma.forbiddenWord.delete({ where: { id } });
  await loadForbiddenWords(); //update cache after deleting a word
  return result;
};

export const forbiddenWordService = { addWord, getAllWords, deleteWord };