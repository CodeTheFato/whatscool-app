import { NOME_DO_PRODUTO } from "@/lib/marca"
import { VERSAO_DOS_TERMOS } from "@/lib/acesso/termos"

export const metadata = { title: `Política de privacidade · ${NOME_DO_PRODUTO}` }

const data = new Date(`${VERSAO_DOS_TERMOS}T12:00:00`).toLocaleDateString("pt-BR")

export default function PrivacidadePage() {
  return (
    <>
      <h1>Política de privacidade</h1>
      <p className="text-sm text-muted-foreground">Versão de {data}</p>

      <h2>Quem cuida dos seus dados</h2>
      <p>
        A escola é a controladora dos dados dos alunos, dos responsáveis e da equipe (Lei 13.709/2018, LGPD). O {NOME_DO_PRODUTO}
        trata esses dados em nome da escola, só para prestar o serviço que a escola contratou.
      </p>

      <h2>Quais dados usamos</h2>
      <ul>
        <li>Responsáveis: nome, celular, e-mail (se informado), CPF (se informado) e o vínculo com os alunos.</li>
        <li>Alunos: nome, data de nascimento, turma e as informações que a escola cadastrar.</li>
        <li>Equipe: nome, e-mail, celular e as turmas em que atua.</li>
        <li>Uso da plataforma: quando você entrou, quais avisos leu e confirmou, e o registro do aceite destes termos.</li>
      </ul>

      <h2>Para que usamos</h2>
      <ul>
        <li>Entregar os avisos, lições e eventos da escola, na plataforma e pelo WhatsApp.</li>
        <li>Confirmar quem está entrando: o código de acesso e, num aparelho novo, a data de nascimento de um filho.</li>
        <li>Mostrar à escola quem já recebeu e leu cada aviso.</li>
      </ul>

      <h2>Com quem compartilhamos</h2>
      <p>Só com os serviços necessários para a plataforma funcionar, e só o necessário para cada um:</p>
      <ul>
        <li>Meta (WhatsApp): o celular e o texto da mensagem, para entregar os avisos e os códigos.</li>
        <li>Envio de e-mail: o e-mail e o texto da mensagem, para convites e códigos.</li>
        <li>Hospedagem e banco de dados, onde a plataforma funciona.</li>
        <li>Assistente de IA da escola: o conteúdo necessário para preparar lições e responder perguntas sobre a escola.</li>
      </ul>
      <p>Não vendemos dados e não usamos dados para propaganda.</p>

      <h2>Dados das crianças</h2>
      <p>
        Dados de alunos são tratados no melhor interesse da criança e com o consentimento do responsável, como pede o artigo
        14 da LGPD. Só a escola e os responsáveis de cada aluno têm acesso a eles.
      </p>

      <h2>Por quanto tempo</h2>
      <p>
        Enquanto a escola usar o {NOME_DO_PRODUTO} e o aluno estiver matriculado. Quando a escola pedir a exclusão, ou o contrato
        terminar, os dados são apagados, exceto o que a lei obriga a guardar.
      </p>

      <h2>Seus direitos</h2>
      <p>
        Você pode pedir para ver, corrigir ou apagar os seus dados, e retirar o consentimento para receber mensagens pelo
        WhatsApp. Faça o pedido à secretaria da escola, que é a controladora; nós ajudamos a escola a atender.
      </p>

      <h2>Segurança</h2>
      <p>
        O acesso é protegido por código de uso único ou senha, as conexões são criptografadas e os códigos e links de acesso
        são guardados de forma que nem nós conseguimos lê-los.
      </p>
    </>
  )
}
