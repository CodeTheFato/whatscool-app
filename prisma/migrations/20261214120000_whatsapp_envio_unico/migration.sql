-- Envio único pelo WhatsApp: a lambda reserva o envio de cada destinatário (claimed_at) antes de
-- chamar a Meta, e uma mensagem repetida pela fila encontra a reserva e não envia de novo.
-- As atividades ganham os campos de envio que os comunicados já tinham (id da mensagem na Meta e erro).
-- Só colunas novas e nulas: nada muda nas linhas que já existem.

-- AlterTable
ALTER TABLE "activity_recipients" ADD COLUMN     "claimed_at" TIMESTAMP(3),
ADD COLUMN     "error_code" TEXT,
ADD COLUMN     "error_message" TEXT,
ADD COLUMN     "provider_message_id" TEXT,
ADD COLUMN     "sent_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "announcement_recipients" ADD COLUMN     "claimed_at" TIMESTAMP(3);
