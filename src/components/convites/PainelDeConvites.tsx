"use client"
import { formatarData } from "@/lib/utils/datas"
import { NOME_DO_PRODUTO } from "@/lib/marca"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { AlertTriangle, CheckCircle2, Loader2, Mail, MessageCircle, RefreshCw, Send, UserCheck, Users } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { maskPhone } from "@/lib/utils/masks"
import type { ImplantacaoService, StatusDoConvite } from "@/lib/services/implantacao.service"

type Painel = Awaited<ReturnType<typeof ImplantacaoService.painel>>
type Pessoa = Painel["pessoas"][number]

const PAPEIS: Record<string, string> = { SECRETARY: "Secretaria", TEACHER: "Professor(a)", PARENT: "Responsável" }

const STATUS: Record<StatusDoConvite, { texto: string; classe: string }> = {
  ENTROU: { texto: "Entrou", classe: "bg-success-100 text-success-800 border-success-200" },
  CONVIDADO: { texto: "Convidado", classe: "bg-brand-100 text-brand-800 border-brand-200" },
  NAO_CONVIDADO: { texto: "Aguardando envio", classe: "bg-slate-100 text-slate-700 border-slate-200" },
  VENCIDO: { texto: "Convite venceu", classe: "bg-warning-100 text-warning-800 border-warning-200" },
  FALHOU: { texto: "Não chegou", classe: "bg-danger-100 text-danger-800 border-danger-200" },
  SEM_CONTATO: { texto: "Sem contato", classe: "bg-danger-100 text-danger-800 border-danger-200" },
}

const TODOS = "todos"

function contato(p: Pessoa) {
  const partes = []
  if (p.celular) partes.push(maskPhone(p.celular.replace(/^55/, "")))
  if (p.email) partes.push(p.email)
  return partes.join(" · ") || "Sem celular e sem e-mail"
}

