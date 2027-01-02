import { NOME_DO_PRODUTO } from "@/lib/marca"
import { Button, Text } from "@react-email/components"
import { Layout, estilos } from "./Layout"

const PAPEIS: Record<string, string> = {
  SECRETARY: "secretaria",
  TEACHER: "professor(a)",
  ADMIN: "administrador(a) da plataforma",
  PARENT: "responsável",
}

export function ConviteEquipe({ nome, escola, papel, link }: { nome: string; escola: string; papel: string; link: string }) {
  return (
    <Layout previa={`${escola} convidou você para o ${NOME_DO_PRODUTO}`}>
      <Text style={estilos.titulo}>Olá, {nome.split(" ")[0]}!</Text>
      <Text style={estilos.texto}>
        A <strong>{escola}</strong> convidou você para o {NOME_DO_PRODUTO} como <strong>{PAPEIS[papel] ?? "membro da equipe"}</strong>.
        É por lá que a escola envia avisos, lições e eventos e conversa com as famílias.
      </Text>
      <Button href={link} style={estilos.botao}>Criar minha senha</Button>
      <Text style={estilos.pequeno}>O link vale por 7 dias e só funciona uma vez. Se não esperava este convite, ignore este e-mail.</Text>
    </Layout>
  )
}

export default ConviteEquipe
