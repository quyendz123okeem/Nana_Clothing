ALTER TABLE "User" ADD COLUMN "phone" TEXT, ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE TABLE "SignupChallenge" (
 "id" TEXT PRIMARY KEY, "email" TEXT NOT NULL UNIQUE, "phone" TEXT NOT NULL UNIQUE,
 "name" TEXT NOT NULL,"password" TEXT NOT NULL,"providerSid" TEXT,"codeHash" TEXT,
 "attempts" INTEGER NOT NULL DEFAULT 0,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "SignupChallenge_expiresAt_idx" ON "SignupChallenge"("expiresAt");