export function PainelDeConvites({ painel }: { painel: Painel }) {
  const router = useRouter()
  const { escola, resumo, turmas, pessoas } = painel
  const emImplantacao = !escola.implantadaEm

  const [busca, setBusca] = useState("")
  const [papel, setPapel] = useState(TODOS)
  const [status, setStatus] = useState(TODOS)
  const [turma, setTurma] = useState(TODOS)
  const [reenviando, setReenviando] = useState<string | null>(null)
  const [confirmar, setConfirmar] = useState<{ classId: string | null; nome: string } | null>(null)
  const [enviando, setEnviando] = useState(false)

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    const digitos = termo.replace(/\D/g, "")
    return pessoas.filter(
      (p) =>
        (papel === TODOS || p.papel === papel) &&
        (status === TODOS || p.status === status) &&
        (turma === TODOS || p.turmas.some((t) => t.id === turma)) &&
        (!termo ||
          p.nome.toLowerCase().includes(termo) ||
          (p.email ?? "").toLowerCase().includes(termo) ||
          (digitos.length > 0 && (p.celular ?? "").includes(digitos))),
    )
  }, [pessoas, busca, papel, status, turma])

  const pendentesDaTurma = (classId: string | null) =>
    pessoas.filter(
      (p) => ["NAO_CONVIDADO", "FALHOU", "VENCIDO"].includes(p.status) && (!classId || p.turmas.some((t) => t.id === classId)),
    ).length

  async function reenviar(p: Pessoa) {
    setReenviando(p.userId)
    try {
      const resposta = await fetch(`/api/convites/${p.userId}`, { method: "POST" })
      const dados = await resposta.json()
      if (!resposta.ok) throw new Error(dados.error || "Não foi possível enviar")
      if (dados.enviado) toast.success(`Convite enviado para ${p.nome.split(" ")[0]}.`)
      else toast.error(dados.erro || "O convite não chegou. Confira o contato.")
      router.refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar")
    } finally {
      setReenviando(null)
    }
  }

  async function enviarEmLote() {
    if (!confirmar) return
    setEnviando(true)
    try {
      const resposta = await fetch("/api/convites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId: confirmar.classId }),
      })
      const dados = await resposta.json()
      if (!resposta.ok) throw new Error(dados.error || "Não foi possível enviar")
      if (dados.falharam > 0) toast.warning(`${dados.enviados} convites enviados, ${dados.falharam} não chegaram. Confira a lista.`)
      else toast.success(`${dados.enviados} convites enviados.`)
      if (dados.implantadaAgora) toast.success("Implantação concluída: a partir de agora os avisos também vão pelo WhatsApp.")
      setConfirmar(null)
      router.refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar")
    } finally {
      setEnviando(false)
    }
  }

  const cartoes = [
    { titulo: "Já entraram", valor: resumo.entraram, icone: UserCheck, cor: "text-success-600 bg-success-100" },
    { titulo: "Convidados", valor: resumo.convidados, icone: Send, cor: "text-brand-600 bg-brand-100" },
    { titulo: "Aguardando envio", valor: resumo.aguardandoEnvio, icone: Users, cor: "text-slate-600 bg-slate-100" },
    { titulo: "Sem contato", valor: resumo.semContato, icone: AlertTriangle, cor: "text-danger-600 bg-danger-100" },
  ]

  return (
    <main className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="mb-2 text-3xl font-bold">Convites</h1>
          <p className="text-muted-foreground">Quem da {escola.nome} já entrou no {NOME_DO_PRODUTO} e quem ainda falta convidar.</p>
        </div>
        <Button onClick={() => setConfirmar({ classId: null, nome: "toda a escola" })} disabled={pendentesDaTurma(null) === 0}>
          <Send className="mr-2 h-4 w-4" />
          {emImplantacao ? "Enviar convites e concluir a implantação" : "Enviar convites pendentes"}
        </Button>
      </div>

      {emImplantacao && (
        <Card className="border-brand-200 bg-brand-50">
          <CardHeader>
            <CardTitle className="text-base text-brand-900">A escola está em implantação</CardTitle>
            <CardDescription className="text-brand-800">
              Ninguém recebe mensagem enquanto você cadastra. Confira a lista abaixo: responsável sem celular não recebe o
              convite pelo WhatsApp, e celular repetido em famílias diferentes costuma ser erro de digitação. Quando estiver
              tudo certo, envie os convites. Dá para começar por uma turma.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        {cartoes.map((c) => (
          <Card key={c.titulo}>
            <CardContent className="flex items-center gap-4 pt-6">
              <div className={`rounded-lg p-2 ${c.cor}`}>
                <c.icone className="h-5 w-5" />
              </div>
              <div>
                <p className="text-2xl font-bold">{c.valor}</p>
                <p className="text-sm text-muted-foreground">{c.titulo}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">O que cada pessoa recebe</CardTitle>
          <CardDescription>O link do convite vale por 7 dias. Quem entra pelo link ainda confirma o próprio celular ou e-mail.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border bg-success-50/60 p-4 text-sm">
            <p className="mb-2 flex items-center gap-2 font-medium"><MessageCircle className="h-4 w-4 text-success-600" /> Responsáveis, pelo WhatsApp</p>
            <p className="text-muted-foreground">
              {`“Olá, Maria! A ${escola.nome} convidou você para o ${NOME_DO_PRODUTO}, onde chegam os avisos, lições e eventos da escola. Toque no botão abaixo para entrar.” `}
              <span className="font-medium text-foreground">[Entrar]</span>
            </p>
            <p className="mt-2 text-xs text-muted-foreground">Sem celular: o convite vai por e-mail.</p>
          </div>
          <div className="rounded-lg border bg-brand-50/60 p-4 text-sm">
            <p className="mb-2 flex items-center gap-2 font-medium"><Mail className="h-4 w-4 text-brand-600" /> Equipe, por e-mail (e WhatsApp)</p>
            <p className="text-muted-foreground">
              {`“A ${escola.nome} convidou você para o ${NOME_DO_PRODUTO} como professor(a). Crie a sua senha para entrar.” `}
              <span className="font-medium text-foreground">[Criar minha senha]</span>
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-4">
          <div>
            <CardTitle className="text-base">Pessoas ({visiveis.length})</CardTitle>
            <CardDescription>
              {resumo.responsaveisSemCelular > 0
                ? `${resumo.responsaveisSemCelular} ${resumo.responsaveisSemCelular === 1 ? "responsável está" : "responsáveis estão"} sem celular.`
                : "Todos os responsáveis têm celular."}
            </CardDescription>
          </div>
          <div className="grid gap-2 md:grid-cols-4">
            <Input placeholder="Buscar por nome, e-mail ou celular" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar pessoa" />
            <Select value={papel} onValueChange={setPapel}>
              <SelectTrigger aria-label="Filtrar por papel"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todos os papéis</SelectItem>
                <SelectItem value="PARENT">Responsáveis</SelectItem>
                <SelectItem value="TEACHER">Professores</SelectItem>
                <SelectItem value="SECRETARY">Secretaria</SelectItem>
              </SelectContent>
            </Select>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label="Filtrar por situação"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todas as situações</SelectItem>
                {Object.entries(STATUS).map(([valor, s]) => (
                  <SelectItem key={valor} value={valor}>{s.texto}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={turma} onValueChange={setTurma}>
              <SelectTrigger aria-label="Filtrar por turma"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={TODOS}>Todas as turmas</SelectItem>
                {turmas.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {turma !== TODOS && pendentesDaTurma(turma) > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => setConfirmar({ classId: turma, nome: `a turma ${turmas.find((t) => t.id === turma)?.name ?? ""}` })}
            >
              <Send className="mr-2 h-4 w-4" /> Enviar os convites desta turma ({pendentesDaTurma(turma)})
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <div className="divide-y rounded-lg border">
            {visiveis.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Ninguém com esses filtros.</p>}
            {visiveis.map((p) => {
              const s = STATUS[p.status]
              const podeReenviar = p.status !== "ENTROU" && p.status !== "SEM_CONTATO"
              return (
                <div key={p.userId} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between" data-testid="pessoa-convite">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{p.nome}</span>
                      <Badge variant="outline" className="font-normal">{PAPEIS[p.papel] ?? p.papel}</Badge>
                      <Badge variant="outline" className={s.classe}>{s.texto}</Badge>
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {contato(p)}
                      {p.turmas.length > 0 && ` · ${p.turmas.map((t) => t.nome).join(", ")}`}
                    </p>
                    {p.celularRepetido && (
                      <p className="flex items-center gap-1 text-xs text-warning-700">
                        <AlertTriangle className="h-3 w-3" /> Este celular está em mais de um responsável. Confira se não é erro de digitação.
                      </p>
                    )}
                    {p.emailComProblema && (
                      <p className="flex items-center gap-1 text-xs text-danger-700">
                        <AlertTriangle className="h-3 w-3" /> Os e-mails para este endereço estão voltando. Corrija o e-mail.
                      </p>
                    )}
                    {p.status === "FALHOU" && p.erro && <p className="text-xs text-danger-700">{p.erro}</p>}
                    {p.status === "CONVIDADO" && p.convidadoEm && (
                      <p className="text-xs text-muted-foreground">
                        Convidado em {formatarData(p.convidadoEm)}
                        {p.canais.length > 0 && ` por ${p.canais.map((c) => (c === "WHATSAPP" ? "WhatsApp" : "e-mail")).join(" e ")}`}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {p.status === "SEM_CONTATO" && p.papel === "PARENT" && (
                      <Button variant="outline" size="sm" asChild>
                        <Link href="/secretary/students">Completar cadastro</Link>
                      </Button>
                    )}
                    {podeReenviar && (
                      <Button variant="outline" size="sm" onClick={() => reenviar(p)} disabled={reenviando === p.userId}>
                        {reenviando === p.userId ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="mr-1 h-4 w-4" />}
                        {p.status === "NAO_CONVIDADO" ? "Enviar convite" : "Reenviar"}
                      </Button>
                    )}
                    {p.status === "ENTROU" && <CheckCircle2 className="h-5 w-5 text-success-600" aria-label="Já entrou" />}
                  </div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      <Dialog open={Boolean(confirmar)} onOpenChange={(aberto) => !aberto && !enviando && setConfirmar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar os convites para {confirmar?.nome}?</DialogTitle>
            <DialogDescription>
              {pendentesDaTurma(confirmar?.classId ?? null)} pessoas vão receber o convite agora. Quem já entrou ou já tem um
              convite válido não recebe de novo.
              {emImplantacao && !confirmar?.classId && " Isto conclui a implantação: a partir daí os avisos também vão pelo WhatsApp."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmar(null)} disabled={enviando}>Cancelar</Button>
            <Button onClick={enviarEmLote} disabled={enviando}>
              {enviando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
              Enviar convites
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
