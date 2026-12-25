-- CreateTable
CREATE TABLE "Shift" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShiftAssignment" (
    "id" UUID NOT NULL,
    "restaurantId" UUID NOT NULL,
    "shiftId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "tableFrom" INTEGER NOT NULL,
    "tableTo" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ShiftAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Shift_restaurantId_sortOrder_idx" ON "Shift"("restaurantId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "Shift_id_restaurantId_key" ON "Shift"("id", "restaurantId");

-- CreateIndex
CREATE INDEX "ShiftAssignment_shiftId_idx" ON "ShiftAssignment"("shiftId");

-- CreateIndex
CREATE INDEX "ShiftAssignment_membershipId_idx" ON "ShiftAssignment"("membershipId");

-- CreateIndex
CREATE UNIQUE INDEX "RestaurantMembership_id_restaurantId_key" ON "RestaurantMembership"("id", "restaurantId");

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_restaurantId_fkey" FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_shiftId_restaurantId_fkey" FOREIGN KEY ("shiftId", "restaurantId") REFERENCES "Shift"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_membershipId_restaurantId_fkey" FOREIGN KEY ("membershipId", "restaurantId") REFERENCES "RestaurantMembership"("id", "restaurantId") ON DELETE CASCADE ON UPDATE CASCADE;

-- Data-integrity checks (not modelled by Prisma).
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_times_24h"
  CHECK ("startTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "endTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "startTime" <> "endTime");
ALTER TABLE "ShiftAssignment" ADD CONSTRAINT "ShiftAssignment_range_valid"
  CHECK ("tableFrom" >= 1 AND "tableTo" >= "tableFrom");
