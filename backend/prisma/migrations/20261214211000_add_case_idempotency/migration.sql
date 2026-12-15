-- AlterTable
ALTER TABLE "Case" ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "idempotencyRequestHash" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Case_studentId_idempotencyKey_key" ON "Case"("studentId", "idempotencyKey");
