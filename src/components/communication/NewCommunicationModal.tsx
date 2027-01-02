"use client"
import { NOME_DO_PRODUTO } from "@/lib/marca"

import { useState, useCallback, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  Send,
  Sparkles,
  Users,
  User,
  School,
  MessageSquare,
  CheckCheck,
  BellRing,
  DollarSign,
  AlertCircle,
  MessagesSquare,
  Megaphone,
  Lock,
  Unlock,
  Smartphone,
  Copy,
  Trash2,
  Info,
  AlertTriangle,
} from "lucide-react"
import { OpcoesDeInteracao } from "@/components/interacoes/OpcoesDeInteracao"
import { PRAZO_VAZIO, erroDoPrazo, prazoParaAPI, type CampoDoPrazo } from "@/components/interacoes/regras"
import { CartaoDoPost } from "@/components/feed/CartaoDoPost"
import { useSession } from "next-auth/react"
import { previaDoCartao } from "./previaDoCartao"

// ==================== TYPES ====================
type Category = "comunicados" | "boletos" | "atraso-boletos" | "avisos"
type ModalIntent = "comunicado" | "conversa"

export type ClassData = {
  id: string
  name: string
  parentCount: number
}

export type StudentData = {
  id: string
  name: string
  classId: string | null
  className: string
  parents: {
    id: string
    name: string
  }[]
}

interface NewCommunicationModalProps {
  open: boolean
  onClose: () => void
  classes: ClassData[]
  students: StudentData[]
  isLoadingRecipients: boolean
  role?: "secretary" | "teacher"
  totalSchoolParentCount?: number
  onSendAnnouncement: (payload: {
    category: string
    audienceType: string
    classId?: string
    studentId?: string
    title?: string
    content: string
    allowReplies: boolean
    requiresConfirmation: boolean
    notifyViaWhatsapp: boolean
    // Feed da escola (OpcoesDeInteracao em src/lib/feed/tipos.ts)
    permiteReacoes: boolean
    pedePresenca: boolean
    prazoDaPresenca: string | null
  }) => Promise<void>
  onCreateConversation: (payload: {
    category: string
    recipientType: "turma" | "aluno"
    classId?: string
    parentUserId?: string
    subject?: string
    message: string
  }) => Promise<void>
}

// ==================== HELPERS ====================
const categoryToEnum = (cat: Category): string => cat.toUpperCase().replace(/-/g, "_")

const categories = [
  { id: "comunicados" as const, label: "Comunicados", icon: BellRing, color: "text-highlight-600", bg: "bg-highlight-50" },
  { id: "boletos" as const, label: "Boletos", icon: DollarSign, color: "text-danger-600", bg: "bg-danger-50" },
  { id: "atraso-boletos" as const, label: "Atraso de Boletos", icon: AlertCircle, color: "text-warning-600", bg: "bg-warning-50" },
  { id: "avisos" as const, label: "Avisos Gerais", icon: MessageSquare, color: "text-brand-600", bg: "bg-brand-50" },
]

type AiTone = "Aviso" | "Lembrete" | "Evento" | "Financeiro"

const AI_QUICK_PROMPTS: { label: AiTone; prompt: string }[] = [
  { label: "Aviso", prompt: "Crie um aviso claro e direto sobre o seguinte tema:" },
  { label: "Lembrete", prompt: "Crie um lembrete amigável sobre o seguinte tema:" },
  { label: "Evento", prompt: "Crie um comunicado convidando para o seguinte evento:" },
  { label: "Financeiro", prompt: "Crie um comunicado financeiro formal sobre:" },
]

