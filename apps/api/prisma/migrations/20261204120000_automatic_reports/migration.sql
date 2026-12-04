-- Automatic AI reports (US-32): a weekly or monthly schedule on each project, a trigger on
-- each report, and a REPORT_READY notification for the owner.

-- CreateEnum
CREATE TYPE "ReportFrequency" AS ENUM ('DISABLED', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "ReportTrigger" AS ENUM ('MANUAL', 'AUTOMATIC');

-- AlterEnum
ALTER TYPE "NotificationType" ADD VALUE 'REPORT_READY';

-- AlterTable
ALTER TABLE "ai_reports" ADD COLUMN     "trigger" "ReportTrigger" NOT NULL DEFAULT 'MANUAL';

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "report_id" UUID;

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "next_report_at" TIMESTAMP(3),
ADD COLUMN     "report_frequency" "ReportFrequency" NOT NULL DEFAULT 'DISABLED';

-- CreateIndex
CREATE INDEX "projects_next_report_at_idx" ON "projects"("next_report_at");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "ai_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
