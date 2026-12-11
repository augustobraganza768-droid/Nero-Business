-- CreateEnum
CREATE TYPE "GoogleChallengePurpose" AS ENUM ('LOGIN', 'LINK_ACCOUNT', 'REAUTHENTICATE');

-- AlterTable
ALTER TABLE "google_auth_challenges" ADD COLUMN     "purpose" "GoogleChallengePurpose" NOT NULL DEFAULT 'LOGIN',
ADD COLUMN     "sessionId" TEXT,
ADD COLUMN     "userId" TEXT;

-- CreateIndex
CREATE INDEX "google_auth_challenges_userId_sessionId_idx" ON "google_auth_challenges"("userId", "sessionId");
