"use client"

import { useEffect, useRef, useState } from "react"
import { AlertTriangle, Loader2, RotateCcw, Send, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"

interface Mensagem {
  papel: "usuario" | "assistente"
  texto: string
}

/** A cota de IA da escola, como a API devolve (src/lib/services/ai-usage.service.ts) */
interface Cota {
  bloqueio: string | null
  aviso: string | null
}

// A conversa sobrevive a trocas de página e a recarregar, mas não a fechar a aba. A chave leva o id do
// usuário: num computador compartilhado, quem entra depois na mesma aba não vê a conversa de outra pessoa.
const PREFIXO_DA_CONVERSA = "whatscool:assistente:"

/** Apaga as conversas guardadas nesta aba. O Header chama ao sair da conta. */
export function apagarConversasDoAssistente() {
  try {
    Object.keys(sessionStorage)
      .filter((chave) => chave.startsWith(PREFIXO_DA_CONVERSA))
      .forEach((chave) => sessionStorage.removeItem(chave))
  } catch {}
}
const LIMITE_PADRAO = 1000

const SUGESTOES: Record<string, string[]> = {
  TEACHER: [
    "Quem ainda não confirmou o último comunicado?",
    "Quais lições de casa vencem esta semana?",
    "Quantos alunos tem cada turma minha?",
  ],
  SECRETARY: [
    "Quais comunicados desta semana têm famílias que ainda não leram?",
    "Que eventos estão marcados para este mês?",
    "Quais turmas têm mais alunos?",
  ],
}

function lerConversa(chave: string): Mensagem[] {
  try {
    const salva = sessionStorage.getItem(chave)
    return salva ? (JSON.parse(salva) as Mensagem[]) : []
  } catch {
    return []
  }
}

export default function AssistenteDaEscola({ role, userId }: { role: string; userId: string }) {
  const chaveDaConversa = `${PREFIXO_DA_CONVERSA}${userId}`
  const [aberto, setAberto] = useState(false)
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [pergunta, setPergunta] = useState("")
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [disponivel, setDisponivel] = useState<boolean | null>(null)
  const [limite, setLimite] = useState(LIMITE_PADRAO)
  const [cota, setCota] = useState<Cota | null>(null)
  // Só grava depois de ler: senão a conversa vazia do primeiro render apaga a salva
  const [conversaCarregada, setConversaCarregada] = useState(false)
  const fimDaConversa = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMensagens(lerConversa(chaveDaConversa))
    setConversaCarregada(true)
  }, [chaveDaConversa])

  useEffect(() => {
    if (!conversaCarregada) return
    try {
      sessionStorage.setItem(chaveDaConversa, JSON.stringify(mensagens))
    } catch {}
  }, [mensagens, conversaCarregada, chaveDaConversa])

  // Ao abrir pela primeira vez, pergunta ao servidor se a IA está configurada e como está a cota
  useEffect(() => {
    if (!aberto || disponivel !== null) return
    fetch("/api/assistant")
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((dados) => {
        setDisponivel(Boolean(dados?.disponivel))
        if (dados?.limiteDeCaracteres) setLimite(dados.limiteDeCaracteres)
        if (dados?.cota) setCota(dados.cota)
      })
      .catch(() => setDisponivel(true))
  }, [aberto, disponivel])

  // Depois de um erro, a cota pode ter acabado (ou a IA ter sido desligada) no meio da conversa
  function atualizarCota() {
    fetch("/api/assistant")
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((dados) => dados?.cota && setCota(dados.cota))
      .catch(() => {})
  }

  useEffect(() => {
    fimDaConversa.current?.scrollIntoView({ behavior: "smooth", block: "end" })
  }, [mensagens, carregando, aberto])

  async function enviar(texto: string) {
    const limpo = texto.trim()
    if (!limpo || carregando) return
    const conversa: Mensagem[] = [...mensagens, { papel: "usuario", texto: limpo }]
    setMensagens(conversa)
    setPergunta("")
    setErro(null)
    setCarregando(true)
    try {
      const resposta = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensagens: conversa }),
      })
      const dados = await resposta.json().catch(() => null)
      if (!resposta.ok) {
        setErro(dados?.error ?? "O assistente não respondeu agora. Tente de novo.")
        // Devolve a pergunta para a caixa de texto, para não precisar digitar de novo
        setMensagens(mensagens)
        setPergunta(limpo)
        atualizarCota()
        return
      }
      setMensagens([...conversa, { papel: "assistente", texto: dados.resposta }])
      if (dados.cota) setCota(dados.cota)
    } catch {
      setErro("Sem conexão com o servidor. Confira a internet e tente de novo.")
      setMensagens(mensagens)
      setPergunta(limpo)
    } finally {
      setCarregando(false)
    }
  }

  function novaConversa() {
    setMensagens([])
    setErro(null)
    setPergunta("")
  }

  const sugestoes = SUGESTOES[role] ?? SUGESTOES.SECRETARY
  const passouDoLimite = pergunta.trim().length > limite
  // IA desligada para a escola, cota do mês esgotada ou limite do dia da pessoa
  const bloqueado = disponivel !== false && Boolean(cota?.bloqueio)
  const semEnvio = disponivel === false || bloqueado

  return (
    <Sheet open={aberto} onOpenChange={setAberto}>
      <SheetTrigger asChild>
        <Button variant="ghost" className="gap-2 px-2 md:px-3" aria-label="Abrir o assistente" title="Assistente">
          <Sparkles className="h-5 w-5 text-primary" />
          <span className="hidden md:inline text-sm">Assistente</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full sm:max-w-md gap-0 p-0">
        <SheetHeader className="border-b p-4 pr-12">
          <SheetTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Assistente
          </SheetTitle>
          <SheetDescription>
            Pergunte sobre turmas, alunos, comunicados e atividades. Por enquanto ele só consulta: não cria nem envia
            nada.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
          {disponivel === false && (
            <div className="flex gap-2 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              O assistente não está configurado neste ambiente. Avise o suporte para ativá-lo.
            </div>
          )}

          {bloqueado && (
            <div role="status" className="flex gap-2 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-900">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              {cota?.bloqueio}
            </div>
          )}

          {mensagens.length === 0 && !semEnvio && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Experimente perguntar:</p>
              {sugestoes.map((sugestao) => (
                <button
                  key={sugestao}
                  type="button"
                  onClick={() => enviar(sugestao)}
                  disabled={carregando}
                  className="block w-full rounded-md border bg-muted/40 px-3 py-2 text-left text-sm hover:bg-muted transition-colors"
                >
                  {sugestao}
                </button>
              ))}
            </div>
          )}

          {mensagens.map((mensagem, indice) => (
            <div key={indice} className={mensagem.papel === "usuario" ? "flex justify-end" : "flex justify-start"}>
              <div
                className={
                  mensagem.papel === "usuario"
                    ? "max-w-[85%] rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground whitespace-pre-wrap"
                    : "max-w-[90%] rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-wrap"
                }
              >
                {mensagem.texto}
              </div>
            </div>
          ))}

          {carregando && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Consultando os dados da escola…
            </div>
          )}

          {erro && (
            <div role="alert" className="flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-800">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              {erro}
            </div>
          )}
          <div ref={fimDaConversa} />
        </div>

        <form
          className="border-t p-3 space-y-2"
          onSubmit={(evento) => {
            evento.preventDefault()
            enviar(pergunta)
          }}
        >
          {!semEnvio && cota?.aviso && <p className="text-xs text-warning-700">{cota.aviso}</p>}
          <Textarea
            value={pergunta}
            onChange={(evento) => setPergunta(evento.target.value)}
            onKeyDown={(evento) => {
              // Enter envia; Shift+Enter quebra a linha
              if (evento.key === "Enter" && !evento.shiftKey) {
                evento.preventDefault()
                if (!passouDoLimite && !semEnvio) enviar(pergunta)
              }
            }}
            placeholder="Escreva sua pergunta…"
            rows={2}
            disabled={carregando || semEnvio}
            aria-label="Pergunta para o assistente"
            className="resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={novaConversa}
              disabled={carregando || mensagens.length === 0}
              className="gap-1 text-muted-foreground"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Nova conversa
            </Button>
            <div className="flex items-center gap-2">
              {passouDoLimite && (
                <span className="text-xs text-danger-600">
                  {pergunta.trim().length}/{limite}
                </span>
              )}
              <Button
                type="submit"
                size="sm"
                disabled={carregando || !pergunta.trim() || passouDoLimite || semEnvio}
                className="gap-1"
              >
                <Send className="h-3.5 w-3.5" />
                Enviar
              </Button>
            </div>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
