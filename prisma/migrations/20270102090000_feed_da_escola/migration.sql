-- Feed da escola (docs/domain/feed.md): reações e confirmação de presença nos posts.
-- Um post é um comunicado ou uma atividade. Comunicados e atividades ganham as opções escolhidas
-- ao publicar: aceitar reações, pedir confirmação de presença e o prazo da confirmação.



-- CreateEnum
CREATE TYPE "PostReactionType" AS ENUM ('CORACAO', 'PALMAS', 'RISO', 'UAU', 'OBRIGADO');

-- CreateEnum
CREATE TYPE "RsvpResponse" AS ENUM ('ATTENDING', 'NOT_ATTENDING');

-- AlterTable
ALTER TABLE "activities" ADD COLUMN     "allow_reactions" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "requests_rsvp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rsvp_deadline" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "announcements" ADD COLUMN     "allow_reactions" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "requests_rsvp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rsvp_deadline" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "post_reactions" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "announcement_id" TEXT,
    "activity_id" TEXT,
    "reaction" "PostReactionType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "post_reactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_rsvps" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "responded_by_id" TEXT NOT NULL,
    "announcement_id" TEXT,
    "activity_id" TEXT,
    "response" "RsvpResponse" NOT NULL,
    "guests" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_rsvps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "post_reactions_user_id_idx" ON "post_reactions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "post_reactions_announcement_id_user_id_key" ON "post_reactions"("announcement_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "post_reactions_activity_id_user_id_key" ON "post_reactions"("activity_id", "user_id");

-- CreateIndex
CREATE INDEX "event_rsvps_student_id_idx" ON "event_rsvps"("student_id");

-- CreateIndex
CREATE INDEX "event_rsvps_responded_by_id_idx" ON "event_rsvps"("responded_by_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_rsvps_announcement_id_student_id_key" ON "event_rsvps"("announcement_id", "student_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_rsvps_activity_id_student_id_key" ON "event_rsvps"("activity_id", "student_id");

-- CreateIndex
CREATE INDEX "activities_school_id_published_at_idx" ON "activities"("school_id", "published_at");

-- AddForeignKey
ALTER TABLE "post_reactions" ADD CONSTRAINT "post_reactions_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_reactions" ADD CONSTRAINT "post_reactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_reactions" ADD CONSTRAINT "post_reactions_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_reactions" ADD CONSTRAINT "post_reactions_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_rsvps" ADD CONSTRAINT "event_rsvps_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_rsvps" ADD CONSTRAINT "event_rsvps_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_rsvps" ADD CONSTRAINT "event_rsvps_responded_by_id_fkey" FOREIGN KEY ("responded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_rsvps" ADD CONSTRAINT "event_rsvps_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_rsvps" ADD CONSTRAINT "event_rsvps_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Cada reação e cada resposta de presença é de um post só: um comunicado ou uma atividade.
ALTER TABLE "post_reactions" ADD CONSTRAINT "post_reactions_um_post_check"
  CHECK (num_nonnulls("announcement_id", "activity_id") = 1);
ALTER TABLE "event_rsvps" ADD CONSTRAINT "event_rsvps_um_post_check"
  CHECK (num_nonnulls("announcement_id", "activity_id") = 1);

-- Quem vai leva de 1 a 10 pessoas, contando o aluno; quem não vai fica com 0.
ALTER TABLE "event_rsvps" ADD CONSTRAINT "event_rsvps_pessoas_check"
  CHECK (
    ("response" = 'ATTENDING' AND "guests" BETWEEN 1 AND 10)
    OR ("response" = 'NOT_ATTENDING' AND "guests" = 0)
  );

-- Mesma proteção da migration 20261212200000_enable_rls: a Data API do Supabase não vê as tabelas.
ALTER TABLE "post_reactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "event_rsvps" ENABLE ROW LEVEL SECURITY;
