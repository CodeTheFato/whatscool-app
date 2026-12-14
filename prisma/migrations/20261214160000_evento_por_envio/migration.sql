-- Evento da escola para várias turmas: continua um registro por turma, agora com o mesmo group_id.
-- As telas (calendários, listas e painéis) juntam os registros do mesmo envio num item só, e cada
-- responsável recebe um WhatsApp por evento, mesmo com filhos em mais de uma turma.

-- AlterTable
ALTER TABLE "activities" ADD COLUMN     "group_id" TEXT;

-- CreateIndex
CREATE INDEX "activities_school_id_group_id_idx" ON "activities"("school_id", "group_id");

-- Eventos criados antes: os registros do mesmo envio (evento da secretaria com o mesmo título, texto
-- e data, criados no mesmo minuto) ganham como grupo o id do primeiro. Evento de uma turma só fica sem grupo.
UPDATE "activities" AS a
SET "group_id" = g.primeiro
FROM (
  SELECT
    "id",
    first_value("id") OVER (
      PARTITION BY "school_id", "title", "description", "due_date", date_trunc('minute', "created_at")
      ORDER BY "created_at", "id"
    ) AS primeiro,
    count(*) OVER (
      PARTITION BY "school_id", "title", "description", "due_date", date_trunc('minute', "created_at")
    ) AS registros
  FROM "activities"
  WHERE "type" = 'EVENT' AND "teacher_id" IS NULL
) AS g
WHERE a."id" = g."id" AND g.registros > 1;
