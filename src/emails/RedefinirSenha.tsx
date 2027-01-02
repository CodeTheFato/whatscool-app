import { NOME_DO_PRODUTO } from "@/lib/marca"
import { Button, Text } from "@react-email/components"
import { Layout, estilos } from "./Layout"

export function RedefinirSenha({ nome, link }: { nome: string; link: string }) {
  return (
    <Layout previa={`Crie uma senha nova no ${NOME_DO_PRODUTO}`} rodape="Se você não pediu uma senha nova, ignore este e-mail: a sua senha continua a mesma.">
      <Text style={estilos.titulo}>Olá, {nome.split(" ")[0]}!</Text>
      <Text style={estilos.texto}>Recebemos um pedido para criar uma senha nova na sua conta do {NOME_DO_PRODUTO}.</Text>
      <Button href={link} style={estilos.botao}>Criar senha nova</Button>
      <Text style={estilos.pequeno}>O link vale por 1 hora. Ao criar a senha nova, você sai da conta nos outros aparelhos.</Text>
    </Layout>
  )
}

export default RedefinirSenha
