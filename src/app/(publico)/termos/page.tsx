import { NOME_DO_PRODUTO } from "@/lib/marca"
import Link from "next/link"
import { VERSAO_DOS_TERMOS } from "@/lib/acesso/termos"

export const metadata = { title: `Termos de uso · ${NOME_DO_PRODUTO}` }

const data = new Date(`${VERSAO_DOS_TERMOS}T12:00:00`).toLocaleDateString("pt-BR")

export default function TermosPage() {
  return (
    <>
      <h1>Termos de uso</h1>
      <p className="text-sm text-muted-foreground">Versão de {data}</p>

      <h2>O que é o {NOME_DO_PRODUTO}</h2>
      <p>
        O {NOME_DO_PRODUTO} é a plataforma que a escola usa para falar com as famílias e com a equipe: avisos, lições, eventos e o
        calendário da escola. Os avisos também chegam pelo WhatsApp.
      </p>

      <h2>Quem pode usar</h2>
      <ul>
        <li>Só entra quem a escola convidou. Não existe cadastro aberto.</li>
        <li>Responsáveis entram com o celular (código pelo WhatsApp) ou com o e-mail cadastrado na escola.</li>
        <li>A equipe da escola entra com e-mail e senha.</li>
      </ul>

      <h2>Sua conta</h2>
      <ul>
        <li>O código de acesso e a senha são pessoais. Não repasse o código para ninguém: a escola nunca pede o código.</li>
        <li>Se trocar de celular, atualize em &ldquo;Minha conta&rdquo; ou avise a secretaria da escola.</li>
        <li>Se suspeitar que alguém entrou na sua conta, avise a secretaria da escola.</li>
      </ul>

      <h2>Mensagens pelo WhatsApp</h2>
      <p>
        Ao aceitar estes termos, você concorda em receber pelo WhatsApp as mensagens da escola: convites, códigos de acesso,
        avisos, lições e eventos. São mensagens da escola, não propaganda. Para deixar de receber, fale com a secretaria.
      </p>

      <h2>Uso adequado</h2>
      <p>
        Use a plataforma só para a comunicação com a escola. Não é permitido tentar acessar dados de outras pessoas, usar a
        conta de outra pessoa nem atrapalhar o funcionamento do serviço.
      </p>

      <h2>Dados pessoais</h2>
      <p>
        Como tratamos os dados está na <Link href="/privacidade" className="text-primary underline">política de privacidade</Link>.
      </p>

      <h2>Mudanças nestes termos</h2>
      <p>Quando os termos mudarem, avisaremos na plataforma e pediremos um novo aceite se a mudança for importante.</p>
    </>
  )
}
