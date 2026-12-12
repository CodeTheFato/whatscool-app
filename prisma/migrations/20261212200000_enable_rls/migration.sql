-- Liga o Row Level Security em todas as tabelas do schema public, sem nenhuma política.
--
-- No Supabase, o schema public pode ser lido pela Data API (REST) com a chave pública do
-- projeto. Sem RLS, quem tivesse essa chave leria usuários, alunos e mensagens. Com RLS ligado
-- e sem políticas, a Data API não vê nenhuma linha.
--
-- O app não é afetado: o Prisma conecta como o dono das tabelas (postgres), que não passa
-- pelo RLS. Tabelas criadas em migrations futuras precisam do mesmo ALTER TABLE.
DO $$
DECLARE
  tabela record;
BEGIN
  FOR tabela IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tabela.tablename);
  END LOOP;
END
$$;
