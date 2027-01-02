"use client"
import { NOME_DO_PRODUTO } from "@/lib/marca"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { signIn } from "next-auth/react"
import { ArrowLeft, Loader2, MessageCircle, Smartphone } from "lucide-react"
import { toast } from "sonner"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { maskPhone } from "@/lib/utils/masks"

// Entrada do responsável sem senha (docs/domain/acesso.md): celular ou e-mail → código → conta →
// data de nascimento de um filho (aparelho novo) → termos (primeiro acesso).
// Com `convite`, o contato vem do cadastro e o primeiro passo é só "enviar o código".

interface Conta {
  userId: string
  nome: string
  escola: string
  filhos: string[]
  primeiroAcesso: boolean
  precisaNascimento: boolean
}

type Etapa = "contato" | "codigo" | "conta" | "confirmar"

interface Props {
  convite?: string
  contatoDoConvite?: string | null
  destinoAposEntrar?: string
}

const ESPERA_PARA_REENVIAR_S = 60

function nomesDosFilhos(filhos: string[]) {
  if (filhos.length <= 1) return filhos[0] ?? ""
  return `${filhos.slice(0, -1).join(", ")} e ${filhos.at(-1)}`
}

export function EntradaPorCodigo({ convite, contatoDoConvite, destinoAposEntrar = "/parents" }: Props) {
  const router = useRouter()
  const [etapa, setEtapa] = useState<Etapa>("contato")
  const [entrada, setEntrada] = useState("")
  const [pedidoId, setPedidoId] = useState("")
  const [contato, setContato] = useState("")
  const [canal, setCanal] = useState<"WHATSAPP" | "EMAIL">("WHATSAPP")
  const [codigo, setCodigo] = useState("")
  const [ticket, setTicket] = useState("")
  const [contas, setContas] = useState<Conta[]>([])
  const [conta, setConta] = useState<Conta | null>(null)
  const [nascimento, setNascimento] = useState("")
  const [aceitou, setAceitou] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [espera, setEspera] = useState(0)

  useEffect(() => {
    if (espera <= 0) return
    const relogio = setTimeout(() => setEspera((s) => s - 1), 1000)
    return () => clearTimeout(relogio)
  }, [espera])

  const atualizarEntrada = (valor: string) => {
    // Só dígitos: formata como celular; com letras ou @, é e-mail
    setEntrada(/^[\d\s()+-]*$/.test(valor) ? maskPhone(valor) : valor)
  }

  async function pedirCodigo() {
    setErro(null)
    setCarregando(true)
    try {
      const resposta = await fetch("/api/acesso/codigo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(convite ? { convite } : { entrada }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) throw new Error(dados.error || "Não foi possível enviar o código")
      setPedidoId(dados.pedidoId)
      setContato(dados.contato)
      setCanal(dados.canal)
      setCodigo("")
      setEtapa("codigo")
      setEspera(ESPERA_PARA_REENVIAR_S)
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar o código")
    } finally {
      setCarregando(false)
    }
  }

  async function entrar(escolhida: Conta, ticketAtual = ticket, dados: { nascimento?: string; aceitou?: boolean } = {}) {
    setErro(null)
    setCarregando(true)
    const resultado = await signIn("codigo", {
      ticket: ticketAtual,
      userId: escolhida.userId,
      nascimento: dados.nascimento ?? "",
      aceitouTermos: dados.aceitou ? "true" : "false",
      redirect: false,
    })
    if (resultado?.error) {
      setCarregando(false)
      const mensagem = resultado.error === "CredentialsSignin" ? "Não foi possível entrar. Peça um código novo." : resultado.error
      setErro(mensagem)
      if (/código novo/i.test(mensagem)) setEtapa("contato")
      return
    }
    toast.success(escolhida.primeiroAcesso ? `Tudo pronto! Bem-vindo(a) ao ${NOME_DO_PRODUTO}.` : "Você entrou.")
    router.push(destinoAposEntrar)
    router.refresh()
  }

  function seguirComConta(escolhida: Conta, ticketAtual: string) {
    setConta(escolhida)
    setNascimento("")
    setAceitou(false)
    if (!escolhida.precisaNascimento && !escolhida.primeiroAcesso) {
      void entrar(escolhida, ticketAtual)
      return
    }
    setEtapa("confirmar")
  }

  async function conferirCodigo() {
    setErro(null)
    setCarregando(true)
    try {
      const resposta = await fetch("/api/acesso/codigo/verificar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pedidoId, codigo }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) throw new Error(dados.error || "Código incorreto")
      setTicket(dados.ticket)
      setContas(dados.contas)
      setCarregando(false)
      if (dados.contas.length === 1) seguirComConta(dados.contas[0], dados.ticket)
      else setEtapa("conta")
    } catch (e) {
      setCarregando(false)
      setErro(e instanceof Error ? e.message : "Código incorreto")
    }
  }

  const Erro = () => (erro ? <p role="alert" className="text-sm text-destructive">{erro}</p> : null)

  if (etapa === "contato") {
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void pedirCodigo()
        }}
      >
        {convite ? (
          <p className="text-sm text-muted-foreground">
            Para entrar, vamos enviar um código de 6 dígitos {contatoDoConvite ? <>para <strong>{contatoDoConvite}</strong></> : "para o seu contato cadastrado"}.
          </p>
        ) : (
          <div className="space-y-2">
            <Label htmlFor="entrada-celular">Celular com DDD</Label>
            <div className="relative">
              <Smartphone className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
              <Input
                id="entrada-celular"
                inputMode="tel"
                autoComplete="tel"
                placeholder="(11) 98765-4321"
                className="pl-10 h-11"
                value={entrada}
                onChange={(e) => atualizarEntrada(e.target.value)}
                required
              />
            </div>
            <p className="text-xs text-muted-foreground">O código chega pelo WhatsApp. Sem WhatsApp? Digite o seu e-mail.</p>
          </div>
        )}
        <Erro />
        <Button type="submit" className="w-full h-11" disabled={carregando || (!convite && !entrada.trim())}>
          {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Receber código"}
        </Button>
      </form>
    )
  }

  if (etapa === "codigo") {
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void conferirCodigo()
        }}
      >
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-success-600" />
          <span>
            Enviamos um código {canal === "WHATSAPP" ? "pelo WhatsApp" : "por e-mail"} para <strong>{contato}</strong>. Ele vale por 10 minutos.
          </span>
        </p>
        <div className="space-y-2">
          <Label htmlFor="codigo-acesso">Código</Label>
          <Input
            id="codigo-acesso"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="000000"
            className="h-12 text-center text-2xl tracking-[0.5em]"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))}
            autoFocus
            required
          />
        </div>
        <Erro />
        <Button type="submit" className="w-full h-11" disabled={carregando || codigo.length !== 6}>
          {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Entrar"}
        </Button>
        <div className="flex items-center justify-between text-sm">
          <button
            type="button"
            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setErro(null)
              setEtapa("contato")
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {convite ? "Voltar" : "Trocar o número"}
          </button>
          <button
            type="button"
            className="text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
            disabled={espera > 0 || carregando}
            onClick={() => void pedirCodigo()}
          >
            {espera > 0 ? `Reenviar em ${espera}s` : "Reenviar código"}
          </button>
        </div>
      </form>
    )
  }

  if (etapa === "conta") {
    return (
      <div className="space-y-3">
        <p className="text-sm font-medium">Quem é você?</p>
        {contas.map((c) => (
          <button
            key={c.userId}
            type="button"
            disabled={carregando}
            onClick={() => seguirComConta(c, ticket)}
            className="w-full rounded-lg border px-4 py-3 text-left transition hover:border-primary hover:bg-primary/5 disabled:opacity-60"
          >
            <span className="block font-medium">{c.nome}</span>
            <span className="block text-sm text-muted-foreground">
              {c.escola}
              {c.filhos.length > 0 && ` · responsável por ${nomesDosFilhos(c.filhos)}`}
            </span>
          </button>
        ))}
        <Erro />
      </div>
    )
  }

  // confirmar: data de nascimento (aparelho novo) e termos (primeiro acesso)
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (conta) void entrar(conta, ticket, { nascimento, aceitou })
      }}
    >
      {conta?.primeiroAcesso && conta.filhos.length > 0 && (
        <div className="rounded-lg bg-primary/5 px-4 py-3 text-sm">
          Você é responsável por <strong>{nomesDosFilhos(conta.filhos)}</strong> na <strong>{conta.escola}</strong>.
        </div>
      )}
      {conta?.precisaNascimento && (
        <div className="space-y-2">
          <Label htmlFor="nascimento-filho">Data de nascimento de um dos seus filhos</Label>
          <Input
            id="nascimento-filho"
            type="date"
            className="h-11"
            value={nascimento}
            onChange={(e) => setNascimento(e.target.value)}
            required
          />
          <p className="text-xs text-muted-foreground">Pedimos só neste aparelho, para proteger os dados das crianças.</p>
        </div>
      )}
      {conta?.primeiroAcesso && (
        <div className="flex items-start gap-3">
          <Checkbox id="aceite-termos" checked={aceitou} onCheckedChange={(v) => setAceitou(v === true)} className="mt-0.5" />
          <Label htmlFor="aceite-termos" className="text-sm font-normal leading-snug">
            Li e aceito os{" "}
            <Link href="/termos" target="_blank" className="text-primary underline">
              termos de uso
            </Link>{" "}
            e a{" "}
            <Link href="/privacidade" target="_blank" className="text-primary underline">
              política de privacidade
            </Link>
            , e aceito receber os avisos da escola {canal === "WHATSAPP" ? "pelo WhatsApp" : "por e-mail"}.
          </Label>
        </div>
      )}
      <Erro />
      <Button
        type="submit"
        className="w-full h-11"
        disabled={carregando || (conta?.precisaNascimento && !nascimento) || (conta?.primeiroAcesso && !aceitou)}
      >
        {carregando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Continuar"}
      </Button>
      {contas.length > 1 && (
        <button type="button" className="text-sm text-muted-foreground hover:text-foreground" onClick={() => setEtapa("conta")}>
          Escolher outra conta
        </button>
      )}
    </form>
  )
}
