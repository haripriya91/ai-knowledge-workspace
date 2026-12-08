-- Additive migration: retain existing assets and generated content.
ALTER TABLE "assets" ADD COLUMN "summaryCacheKey" TEXT,
                     ADD COLUMN "flashcardCacheKey" TEXT,
                     ADD COLUMN "quizCacheKey" TEXT;
