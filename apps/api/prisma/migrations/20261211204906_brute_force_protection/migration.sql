-- CreateTable
CREATE TABLE "login_protections" (
    "id" TEXT NOT NULL,
    "identifierHash" TEXT NOT NULL,
    "failedAttempts" INTEGER NOT NULL DEFAULT 0,
    "windowStartedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "login_protections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "login_protections_identifierHash_key" ON "login_protections"("identifierHash");

-- CreateIndex
CREATE INDEX "login_protections_lockedUntil_idx" ON "login_protections"("lockedUntil");

-- CreateIndex
CREATE INDEX "login_protections_lastAttemptAt_idx" ON "login_protections"("lastAttemptAt");
