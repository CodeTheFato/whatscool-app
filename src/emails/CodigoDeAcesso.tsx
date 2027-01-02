import { NOME_DO_PRODUTO } from "@/lib/marca"
import { Text } from "@react-email/components"
import { Layout, estilos } from "./Layout"

export function CodigoDeAcesso({ codigo }: { codigo: string }) {
  return (
    <Layout previa={`Seu código de acesso: ${codigo}`} rodape="Se você não pediu este código, ignore este e-mail. Ninguém entra na sua conta sem ele.">
      <Text style={estilos.texto}>Seu código para entrar no {NOME_DO_PRODUTO}:</Text>
      <Text style={estilos.codigo}>{codigo}</Text>
      <Text style={estilos.pequeno}>O código vale por 10 minutos. Não compartilhe com ninguém.</Text>
    </Layout>
  )
}

export default CodigoDeAcesso
