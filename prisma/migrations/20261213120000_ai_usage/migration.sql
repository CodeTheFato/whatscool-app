-- Uso de IA: cada pedido à IA vira uma linha (custo e cota mensal da escola). Só números: o
-- texto das perguntas não é guardado. A escola ganha o liga/desliga da IA e a cota mensal em usos.


-- CreateEnum
CREATE TYPE "AiFeature" AS ENUM ('ASSISTANT', 'LESSON');

-- AlterTable
ALTER TABLE "schools" ADD COLUMN     "ai_enabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "ai_monthly_limit" INTEGER NOT NULL DEFAULT 2000;

-- CreateTable
CREATE TABLE "ai_usages" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "user_id" TEXT,
    "feature" "AiFeature" NOT NULL,
    "model" TEXT NOT NULL,
    "calls" INTEGER NOT NULL DEFAULT 1,
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "cache_read_tokens" INTEGER NOT NULL DEFAULT 0,
    "cache_write_tokens" INTEGER NOT NULL DEFAULT 0,
    "cost_usd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "units" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_usages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ai_usages_school_id_created_at_idx" ON "ai_usages"("school_id", "created_at");

-- CreateIndex
CREATE INDEX "ai_usages_user_id_created_at_idx" ON "ai_usages"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "ai_usages" ADD CONSTRAINT "ai_usages_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_usages" ADD CONSTRAINT "ai_usages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Mesma proteção da migration 20261212200000_enable_rls: a Data API do Supabase não vê a tabela.
ALTER TABLE "ai_usages" ENABLE ROW LEVEL SECURITY;
