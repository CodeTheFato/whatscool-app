-- Liga o Row Level Security nas tabelas criadas em 20261215090000_cadastro_primeiro_acesso.
--
-- Elas ficaram de fora da regra de 20261212200000_enable_rls: no Supabase, a Data API (REST)
-- lê o schema public com a chave pública do projeto, e sem RLS quem tivesse essa chave leria
-- tokens de convite (em hash), códigos de acesso (em HMAC), aparelhos conhecidos, aceites,
-- trocas de celular e tentativas de login. Com RLS ligado e sem políticas, a Data API não vê
-- nenhuma linha. O app não muda: o Prisma conecta como dono das tabelas, que não passa pelo RLS.
ALTER TABLE "auth_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "login_codes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "consents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "known_devices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "phone_changes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "login_attempts" ENABLE ROW LEVEL SECURITY;
