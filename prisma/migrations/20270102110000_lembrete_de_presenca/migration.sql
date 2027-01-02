-- Lembrete de presença pelo WhatsApp: um por post a cada 24 horas (docs/domain/feed.md).
-- A coluna guarda o último lembrete que pôs pelo menos uma mensagem na fila.

-- AlterTable
ALTER TABLE "activities" ADD COLUMN     "rsvp_reminder_sent_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "announcements" ADD COLUMN     "rsvp_reminder_sent_at" TIMESTAMP(3);
