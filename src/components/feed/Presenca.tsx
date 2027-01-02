"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { Check, CalendarCheck, Loader2, Lock, Minus, Plus } from "lucide-react"
import type { PresencaDoPost, RespostaDePresenca } from "@/lib/feed/tipos"
import { ESCALA_AO_TOCAR, MOLA, TROCA } from "@/lib/movimento"
import { cn } from "@/lib/utils"
import { formatarDiaEHora, primeiroNome } from "./formatacao"

export const PESSOAS_MIN = 1
export const PESSOAS_MAX = 10
const ESPERA_PARA_SALVAR_PESSOAS_MS = 700

export interface PedidoDePresenca {
  studentId: string
  resposta: RespostaDePresenca
  pessoas: number
}

interface PresencaProps {
  presenca: PresencaDoPost
  /** Grava a resposta de um filho. Rejeita com a mensagem do servidor. */
  aoResponder?: (pedido: PedidoDePresenca) => Promise<void>
  /** Prévia da escola: mostra as opções sem gravar */
  desabilitado?: boolean
}

type EstadoDoEnvio = "parado" | "salvando" | "salvo"

// Confirmação de presença: uma linha por filho, com Vou / Não vou e, indo, quantas pessoas vão
// (contando o aluno). A resposta aparece embaixo do nome, numa linha de altura fixa que só troca o texto.
export function Presenca({ presenca, aoResponder, desabilitado = false }: PresencaProps) {
  const fechada = presenca.encerrada
  const unicoFilho = presenca.respostas.length === 1

  return (
    <section
      aria-label="Confirmação de presença"
      className="rounded-xl border bg-muted/40 p-3 sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h4 className="flex items-center gap-2 text-sm font-semibold">
          {fechada ? (
            <Lock className="size-4 text-muted-foreground" aria-hidden="true" />
          ) : (
            <CalendarCheck className="size-4 text-highlight-600" aria-hidden="true" />
          )}
          {fechada ? "Confirmação encerrada" : unicoFilho ? "Vai participar?" : "Quem vai participar?"}
        </h4>
        {presenca.prazo && (
          <p className="text-xs text-muted-foreground">
            {fechada ? "Terminou em " : "Responda até "}
            <time dateTime={presenca.prazo} className="font-medium text-foreground/80">
              {formatarDiaEHora(presenca.prazo)}
            </time>
          </p>
        )}
      </div>

      {presenca.respostas.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">Nenhum filho seu recebe este convite.</p>
      ) : (
        <ul className="mt-2 divide-y divide-border/70">
          {presenca.respostas.map((linha) => (
            <LinhaDoFilho
              key={linha.studentId}
              linha={linha}
              fechada={fechada}
              desabilitado={desabilitado || !aoResponder}
              aoResponder={aoResponder}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

function LinhaDoFilho({
  linha,
  fechada,
  desabilitado,
  aoResponder,
}: {
  linha: PresencaDoPost["respostas"][number]
  fechada: boolean
  desabilitado: boolean
  aoResponder?: (pedido: PedidoDePresenca) => Promise<void>
}) {
  const nome = primeiroNome(linha.aluno)
  // Número na tela enquanto a pessoa aperta + e −; vai para o servidor depois de uma pausa
  const [pessoas, setPessoas] = useState(Math.max(linha.pessoas, PESSOAS_MIN))
  const [envio, setEnvio] = useState<EstadoDoEnvio>("parado")
  const [erro, setErro] = useState<string | null>(null)
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendente = useRef<PedidoDePresenca | null>(null)
  const sequencia = useRef(0)
  const enviarRef = useRef<(pedido: PedidoDePresenca) => void>(() => {})

  // Há um número de pessoas esperando a pausa para ir ao servidor
  const [aguardando, setAguardando] = useState(false)

  // O número gravado mudou (resposta do servidor, desfeita por erro): a linha acompanha,
  // menos enquanto a pessoa ainda está apertando + e −
  const [pessoasGravadas, setPessoasGravadas] = useState(linha.pessoas)
  if (linha.pessoas !== pessoasGravadas) {
    setPessoasGravadas(linha.pessoas)
    if (linha.resposta === "VOU" && !aguardando) setPessoas(Math.max(linha.pessoas, PESSOAS_MIN))
  }

  const enviar = (pedido: PedidoDePresenca) => {
    if (!aoResponder) return
    const minha = ++sequencia.current
    setEnvio("salvando")
    setErro(null)
    aoResponder(pedido)
      .then(() => {
        if (minha === sequencia.current) setEnvio("salvo")
      })
      .catch((e: unknown) => {
        if (minha !== sequencia.current) return
        setEnvio("parado")
        setErro(e instanceof Error ? e.message : "Não foi possível salvar a presença. Tente de novo.")
        setPessoas(Math.max(pessoasGravadas, PESSOAS_MIN))
      })
  }
  useEffect(() => {
    enviarRef.current = enviar
  })

  // Saindo da tela com um número ainda por enviar: envia agora
  useEffect(
    () => () => {
      if (espera.current) clearTimeout(espera.current)
      if (pendente.current) enviarRef.current(pendente.current)
    },
    [],
  )

  // "Salvo" some depois de um tempo
  useEffect(() => {
    if (envio !== "salvo") return
    const relogio = setTimeout(() => setEnvio("parado"), 2200)
    return () => clearTimeout(relogio)
  }, [envio])

  const escolher = (resposta: RespostaDePresenca) => {
    if (espera.current) clearTimeout(espera.current)
    pendente.current = null
    setAguardando(false)
    enviar({ studentId: linha.studentId, resposta, pessoas: resposta === "VOU" ? pessoas : 0 })
  }

  const mudarPessoas = (delta: number) => {
    const novo = Math.min(PESSOAS_MAX, Math.max(PESSOAS_MIN, pessoas + delta))
    if (novo === pessoas) return
    setPessoas(novo)
    setErro(null)
    const pedido: PedidoDePresenca = { studentId: linha.studentId, resposta: "VOU", pessoas: novo }
    pendente.current = pedido
    setAguardando(true)
    if (espera.current) clearTimeout(espera.current)
    espera.current = setTimeout(() => {
      pendente.current = null
      setAguardando(false)
      enviarRef.current(pedido)
    }, ESPERA_PARA_SALVAR_PESSOAS_MS)
  }

  const bloqueado = desabilitado || fechada
  const resposta = linha.resposta
  const estado = resposta === "VOU" ? "vou" : resposta === "NAO_VOU" ? "nao-vou" : "sem-resposta"

  const status =
    estado === "vou"
      ? `Vai · ${pessoas} ${pessoas === 1 ? "pessoa" : "pessoas"}`
      : estado === "nao-vou"
        ? "Não vai"
        : fechada
          ? "Sem resposta"
          : "Ainda sem resposta"

  return (
    <li className="py-3 first:pt-2 last:pb-1">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium" title={linha.aluno}>
            {nome}
          </p>
          {/* Uma linha só, que troca de texto: a resposta e, logo depois de gravar, "Salvo" */}
          <div className="flex h-4 items-center gap-1.5 text-xs">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={estado}
                variants={TROCA}
                initial="oculto"
                animate="visivel"
                exit="saindo"
                className={cn(
                  "flex items-center gap-1.5 whitespace-nowrap",
                  estado === "vou" ? "font-medium text-success-700" : "text-muted-foreground",
                )}
              >
                {estado === "sem-resposta" && !fechada && (
                  <span className="size-1.5 rounded-full bg-warning-500" aria-hidden="true" />
                )}
                {status}
              </motion.span>
            </AnimatePresence>
            <span aria-live="polite" className="flex items-center text-muted-foreground">
              <AnimatePresence mode="popLayout" initial={false}>
                {envio === "salvando" && (
                  <motion.span key="salvando" variants={TROCA} initial="oculto" animate="visivel" exit="saindo" className="flex">
                    <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                    <span className="sr-only">Salvando</span>
                  </motion.span>
                )}
                {envio === "salvo" && (
                  <motion.span
                    key="salvo"
                    variants={TROCA}
                    initial="oculto"
                    animate="visivel"
                    exit="saindo"
                    className="flex items-center gap-0.5 text-success-700"
                  >
                    <Check className="size-3" aria-hidden="true" />
                    Salvo
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          </div>
        </div>
        <div
          role="group"
          aria-label={`Presença de ${nome}`}
          className="inline-flex shrink-0 rounded-full border bg-background p-0.5"
        >
          <OpcaoDePresenca ativa={resposta === "VOU"} tom="sim" desabilitada={bloqueado} aoEscolher={() => escolher("VOU")}>
            Vou
          </OpcaoDePresenca>
          <OpcaoDePresenca
            ativa={resposta === "NAO_VOU"}
            tom="nao"
            desabilitada={bloqueado}
            aoEscolher={() => escolher("NAO_VOU")}
          >
            Não vou
          </OpcaoDePresenca>
        </div>
      </div>

      {/* Indo: quantas pessoas, contando o aluno */}
      <AnimatePresence initial={false}>
        {estado === "vou" && (
          <motion.div
            key="pessoas"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={MOLA.suave}
            className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border bg-background py-1 pr-1 pl-3"
          >
            <span className="text-xs text-muted-foreground">Quantas pessoas vão, contando {nome}?</span>
            <div className="inline-flex shrink-0 items-center">
              <BotaoDoContador
                rotulo="Menos uma pessoa"
                desabilitado={bloqueado || pessoas <= PESSOAS_MIN}
                aoTocar={() => mudarPessoas(-1)}
              >
                <Minus className="size-3.5" aria-hidden="true" />
              </BotaoDoContador>
              <output
                aria-label={`Pessoas que vão com ${nome}, contando o aluno`}
                aria-live="polite"
                className="w-7 text-center text-[15px] font-semibold tabular-nums"
              >
                {pessoas}
              </output>
              <BotaoDoContador
                rotulo="Mais uma pessoa"
                desabilitado={bloqueado || pessoas >= PESSOAS_MAX}
                aoTocar={() => mudarPessoas(1)}
              >
                <Plus className="size-3.5" aria-hidden="true" />
              </BotaoDoContador>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {erro && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-danger-700">
          {erro}
        </p>
      )}
    </li>
  )
}

function OpcaoDePresenca({
  ativa,
  tom,
  desabilitada,
  aoEscolher,
  children,
}: {
  ativa: boolean
  tom: "sim" | "nao"
  desabilitada: boolean
  aoEscolher: () => void
  children: React.ReactNode
}) {
  return (
    <motion.button
      type="button"
      aria-pressed={ativa}
      disabled={desabilitada}
      onClick={aoEscolher}
      whileTap={desabilitada ? undefined : { scale: ESCALA_AO_TOCAR }}
      transition={MOLA.firme}
      className={cn(
        "relative h-8 rounded-full px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
        ativa ? "text-white" : "text-muted-foreground hover:text-foreground disabled:hover:text-muted-foreground",
        desabilitada && !ativa && "opacity-60",
      )}
    >
      {ativa && (
        <motion.span
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={MOLA.suave}
          aria-hidden="true"
          className={cn("absolute inset-0 rounded-full", tom === "sim" ? "bg-success-600" : "bg-foreground/80")}
        />
      )}
      <span className="relative flex items-center gap-1">
        {ativa && tom === "sim" && <Check className="size-3.5" aria-hidden="true" />}
        {children}
      </span>
    </motion.button>
  )
}

function BotaoDoContador({
  rotulo,
  desabilitado,
  aoTocar,
  children,
}: {
  rotulo: string
  desabilitado: boolean
  aoTocar: () => void
  children: React.ReactNode
}) {
  return (
    <motion.button
      type="button"
      aria-label={rotulo}
      disabled={desabilitado}
      onClick={aoTocar}
      whileTap={desabilitado ? undefined : { scale: 0.88 }}
      transition={MOLA.firme}
      className="flex size-8 items-center justify-center rounded-full text-foreground/80 outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35"
    >
      {children}
    </motion.button>
  )
}
