-- CreateTable
CREATE TABLE "google_auth_challenges" (
    "id" TEXT NOT NULL,
    "nonceHash" TEXT NOT NULL,
    "bindingHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "google_auth_challenges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "google_auth_challenges_nonceHash_key" ON "google_auth_challenges"("nonceHash");

-- CreateIndex
CREATE INDEX "google_auth_challenges_expiresAt_idx" ON "google_auth_challenges"("expiresAt");
