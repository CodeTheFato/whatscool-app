import { NOME_DO_PRODUTO } from "@/lib/marca"
import { Text } from "@react-email/components"
import { Layout, estilos } from "./Layout"

// Vai para o e-mail antigo quando a escola troca o e-mail de alguém da equipe.
export function AvisoTrocaDeEmail({ nome, escola }: { nome: string; escola: string }) {
  return (
    <Layout previa={`O e-mail da sua conta no ${NOME_DO_PRODUTO} foi trocado`} rodape={`Este é um aviso de segurança do ${NOME_DO_PRODUTO}.`}>
      <Text style={estilos.titulo}>Olá, {nome.split(" ")[0]}!</Text>
      <Text style={estilos.texto}>
        A <strong>{escola}</strong> trocou o e-mail da sua conta no {NOME_DO_PRODUTO}. A partir de agora, este endereço não entra mais na conta.
      </Text>
      <Text style={estilos.texto}>Se você não pediu essa troca, fale com a secretaria da escola.</Text>
    </Layout>
  )
}

export default AvisoTrocaDeEmail
