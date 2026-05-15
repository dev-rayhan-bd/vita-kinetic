import prisma from "./prisma";

let forbiddenWordsCache: string[] = [];

export const loadForbiddenWords = async () => {
  try {
    const words = await prisma.forbiddenWord.findMany({
      select: { word: true }
    });
    forbiddenWordsCache = words.map(w => w.word.toLowerCase());
    console.log(`✅ Forbidden words loaded into memory: ${forbiddenWordsCache.length}`);
  } catch (error) {
    console.error("❌ Failed to load forbidden words:", error);
  }
};

export const getForbiddenWords = () => forbiddenWordsCache;