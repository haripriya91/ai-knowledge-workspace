ALTER TABLE users ADD COLUMN "privacyNoticeVersion" TEXT;
ALTER TABLE users ADD COLUMN "privacyAcknowledgedAt" TIMESTAMP(3);
-- Existing accounts remain unchanged. No historical acknowledgement is invented.
