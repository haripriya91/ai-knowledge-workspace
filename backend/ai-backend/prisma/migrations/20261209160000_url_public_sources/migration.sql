BEGIN;
-- AlterTable
ALTER TABLE "assets" ADD COLUMN     "fetchedAt" TIMESTAMP(3),
ADD COLUMN     "finalUrl" TEXT,
ADD COLUMN     "sourceAuthor" TEXT,
ADD COLUMN     "sourceLicense" TEXT,
ADD COLUMN     "sourceLicenseUrl" TEXT,
ADD COLUMN     "sourcePublisher" TEXT,
ADD COLUMN     "sourceTitle" TEXT;

-- CreateTable
CREATE TABLE "public_sources" (
    "slug" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'unprocessed',
    "title" TEXT,
    "finalUrl" TEXT,
    "extractedText" TEXT,
    "contentHash" TEXT,
    "fetchedAt" TIMESTAMP(3),
    "summary" TEXT,
    "summaryKey" TEXT,
    "errorCode" TEXT,
    "processingAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "public_sources_pkey" PRIMARY KEY ("slug")
);


COMMIT;