// ==================== COMPONENT ====================
export default function NewCommunicationModal({
  open,
  onClose,
  classes,
  students,
  isLoadingRecipients,
  role,
  totalSchoolParentCount,
  onSendAnnouncement,
  onCreateConversation,
}: NewCommunicationModalProps) {
  const { data: session } = useSession()

  // Intent selector
  const [intent, setIntent] = useState<ModalIntent>("comunicado")

  // Form fields (shared)
  const [category, setCategory] = useState<Category>("comunicados")
  const [recipientType, setRecipientType] = useState<"escola" | "turma" | "aluno">("turma")
  const [selectedClass, setSelectedClass] = useState<string>("")
  const [selectedStudent, setSelectedStudent] = useState<string>("")
  const [subject, setSubject] = useState<string>("")
  const [message, setMessage] = useState<string>("")

  // Conversa direta — parent selection
  const [sendToAllParents, setSendToAllParents] = useState<boolean>(true)
  const [selectedParentIds, setSelectedParentIds] = useState<string[]>([])

  // Comunicado-only options
  const [sendViaWhatsApp, setSendViaWhatsApp] = useState<boolean>(true)
  const [allowReplies, setAllowReplies] = useState<boolean>(true)
  const [requiresConfirmation, setRequiresConfirmation] = useState<boolean>(false)
  const [permiteReacoes, setPermiteReacoes] = useState<boolean>(true)
  const [pedePresenca, setPedePresenca] = useState<boolean>(false)
  const [prazoDaPresenca, setPrazoDaPresenca] = useState<CampoDoPrazo>(PRAZO_VAZIO)

  // AI composer
  const [aiOpen, setAiOpen] = useState(false)
  const [aiPrompt, setAiPrompt] = useState<string>("")
  const [aiTone, setAiTone] = useState<AiTone | null>(null)
  const [aiDraft, setAiDraft] = useState<string | null>(null)
  const [aiLoading, setAiLoading] = useState(false)

  // Submit
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Prévia do envio (item 13 do QA): quantas mensagens de WhatsApp saem antes de publicar
  const [previa, setPrevia] = useState<{ responsaveis: number; mensagensWhatsapp: number; semTelefone: number } | null>(null)

  const resetForm = useCallback(() => {
    setCategory("comunicados")
    setRecipientType("turma")
    setSelectedClass("")
    setSelectedStudent("")
    setSubject("")
    setMessage("")
    setSendToAllParents(true)
    setSelectedParentIds([])
    setSendViaWhatsApp(true)
    setAllowReplies(true)
    setRequiresConfirmation(false)
    setPermiteReacoes(true)
    setPedePresenca(false)
    setPrazoDaPresenca(PRAZO_VAZIO)
    setAiOpen(false)
    setAiPrompt("")
    setAiTone(null)
    setAiDraft(null)
    setAiLoading(false)
    setIsSubmitting(false)
  }, [])

  const handleClose = () => {
    resetForm()
    setIntent("comunicado")
    onClose()
  }

  const handleIntentChange = (newIntent: ModalIntent) => {
    resetForm()
    setIntent(newIntent)
  }

  // ===== AI Generation (mock) =====
  const handleGenerateAI = async () => {
    if (!aiPrompt.trim()) return
    setAiLoading(true)
    await new Promise((r) => setTimeout(r, 2000))
    const toneIntro: Record<string, string> = {
      Aviso: "AVISO IMPORTANTE",
      Lembrete: "Lembrete",
      Evento: "Convite para evento",
      Financeiro: "Informação financeira",
    }
    const header = aiTone ? toneIntro[aiTone] : "Comunicado"
    const generated = `${header}\n\nPrezados responsáveis,\n\n${aiPrompt}\n\nContamos com sua compreensão.\n\nAtenciosamente,\nEscola ${NOME_DO_PRODUTO}`
    setAiDraft(generated)
    setAiLoading(false)
  }

  const dismissAI = () => {
    setAiOpen(false)
    setAiPrompt("")
    setAiTone(null)
  }

  // ===== Submit =====
  const handleSubmit = async () => {
    if (!isFormValid()) return
    setIsSubmitting(true)

    try {
      if (intent === "comunicado") {
        const audienceTypeMap: Record<string, string> = { escola: "ALL_SCHOOL", turma: "CLASS", aluno: "STUDENT" }
        await onSendAnnouncement({
          category: categoryToEnum(category),
          audienceType: audienceTypeMap[recipientType] || "ALL_SCHOOL",
          classId: recipientType === "turma" && selectedClass ? selectedClass : undefined,
          studentId: recipientType === "aluno" && selectedStudent ? selectedStudent : undefined,
          title: subject || undefined,
          content: message,
          allowReplies,
          requiresConfirmation,
          notifyViaWhatsapp: sendViaWhatsApp,
          permiteReacoes,
          pedePresenca,
          prazoDaPresenca: pedePresenca ? prazoParaAPI(prazoDaPresenca) : null,
        })
      } else {
        await onCreateConversation({
          category: categoryToEnum(category),
          recipientType: recipientType as "turma" | "aluno",
          classId: recipientType === "turma" && selectedClass ? selectedClass : undefined,
          parentUserId:
            recipientType === "aluno" && selectedStudent
              ? (() => {
                const student = students.find((s) => s.id === selectedStudent)
                return student?.parents[0]?.id
              })()
              : undefined,
          subject: subject || undefined,
          message,
        })
      }
      resetForm()
      setIntent("comunicado")
    } catch {
      // errors handled by parent callbacks
    } finally {
      setIsSubmitting(false)
    }
  }

  // ===== Helpers =====
  const getRecipientCount = () => {
    if (previa) return `${previa.responsaveis} ${previa.responsaveis === 1 ? "responsável" : "responsáveis"}`
    if (recipientType === "escola") {
      return totalSchoolParentCount ? `${totalSchoolParentCount} responsáveis` : "0 destinatários"
    }
    if (recipientType === "turma" && selectedClass) {
      const cls = classes.find((c) => c.id === selectedClass)
      return cls ? `${cls.parentCount} responsáveis` : "0 destinatários"
    }
    if (recipientType === "aluno" && selectedStudent) return "1 responsável"
    return "0 destinatários"
  }

  const getMessagePreview = () => {
    if (!message) return "Sua mensagem aparecerá aqui..."
    const footer =
      intent === "comunicado" && allowReplies
        ? `\n\nPara responder, acesse a plataforma ${NOME_DO_PRODUTO} — Central de Comunicação.`
        : ""
    return message + footer
  }

  // Derived: selected student's parents
  const selectedStudentData = recipientType === "aluno" && selectedStudent
    ? students.find((s) => s.id === selectedStudent)
    : null

  const effectiveParentIds = selectedStudentData
    ? sendToAllParents
      ? selectedStudentData.parents.map((p) => p.id)
      : selectedParentIds
    : []

  // Prazo da presença no passado: a tela recusa antes, com a mesma regra da API
  const erroDoPrazoDaPresenca = intent === "comunicado" && pedePresenca ? erroDoPrazo(prazoDaPresenca, new Date()) : null

  const isFormValid = () => {
    if (!message.trim()) return false
    if (intent === "comunicado" && !subject.trim()) return false
    if (erroDoPrazoDaPresenca) return false
    if (recipientType === "escola") return true // no class/student selection needed
    if (recipientType === "turma" && !selectedClass) return false
    if (recipientType === "aluno" && !selectedStudent) return false
    // Conversa direta + aluno + manual selection: at least 1 parent
    if (intent !== "comunicado" && recipientType === "aluno" && selectedStudent && !sendToAllParents && selectedParentIds.length === 0) return false
    return true
  }

  const isComunicado = intent === "comunicado"

  // O post como o responsável vai ver no feed, com o que já foi escrito
  const itemDaPrevia = () => {
    const turma = recipientType === "turma" ? classes.find((c) => c.id === selectedClass) : undefined
    const aluno = recipientType === "aluno" ? students.find((s) => s.id === selectedStudent) : undefined
    return previaDoCartao({
      autor: session?.user?.name ?? "",
      papel: role === "teacher" ? "TEACHER" : "SECRETARY",
      titulo: subject,
      texto: message,
      categoria: category,
      turma: turma
        ? { id: turma.id, nome: turma.name }
        : aluno?.classId
          ? { id: aluno.classId, nome: aluno.className }
          : null,
      aluno: aluno ? { id: aluno.id, nome: aluno.name } : null,
      pedeCiente: requiresConfirmation,
      permiteResposta: allowReplies,
      permiteReacoes,
      pedePresenca,
      prazoDaPresenca: pedePresenca ? prazoParaAPI(prazoDaPresenca) : null,
      agora: new Date(),
    })
  }

  const publicoCompleto =
    recipientType === "escola" || (recipientType === "turma" && !!selectedClass) || (recipientType === "aluno" && !!selectedStudent)

  useEffect(() => {
    setPrevia(null)
    if (!open || !isComunicado || !publicoCompleto) return
    const audienceType = { escola: "ALL_SCHOOL", turma: "CLASS", aluno: "STUDENT" }[recipientType]
    const params = new URLSearchParams({ audienceType })
    if (recipientType === "turma") params.set("classId", selectedClass)
    if (recipientType === "aluno") params.set("studentId", selectedStudent)
    const controle = new AbortController()
    fetch(`/api/announcements/preview?${params}`, { signal: controle.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((dados) => dados && setPrevia(dados))
      .catch(() => {})
    return () => controle.abort()
  }, [open, isComunicado, publicoCompleto, recipientType, selectedClass, selectedStudent])

  const textoDoWhatsapp = () => {
    if (!publicoCompleto) return "Escolha os destinatários para ver quantas mensagens serão enviadas"
    if (!previa) return "Calculando quantas mensagens serão enviadas..."
    const n = previa.mensagensWhatsapp
    if (n === 0) return "Nenhum responsável deste público tem WhatsApp cadastrado"
    return `${n} ${n === 1 ? "mensagem será enviada" : "mensagens serão enviadas"} no WhatsApp`
  }

  const textoSemTelefone =
    previa && previa.semTelefone > 0
      ? `${previa.semTelefone} ${previa.semTelefone === 1 ? "responsável sem telefone verá" : "responsáveis sem telefone verão"} só na plataforma`
      : null

  // Banner label for conversa direta
  const conversaBannerLabel = (() => {
    if (isComunicado) return ""
    if (recipientType === "aluno" && selectedStudent && !sendToAllParents && effectiveParentIds.length === 1) {
      return "Conversa privada com responsável"
    }
    return "Conversa interna na plataforma"
  })()

  // ==================== RENDER ====================
  return (
    <Sheet open={open} onOpenChange={(v) => !v && handleClose()}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-5xl overflow-y-auto p-0"
      >
        {/* ===== HEADER ===== */}
        <SheetHeader className="px-6 pt-6 pb-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-brand-600 to-highlight-600 flex items-center justify-center shadow-md">
              <Send className="h-5 w-5 text-white" />
            </div>
            <div>
              <SheetTitle className="text-lg">Nova comunicação</SheetTitle>
              <SheetDescription className="text-xs">
                {isComunicado
                  ? "Publicar comunicado no feed e notificar responsáveis"
                  : `Iniciar conversa direta com responsáveis na plataforma ${NOME_DO_PRODUTO}`}
              </SheetDescription>
            </div>
          </div>

          {/* Intent Selector (segmented control) */}
          <div className="flex bg-gray-100 rounded-xl p-1 gap-1 mt-4">
            <button
              onClick={() => handleIntentChange("comunicado")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${isComunicado ? "bg-white shadow-sm text-highlight-700" : "text-gray-500 hover:text-gray-700"
                }`}
            >
              <Megaphone className="h-4 w-4" />
              Comunicado
            </button>
            <button
              onClick={() => handleIntentChange("conversa")}
              className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg text-sm font-medium transition-all ${!isComunicado ? "bg-white shadow-sm text-brand-700" : "text-gray-500 hover:text-gray-700"
                }`}
            >
              <MessageSquare className="h-4 w-4" />
              Conversa direta
            </button>
          </div>

          {/* WhatsApp toggle — only for Comunicado */}
          {isComunicado && (
            <div
              className={`flex items-center justify-between p-3 mt-4 rounded-xl border-2 transition-all ${sendViaWhatsApp ? "border-success-200 bg-success-50/50" : "border-gray-200 bg-gray-50/50"
                }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`h-8 w-8 rounded-lg flex items-center justify-center ${sendViaWhatsApp ? "bg-success-100" : "bg-gray-200"
                    }`}
                >
                  <Smartphone className={`h-4 w-4 ${sendViaWhatsApp ? "text-success-600" : "text-gray-400"}`} />
                </div>
                <div className="space-y-0.5">
                  <Label className={`text-sm font-semibold ${sendViaWhatsApp ? "text-success-800" : "text-gray-500"}`}>
                    Notificar via WhatsApp
                  </Label>
                  <p className={`text-xs ${sendViaWhatsApp ? "text-success-600" : "text-gray-400"}`}>
                    {sendViaWhatsApp ? textoDoWhatsapp() : `Somente publicação na plataforma ${NOME_DO_PRODUTO}`}
                  </p>
                </div>
              </div>
              <Switch aria-label="Notificar via WhatsApp" checked={sendViaWhatsApp} onCheckedChange={setSendViaWhatsApp} />
            </div>
          )}
        </SheetHeader>

        <Separator className="my-4" />

        <div className={`px-6 pb-4 ${isComunicado ? "lg:grid lg:grid-cols-5 lg:gap-6" : ""}`}>
          {/* ===== FORM COLUMN ===== */}
          <div className={`space-y-5 ${isComunicado ? "lg:col-span-3" : ""}`}>
            {/* Info Banner — Conversa direta */}
            {!isComunicado && (
              <div className="p-4 bg-brand-50 border border-brand-200 rounded-xl flex items-start gap-3">
                <Info className="h-5 w-5 text-brand-600 mt-0.5 flex-shrink-0" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-brand-900">{conversaBannerLabel}</p>
                  <p className="text-xs text-brand-700 leading-relaxed">
                    Toda a comunicação ocorrerá apenas dentro da plataforma {NOME_DO_PRODUTO}. Não haverá notificação via WhatsApp.
                  </p>
                </div>
              </div>
            )}

            {/* Category */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Categoria{!isComunicado ? " (opcional)" : ""}
              </Label>
              <Select value={category} onValueChange={(val) => setCategory(val as Category)}>
                <SelectTrigger className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => {
                    const Icon = cat.icon
                    return (
                      <SelectItem key={cat.id} value={cat.id} className="h-12">
                        <div className="flex items-center gap-3">
                          <div className={`h-8 w-8 rounded-lg ${cat.bg} flex items-center justify-center`}>
                            <Icon className={`h-4 w-4 ${cat.color}`} />
                          </div>
                          <span className="font-medium">{cat.label}</span>
                        </div>
                      </SelectItem>
                    )
                  })}
                </SelectContent>
              </Select>
            </div>

            {/* Recipient type */}
            <div className="space-y-3">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Destinatário</Label>
              <div className={`grid gap-3 ${role === "secretary" && isComunicado ? "grid-cols-3" : "grid-cols-2"}`}>
                {role === "secretary" && isComunicado && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecipientType("escola")
                      setSelectedClass("")
                      setSelectedStudent("")
                    }}
                    className={`p-3 rounded-xl border-2 transition-all ${recipientType === "escola"
                      ? "border-success-400 bg-success-50 shadow-sm"
                      : "border-transparent bg-gray-50 hover:bg-gray-100"
                      }`}
                  >
                    <Users
                      className={`h-5 w-5 mx-auto mb-1.5 ${recipientType === "escola" ? "text-success-600" : "text-gray-400"}`}
                    />
                    <span className={`text-xs font-medium ${recipientType === "escola" ? "text-success-700" : "text-gray-500"}`}>
                      Escola Inteira
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRecipientType("turma")
                    setSelectedClass("")
                    setSelectedStudent("")
                  }}
                  className={`p-3 rounded-xl border-2 transition-all ${recipientType === "turma"
                    ? "border-brand-400 bg-brand-50 shadow-sm"
                    : "border-transparent bg-gray-50 hover:bg-gray-100"
                    }`}
                >
                  <School
                    className={`h-5 w-5 mx-auto mb-1.5 ${recipientType === "turma" ? "text-brand-600" : "text-gray-400"}`}
                  />
                  <span className={`text-xs font-medium ${recipientType === "turma" ? "text-brand-700" : "text-gray-500"}`}>
                    Turma Inteira
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRecipientType("aluno")
                    setSelectedClass("")
                    setSelectedStudent("")
                  }}
                  className={`p-3 rounded-xl border-2 transition-all ${recipientType === "aluno"
                    ? "border-highlight-400 bg-highlight-50 shadow-sm"
                    : "border-transparent bg-gray-50 hover:bg-gray-100"
                    }`}
                >
                  <User
                    className={`h-5 w-5 mx-auto mb-1.5 ${recipientType === "aluno" ? "text-highlight-600" : "text-gray-400"}`}
                  />
                  <span
                    className={`text-xs font-medium ${recipientType === "aluno" ? "text-highlight-700" : "text-gray-500"}`}
                  >
                    Aluno Específico
                  </span>
                </button>
              </div>

              {/* School-wide info banner */}
              {recipientType === "escola" && (
                <div className="p-3 bg-success-50 border border-success-200 rounded-xl flex items-start gap-3">
                  <Users className="h-5 w-5 text-success-600 mt-0.5 flex-shrink-0" />
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-success-900">
                      Comunicado para toda a escola
                    </p>
                    <p className="text-xs text-success-700">
                      Será enviado para todos os responsáveis da escola — {totalSchoolParentCount ?? 0} responsáveis
                    </p>
                  </div>
                </div>
              )}

              {/* Class Select */}
              {recipientType === "turma" && (
                <Select value={selectedClass} onValueChange={setSelectedClass} disabled={isLoadingRecipients}>
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder={isLoadingRecipients ? "Carregando..." : "Escolha uma turma"} />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.length === 0 ? (
                      <div className="p-2 text-sm text-muted-foreground text-center">Nenhuma turma encontrada</div>
                    ) : (
                      classes.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              )}

              {/* Student Select */}
              {recipientType === "aluno" && (
                <Select
                  value={selectedStudent}
                  onValueChange={(val) => {
                    setSelectedStudent(val)
                    setSendToAllParents(true)
                    const student = students.find((s) => s.id === val)
                    setSelectedParentIds(student ? student.parents.map((p) => p.id) : [])
                  }}
                  disabled={isLoadingRecipients}
                >
                  <SelectTrigger className="h-10">
                    <SelectValue placeholder={isLoadingRecipients ? "Carregando..." : "Escolha um aluno"} />
                  </SelectTrigger>
                  <SelectContent>
                    {students.length === 0 ? (
                      <div className="p-2 text-sm text-muted-foreground text-center">Nenhum aluno encontrado</div>
                    ) : (
                      students.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          <div>
                            <div className="font-medium">{s.name}</div>
                            <div className="text-xs text-muted-foreground">{s.className}</div>
                          </div>
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              )}

              {/* Recipient count / info */}
              {recipientType === "turma" &&
                selectedClass &&
                (() => {
                  const cls = classes.find((c) => c.id === selectedClass)
                  if (!cls) return null
                  return (
                    <div className="p-3 bg-brand-50 border border-brand-200 rounded-lg flex items-center gap-2">
                      <Users className="h-4 w-4 text-brand-600" />
                      <span className="text-sm font-medium text-brand-900">
                        {cls.parentCount} {cls.parentCount === 1 ? "responsável selecionado" : "responsáveis selecionados"}
                      </span>
                    </div>
                  )
                })()}

              {/* Parent selection card — Conversa direta + Aluno */}
              {recipientType === "aluno" && selectedStudent && selectedStudentData && (
                isComunicado ? (
                  /* Comunicado mode: simple count */
                  <div className="p-3 bg-highlight-50 border border-highlight-200 rounded-lg flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-highlight-600" />
                      <span className="text-sm font-medium text-highlight-900">
                        {selectedStudentData.parents.length} {selectedStudentData.parents.length === 1 ? "responsável selecionado" : "responsáveis selecionados"}
                      </span>
                    </div>
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button className="text-xs text-highlight-600 hover:text-highlight-800 underline">Ver nomes</button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <div className="space-y-1">
                            {selectedStudentData.parents.map((p) => (
                              <p key={p.id} className="text-sm">{p.name}</p>
                            ))}
                          </div>
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                ) : (
                  /* Conversa direta mode: toggle + manual selection */
                  <div className={`rounded-xl border overflow-hidden transition-all ${sendToAllParents ? "border-gray-200 bg-gray-50/30" : "border-highlight-200 bg-white"}`}>
                    {/* Toggle: send to all parents */}
                    <div className={`flex items-center justify-between p-4 transition-all ${sendToAllParents ? "bg-gray-50/50" : "bg-highlight-50/30"
                      }`}>
                      <div className="flex items-center gap-3">
                        <div className={`h-9 w-9 rounded-lg flex items-center justify-center ${sendToAllParents ? "bg-gray-100" : "bg-highlight-100"
                          }`}>
                          <Users className={`h-4 w-4 ${sendToAllParents ? "text-gray-500" : "text-highlight-600"}`} />
                        </div>
                        <div className="space-y-0.5">
                          <Label className={`text-sm font-semibold ${sendToAllParents ? "text-gray-700" : "text-highlight-800"}`}>
                            Enviar para todos os responsáveis do aluno
                          </Label>
                          <p className={`text-xs ${sendToAllParents ? "text-gray-500" : "text-highlight-600"}`}>
                            {sendToAllParents
                              ? "Por padrão, a conversa inclui todos os responsáveis do aluno."
                              : "Modo manual — selecione quais responsáveis participam."}
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={sendToAllParents}
                        onCheckedChange={(val) => {
                          setSendToAllParents(val)
                          if (val) {
                            setSelectedParentIds(selectedStudentData.parents.map((p) => p.id))
                          }
                        }}
                      />
                    </div>

                    {/* Summary when ON */}
                    {sendToAllParents && (
                      <div className="px-4 pb-4">
                        <div className="p-3 bg-gray-50 border border-gray-200 rounded-lg flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-gray-500" />
                            <span className="text-sm font-medium text-gray-700">
                              {selectedStudentData.parents.length} {selectedStudentData.parents.length === 1 ? "responsável incluído" : "responsáveis incluídos"}
                            </span>
                          </div>
                          <TooltipProvider>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <button className="text-xs text-brand-600 hover:text-brand-800 underline">Ver nomes</button>
                              </TooltipTrigger>
                              <TooltipContent>
                                <div className="space-y-1">
                                  {selectedStudentData.parents.map((p) => (
                                    <p key={p.id} className="text-sm">{p.name}</p>
                                  ))}
                                </div>
                              </TooltipContent>
                            </Tooltip>
                          </TooltipProvider>
                        </div>
                      </div>
                    )}

                    {/* Checkboxes when OFF */}
                    {!sendToAllParents && (
                      <div className="px-4 pb-4 space-y-3">
                        <Separator />
                        <div className="space-y-2">
                          {selectedStudentData.parents.map((parent) => {
                            const isChecked = selectedParentIds.includes(parent.id)
                            const isExcluded = !isChecked
                            return (
                              <div key={parent.id} className="space-y-1">
                                <label
                                  className={`flex items-center gap-3 p-3 rounded-lg border-2 cursor-pointer transition-all ${isChecked
                                    ? "border-highlight-200 bg-highlight-50/50 hover:bg-highlight-50"
                                    : "border-gray-200 bg-gray-50/50 hover:bg-gray-100"
                                    }`}
                                >
                                  <Checkbox
                                    checked={isChecked}
                                    onCheckedChange={(checked) => {
                                      if (checked) {
                                        setSelectedParentIds((prev) => [...prev, parent.id])
                                      } else {
                                        setSelectedParentIds((prev) => prev.filter((id) => id !== parent.id))
                                      }
                                    }}
                                    className="data-[state=checked]:bg-highlight-600 data-[state=checked]:border-highlight-600"
                                  />
                                  <div className="flex items-center gap-2 flex-1">
                                    <div className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-bold ${isChecked ? "bg-highlight-100 text-highlight-700" : "bg-gray-200 text-gray-500"
                                      }`}>
                                      {parent.name.charAt(0)}
                                    </div>
                                    <span className={`text-sm font-medium ${isChecked ? "text-gray-900" : "text-gray-400 line-through"
                                      }`}>
                                      {parent.name}
                                    </span>
                                  </div>
                                </label>
                                {isExcluded && (
                                  <div className="flex items-center gap-1.5 pl-3 text-warning-600">
                                    <AlertTriangle className="h-3 w-3" />
                                    <span className="text-[11px]">Este responsável não verá esta conversa.</span>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>

                        {/* Attention disclaimer */}
                        {selectedParentIds.length > 0 && (
                          <p className="text-[11px] text-gray-500 leading-relaxed">
                            Atenção: apenas os responsáveis selecionados terão acesso a esta conversa.
                          </p>
                        )}

                        {/* Validation: 0 selected */}
                        {selectedParentIds.length === 0 && (
                          <div className="p-3 bg-warning-50 border border-warning-200 rounded-lg flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 text-warning-500 flex-shrink-0" />
                            <span className="text-xs font-medium text-warning-700">
                              Selecione pelo menos um responsável para continuar.
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              )}
            </div>

            {/* Subject / Title */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {isComunicado ? "Título do comunicado *" : "Assunto (opcional)"}
              </Label>
              <Input
                placeholder={isComunicado ? "Ex: Reunião de pais — 25/03" : "Ex: Dúvida sobre atividade"}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="h-10"
              />
            </div>

            {/* Message Composer with AI */}
            <div className="space-y-0">
              <div className="flex items-center justify-between mb-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Mensagem *</Label>
                <span className="text-xs text-muted-foreground">{message.length}/1000</span>
              </div>
              <div
                className={`border-2 rounded-xl overflow-hidden transition-all ${aiOpen || aiDraft ? "border-highlight-300 ring-2 ring-highlight-100" : ""
                  }`}
              >
                <Textarea
                  placeholder="Digite sua mensagem..."
                  className="min-h-[120px] resize-none border-0 focus-visible:ring-0 rounded-b-none"
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  maxLength={1000}
                />

                {/* Action bar */}
                <div className="flex items-center gap-2 px-3 py-2 bg-gray-50/80 border-t">
                  <div className="flex items-center gap-1.5 overflow-x-auto flex-1 no-scrollbar">
                    {AI_QUICK_PROMPTS.map((qp) => (
                      <button
                        key={qp.label}
                        type="button"
                        onClick={() => {
                          setAiTone(qp.label)
                          setAiPrompt(qp.prompt)
                          setAiOpen(true)
                          setAiDraft(null)
                        }}
                        className={`flex-shrink-0 px-2.5 py-1 text-xs font-medium rounded-full border transition-colors ${aiTone === qp.label
                          ? "border-highlight-400 bg-highlight-100 text-highlight-700"
                          : "border-gray-200 bg-white text-gray-600 hover:border-highlight-200 hover:bg-highlight-50"
                          }`}
                      >
                        {qp.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (aiOpen) {
                        dismissAI()
                        setAiDraft(null)
                      } else {
                        setAiOpen(true)
                      }
                    }}
                    className={`flex-shrink-0 h-7 w-7 rounded-lg flex items-center justify-center transition-all ${aiOpen || aiDraft
                      ? "bg-gradient-to-br from-highlight-600 to-brand-600 text-white shadow-sm"
                      : "bg-white border border-gray-200 text-gray-500 hover:border-highlight-300 hover:text-highlight-600"
                      }`}
                    title="Assistente IA"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* AI Prompt Panel (inline, single-line input) */}
                {aiOpen && !aiDraft && (
                  <div className="px-3 py-3 bg-highlight-50/60 border-t border-highlight-200 space-y-2">
                    <Label className="text-xs text-highlight-700 font-medium">O que você quer comunicar?</Label>
                    <div className="flex gap-2">
                      <Input
                        placeholder="Ex: Reunião de pais sexta-feira às 18h..."
                        className="flex-1 h-9 text-sm border-highlight-200 bg-white focus-visible:ring-highlight-300"
                        value={aiPrompt}
                        onChange={(e) => setAiPrompt(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleGenerateAI()
                        }}
                      />
                      <Button
                        size="sm"
                        className="h-9 px-4 bg-gradient-to-r from-highlight-600 to-brand-600 hover:from-highlight-700 hover:to-brand-700"
                        onClick={handleGenerateAI}
                        disabled={!aiPrompt.trim() || aiLoading}
                      >
                        {aiLoading ? (
                          <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        ) : (
                          <>
                            <Sparkles className="h-3.5 w-3.5 mr-1.5" />
                            Gerar
                          </>
                        )}
                      </Button>
                      <Button size="sm" variant="ghost" className="h-9 px-3 text-gray-500 hover:text-gray-700" onClick={dismissAI}>
                        Cancelar
                      </Button>
                    </div>
                  </div>
                )}

                {/* AI Draft Preview */}
                {aiDraft && (
                  <div className="border-t border-highlight-200 bg-gradient-to-b from-highlight-50/80 to-white">
                    <div className="px-3 py-2 flex items-center gap-2">
                      <div className="h-5 w-5 rounded-full bg-gradient-to-br from-highlight-600 to-brand-600 flex items-center justify-center">
                        <Sparkles className="h-3 w-3 text-white" />
                      </div>
                      <span className="text-xs font-semibold text-highlight-700">Rascunho IA pronto</span>
                    </div>
                    <div className="px-3 pb-2">
                      <div className="p-3 bg-white rounded-lg border border-highlight-100 text-sm text-gray-700 whitespace-pre-wrap max-h-[120px] overflow-y-auto leading-relaxed">
                        {aiDraft}
                      </div>
                    </div>
                    <div className="px-3 pb-3 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        className="h-8 text-xs bg-gradient-to-r from-highlight-600 to-brand-600 hover:from-highlight-700 hover:to-brand-700"
                        onClick={() => {
                          setMessage(aiDraft!)
                          setAiDraft(null)
                          dismissAI()
                        }}
                      >
                        Aplicar substituindo
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 text-xs border-highlight-200 text-highlight-700 hover:bg-highlight-50"
                        onClick={() => {
                          setMessage((prev) => (prev ? prev + "\n\n" + aiDraft : aiDraft!))
                          setAiDraft(null)
                          dismissAI()
                        }}
                      >
                        Inserir no final
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs text-gray-500 hover:text-gray-700"
                        onClick={() => navigator.clipboard.writeText(aiDraft!)}
                      >
                        <Copy className="h-3 w-3 mr-1" />
                        Copiar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-xs text-danger-500 hover:text-danger-700 hover:bg-danger-50"
                        onClick={() => setAiDraft(null)}
                      >
                        <Trash2 className="h-3 w-3 mr-1" />
                        Descartar
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ===== OPTIONS SECTION — Comunicado only ===== */}
            {isComunicado && (
              <>
                <Separator />
                <div className="space-y-4">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Opções</Label>

                  {/* Allow replies toggle */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      {allowReplies ? (
                        <Unlock className="h-4 w-4 text-success-600" />
                      ) : (
                        <Lock className="h-4 w-4 text-muted-foreground" />
                      )}
                      <div>
                        <p className="text-sm font-medium">Permitir respostas</p>
                        <p className="text-xs text-muted-foreground">
                          {allowReplies
                            ? "Pais podem responder; respostas aparecem em Conversas"
                            : "Somente leitura — respostas desativadas"}
                        </p>
                      </div>
                    </div>
                    <Switch aria-label="Permitir respostas" checked={allowReplies} onCheckedChange={setAllowReplies} />
                  </div>

                  {/* Requires confirmation toggle */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <CheckCheck className={`h-4 w-4 ${requiresConfirmation ? "text-brand-600" : "text-muted-foreground"}`} />
                      <div>
                        <p className="text-sm font-medium">Exigir confirmação</p>
                        <p className="text-xs text-muted-foreground">
                          {requiresConfirmation
                            ? "Pais devem confirmar leitura manualmente"
                            : "Apenas visualização — sem confirmação obrigatória"}
                        </p>
                      </div>
                    </div>
                    <Switch aria-label="Exigir confirmação" checked={requiresConfirmation} onCheckedChange={setRequiresConfirmation} />
                  </div>
                </div>

                <Separator />
                <OpcoesDeInteracao
                  permiteReacoes={permiteReacoes}
                  onPermiteReacoesChange={setPermiteReacoes}
                  pedePresenca={pedePresenca}
                  onPedePresencaChange={setPedePresenca}
                  prazo={prazoDaPresenca}
                  onPrazoChange={setPrazoDaPresenca}
                  erroDoPrazo={erroDoPrazoDaPresenca}
                />
              </>
            )}

            {/* ===== SUMMARY FOOTER ===== */}
            <div className="p-4 bg-gray-50 border rounded-xl space-y-2">
              <p className="text-xs font-medium text-gray-600 flex items-center gap-1.5">
                {isComunicado ? <Megaphone className="h-3.5 w-3.5" /> : <MessageSquare className="h-3.5 w-3.5" />}
                {isComunicado ? "Resumo da publicação" : "Resumo da conversa"}
              </p>
              <ul className="space-y-1.5 text-xs text-muted-foreground">
                {isComunicado ? (
                  <>
                    <li className="flex items-center gap-1.5">
                      <span className="h-1 w-1 rounded-full bg-gray-400 flex-shrink-0" />
                      Responsáveis verão no feed da plataforma {NOME_DO_PRODUTO}
                    </li>
                    {sendViaWhatsApp && (
                      <li className="flex items-center gap-1.5 text-success-600" data-testid="resumo-whatsapp">
                        <span className="h-1 w-1 rounded-full bg-success-500 flex-shrink-0" />
                        {textoDoWhatsapp()}
                      </li>
                    )}
                    {sendViaWhatsApp && textoSemTelefone && (
                      <li className="flex items-center gap-1.5">
                        <span className="h-1 w-1 rounded-full bg-gray-400 flex-shrink-0" />
                        {textoSemTelefone}
                      </li>
                    )}
                    {allowReplies ? (
                      <li className="flex items-center gap-1.5">
                        <span className="h-1 w-1 rounded-full bg-success-500 flex-shrink-0" />
                        Pais podem responder; respostas aparecem em Conversas
                      </li>
                    ) : (
                      <li className="flex items-center gap-1.5">
                        <span className="h-1 w-1 rounded-full bg-gray-400 flex-shrink-0" />
                        Somente leitura
                      </li>
                    )}
                    {requiresConfirmation && (
                      <li className="flex items-center gap-1.5 text-brand-600">
                        <span className="h-1 w-1 rounded-full bg-brand-500 flex-shrink-0" />
                        Pais devem confirmar leitura
                      </li>
                    )}
                    {permiteReacoes && (
                      <li className="flex items-center gap-1.5">
                        <span className="h-1 w-1 rounded-full bg-success-500 flex-shrink-0" />
                        Pais podem reagir ao comunicado
                      </li>
                    )}
                    {pedePresenca && (
                      <li className="flex items-center gap-1.5 text-brand-600">
                        <span className="h-1 w-1 rounded-full bg-brand-500 flex-shrink-0" />
                        Pede confirmação de presença
                        {prazoDaPresenca.data ? ` até ${prazoDaPresenca.data.split("-").reverse().slice(0, 2).join("/")}${prazoDaPresenca.hora ? ` às ${prazoDaPresenca.hora}` : ""}` : ", sem prazo"}
                      </li>
                    )}
                  </>
                ) : (
                  <>
                    <li className="flex items-center gap-1.5">
                      <span className="h-1 w-1 rounded-full bg-brand-400 flex-shrink-0" />
                      {conversaBannerLabel}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span className="h-1 w-1 rounded-full bg-brand-400 flex-shrink-0" />
                      Aparecerá na aba Conversas para você e {effectiveParentIds.length === 1 ? "o responsável" : "os responsáveis"}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span className="h-1 w-1 rounded-full bg-gray-400 flex-shrink-0" />
                      Comunicação exclusiva na plataforma {NOME_DO_PRODUTO}
                    </li>
                    {recipientType === "aluno" && selectedStudent && !sendToAllParents && (
                      <li className="flex items-center gap-1.5">
                        <span className="h-1 w-1 rounded-full bg-highlight-400 flex-shrink-0" />
                        {effectiveParentIds.length} de {selectedStudentData?.parents.length ?? 0} responsáveis selecionados
                      </li>
                    )}
                  </>
                )}
              </ul>
            </div>
          </div>

          {/* ===== PRÉVIAS (coluna lateral): o post no Início dos pais e a mensagem do WhatsApp ===== */}
          {isComunicado && (
            <div className="mt-6 lg:col-span-2 lg:mt-0">
              <div className="sticky top-0 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Como os pais veem no Início</p>
                <CartaoDoPost item={itemDaPrevia()} modo="previa" nivelDoTitulo={3} />
                {sendViaWhatsApp && (
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Preview WhatsApp</p>
                )}
                {sendViaWhatsApp && (
                <div className="bg-[#e5ddd5] rounded-xl p-4">
                  <div className="bg-white rounded-2xl rounded-tl-sm p-4 shadow-md">
                    <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">{getMessagePreview()}</p>
                    <div className="flex items-center justify-end gap-1 text-xs text-gray-500 mt-3">
                      <span>{new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
                      <CheckCheck className="h-4 w-4 text-brand-500" />
                    </div>
                  </div>
                </div>
                )}
                {allowReplies && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <MessagesSquare className="h-3 w-3" />
                    <span>Chat interno será criado para respostas</span>
                  </div>
                )}
                <div className="p-3 rounded-lg bg-gray-50 border">
                  <p className="text-xs font-medium text-muted-foreground mb-1">Destinatários</p>
                  <Badge className="bg-brand-600 text-white">{getRecipientCount()}</Badge>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <SheetFooter className="border-t px-6 py-4">
          <Button
            onClick={handleSubmit}
            disabled={!isFormValid() || isSubmitting}
            className={`w-full gap-2 shadow-lg h-11 text-base font-semibold ${isComunicado
              ? "bg-gradient-to-r from-highlight-600 to-pink-600 hover:from-highlight-700 hover:to-pink-700"
              : "bg-gradient-to-r from-brand-600 to-highlight-600 hover:from-brand-700 hover:to-highlight-700"
              }`}
          >
            {isSubmitting ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                {isComunicado ? "Publicando..." : "Criando..."}
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                {isComunicado ? "Publicar comunicado" : "Iniciar conversa"}
                {isComunicado && sendViaWhatsApp && previa && previa.mensagensWhatsapp > 0 && (
                  <span className="font-normal opacity-90">
                    · {previa.mensagensWhatsapp} {previa.mensagensWhatsapp === 1 ? "mensagem" : "mensagens"} de WhatsApp
                  </span>
                )}
              </>
            )}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
