-- Datas das atividades (entrega da lição, dia do evento) ao meio-dia UTC.
--
-- O campo de data das telas manda só a data ("2027-01-10"), e ela era gravada como meia-noite UTC:
-- 21:00 do dia anterior em Brasília. Os cartões, o painel e o feed (horário de Brasília) mostravam o
-- dia anterior, e a grade do calendário (data UTC) o dia certo. Agora só a data vira 12:00 UTC (09:00
-- em Brasília, src/lib/utils/datas.ts): os dois mostram o mesmo dia.
--
-- Aqui as datas já gravadas exatamente à meia-noite UTC passam para o meio-dia UTC do mesmo dia. As
-- telas só criam datas sem hora, então meia-noite UTC em ponto é uma data sem hora; um horário real
-- de 21:00 em ponto em Brasília, criado pela API, também mudaria.
UPDATE "activities"
SET "due_date" = "due_date" + INTERVAL '12 hours'
WHERE "due_date" IS NOT NULL
  AND "due_date" = date_trunc('day', "due_date");
