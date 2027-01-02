import { NOME_DO_PRODUTO } from "@/lib/marca"
import { Button, Text } from "@react-email/components"
import { Layout, estilos } from "./Layout"

// Para o responsável sem WhatsApp. O link não dá acesso sozinho: pede um código enviado para este e-mail.
export function ConviteResponsavel({ nome, escola, link }: { nome: string; escola: string; link: string }) {
  return (
    <Layout previa={`${escola} agora usa o ${NOME_DO_PRODUTO} para os avisos da família`}>
      <Text style={estilos.titulo}>Olá, {nome.split(" ")[0]}!</Text>
      <Text style={estilos.texto}>
        A <strong>{escola}</strong> agora usa o {NOME_DO_PRODUTO} para enviar os avisos, lições e eventos da escola.
      </Text>
      <Button href={link} style={estilos.botao}>Entrar no {NOME_DO_PRODUTO}</Button>
      <Text style={estilos.pequeno}>Para entrar, você vai receber um código neste e-mail. Não é preciso criar senha.</Text>
    </Layout>
  )
}

export default ConviteResponsavel
