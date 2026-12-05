-- CreateEnum
CREATE TYPE "ColumnKind" AS ENUM ('TODO', 'IN_PROGRESS', 'READY_FOR_REVIEW', 'DONE', 'CUSTOM');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ActivityType" ADD VALUE 'COLUMN_ADDED';
ALTER TYPE "ActivityType" ADD VALUE 'COLUMN_UPDATED';
ALTER TYPE "ActivityType" ADD VALUE 'COLUMN_MOVED';
ALTER TYPE "ActivityType" ADD VALUE 'COLUMN_DELETED';

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "backlog_name" TEXT NOT NULL DEFAULT 'Backlog';

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "column_id" UUID;

-- CreateTable
CREATE TABLE "board_columns" (
    "id" UUID NOT NULL,
    "project_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "ColumnKind" NOT NULL,
    "icon" TEXT,
    "colour" TEXT,
    "position" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "board_columns_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "board_columns_project_id_position_idx" ON "board_columns"("project_id", "position");

-- CreateIndex
CREATE INDEX "tasks_column_id_idx" ON "tasks"("column_id");

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_column_id_fkey" FOREIGN KEY ("column_id") REFERENCES "board_columns"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "board_columns" ADD CONSTRAINT "board_columns_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- One row of each built-in kind per project, so two requests that create a project's
-- columns at the same moment cannot both add them. Added columns (CUSTOM) are not limited here.
CREATE UNIQUE INDEX "board_columns_project_id_kind_builtin_key" ON "board_columns"("project_id", "kind") WHERE "kind" <> 'CUSTOM';

-- Row Level Security (see the enable_rls migration): block Supabase's Data API.
ALTER TABLE "board_columns" ENABLE ROW LEVEL SECURITY;
