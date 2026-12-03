CREATE TYPE "Role" AS ENUM ('ADMIN', 'STAFF', 'YOUTH');
CREATE TYPE "ApplicationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'WAITLISTED');

CREATE TABLE "User" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "passwordHash" TEXT NOT NULL,
  "displayName" TEXT NOT NULL,
  "role" "Role" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "YouthProfile" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "reference" TEXT NOT NULL,
  "firstName" TEXT NOT NULL,
  "lastName" TEXT NOT NULL,
  "age" INTEGER NOT NULL,
  "barangay" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "YouthProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Event" (
  "id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "capacity" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EventRegistration" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "youthId" TEXT NOT NULL,
  "ticketHash" TEXT NOT NULL,
  "checkedInAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventRegistration_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistanceProgram" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "capacity" INTEGER NOT NULL,
  "usedSlots" INTEGER NOT NULL DEFAULT 0,
  "open" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "AssistanceProgram_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistanceApplication" (
  "id" TEXT NOT NULL,
  "programId" TEXT NOT NULL,
  "youthId" TEXT NOT NULL,
  "status" "ApplicationStatus" NOT NULL DEFAULT 'PENDING',
  "statement" TEXT NOT NULL,
  "reviewerNote" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AssistanceApplication_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "YouthProfile_userId_key" ON "YouthProfile"("userId");
CREATE UNIQUE INDEX "YouthProfile_reference_key" ON "YouthProfile"("reference");
CREATE INDEX "YouthProfile_lastName_firstName_idx" ON "YouthProfile"("lastName", "firstName");
CREATE INDEX "YouthProfile_barangay_idx" ON "YouthProfile"("barangay");
CREATE INDEX "Event_startsAt_idx" ON "Event"("startsAt");
CREATE UNIQUE INDEX "EventRegistration_ticketHash_key" ON "EventRegistration"("ticketHash");
CREATE UNIQUE INDEX "EventRegistration_eventId_youthId_key" ON "EventRegistration"("eventId", "youthId");
CREATE INDEX "EventRegistration_eventId_checkedInAt_idx" ON "EventRegistration"("eventId", "checkedInAt");
CREATE UNIQUE INDEX "AssistanceApplication_programId_youthId_key" ON "AssistanceApplication"("programId", "youthId");
CREATE INDEX "AssistanceApplication_programId_status_createdAt_idx" ON "AssistanceApplication"("programId", "status", "createdAt");

ALTER TABLE "YouthProfile" ADD CONSTRAINT "YouthProfile_age_check" CHECK ("age" BETWEEN 13 AND 40);
ALTER TABLE "Event" ADD CONSTRAINT "Event_capacity_check" CHECK ("capacity" > 0);
ALTER TABLE "AssistanceProgram" ADD CONSTRAINT "AssistanceProgram_capacity_check" CHECK ("capacity" > 0);
ALTER TABLE "AssistanceProgram" ADD CONSTRAINT "AssistanceProgram_usedSlots_check" CHECK ("usedSlots" >= 0 AND "usedSlots" <= "capacity");

ALTER TABLE "YouthProfile" ADD CONSTRAINT "YouthProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "EventRegistration" ADD CONSTRAINT "EventRegistration_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EventRegistration" ADD CONSTRAINT "EventRegistration_youthId_fkey" FOREIGN KEY ("youthId") REFERENCES "YouthProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssistanceApplication" ADD CONSTRAINT "AssistanceApplication_programId_fkey" FOREIGN KEY ("programId") REFERENCES "AssistanceProgram"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AssistanceApplication" ADD CONSTRAINT "AssistanceApplication_youthId_fkey" FOREIGN KEY ("youthId") REFERENCES "YouthProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
