-- Refuse ambiguous existing accounts; never merge account ownership automatically.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM users GROUP BY lower(btrim(email)) HAVING count(*) > 1) THEN
  RAISE EXCEPTION 'Duplicate normalised user emails exist. Resolve them before applying this migration.';
 END IF;
END $$;
UPDATE users SET email = lower(btrim(email));
ALTER TABLE users ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX users_normalised_email_key ON users (lower(btrim(email)));
CREATE TABLE demo_ai_usage (
 id TEXT NOT NULL PRIMARY KEY,
 "actorId" TEXT NOT NULL,
 month TEXT NOT NULL,
 day TEXT NOT NULL,
 "reservedMicroUsd" INTEGER NOT NULL,
 "inputTokens" INTEGER,
 "outputTokens" INTEGER,
 status TEXT NOT NULL DEFAULT 'reserved',
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "finishedAt" TIMESTAMP(3)
);
CREATE INDEX demo_ai_usage_month_idx ON demo_ai_usage(month);
CREATE INDEX "demo_ai_usage_actorId_day_idx" ON demo_ai_usage("actorId", day);
