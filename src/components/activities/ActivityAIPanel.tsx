"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sparkles, Loader2, Wand2, X, AlertTriangle } from "lucide-react"

interface ActivityAIPanelProps {
  subjectName: string
  gradeName: string
  onGenerated: (result: { title: string; description: string }) => void
  onClose: () => void
}

export default function ActivityAIPanel({
  subjectName,
  gradeName,
  onGenerated,
  onClose,
}: ActivityAIPanelProps) {
  const [topic, setTopic] = useState("")
  const [difficulty, setDifficulty] = useState("MEDIUM")
  const [format, setFormat] = useState("EXERCISES")
  const [isGenerating, setIsGenerating] = useState(false)
  const [error, setError] = useState("")
  // null enquanto confere; false quando o servidor não tem a chave da IA (item 15 do QA)
  const [disponivel, setDisponivel] = useState<boolean | null>(null)
  // Cota de IA da escola: IA desligada, cota do mês esgotada ou limite do dia (bloqueio), ou quase no fim (aviso)
  const [cota, setCota] = useState<{ bloqueio: string | null; aviso: string | null } | null>(null)

  useEffect(() => {
    let ativo = true
    fetch("/api/activities/ai/generate")
      .then((res) => (res.ok ? res.json() : { disponivel: false }))
      .then((data) => {
        if (!ativo) return
        setDisponivel(Boolean(data.disponivel))
        if (data.cota) setCota(data.cota)
      })
      .catch(() => ativo && setDisponivel(false))
    return () => {
      ativo = false
    }
  }, [])

  const handleGenerate = async () => {
    if (!topic.trim() || topic.trim().length < 5) {
      setError("Descreva o tema com pelo menos 5 caracteres")
      return
    }

    setIsGenerating(true)
    setError("")

    try {
      const response = await fetch("/api/activities/ai/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: subjectName,
          grade: gradeName,
          topic: topic.trim(),
          difficulty,
          format,
        }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || "Erro ao gerar conteúdo")
      }

      const result = await response.json()
      onGenerated(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar conteúdo com IA")
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <Card className="border-2 border-highlight-200 bg-gradient-to-br from-highlight-50 to-highlight-50">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-semibold flex items-center gap-2 text-highlight-700">
            <Sparkles className="h-4 w-4" />
            Gerar com IA
          </CardTitle>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-7 w-7 p-0" aria-label="Fechar geração com IA">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {disponivel === false && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>A geração de lição com IA não está configurada neste ambiente. Você pode escrever a lição normalmente abaixo.</p>
          </div>
        )}
        {disponivel === true && cota?.bloqueio && (
          <div role="status" className="flex items-start gap-2 rounded-lg border border-warning-200 bg-warning-50 p-3 text-xs text-warning-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{cota.bloqueio} Você pode escrever a lição normalmente abaixo.</p>
          </div>
        )}
        <div>
          <Label className="text-xs text-highlight-600">
            Descreva o tema da lição de casa
          </Label>
          <Input
            placeholder="Ex: Frações com denominadores diferentes, soma e subtração"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value)
              setError("")
            }}
            className="mt-1 bg-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label className="text-xs text-highlight-600">Dificuldade</Label>
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger className="mt-1 bg-white h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="EASY">Fácil</SelectItem>
                <SelectItem value="MEDIUM">Médio</SelectItem>
                <SelectItem value="HARD">Difícil</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs text-highlight-600">Formato</Label>
            <Select value={format} onValueChange={setFormat}>
              <SelectTrigger className="mt-1 bg-white h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="EXERCISES">Exercícios</SelectItem>
                <SelectItem value="TEXT">Produção de Texto</SelectItem>
                <SelectItem value="RESEARCH">Pesquisa</SelectItem>
                <SelectItem value="PROJECT">Projeto</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {error && <p className="text-xs text-danger-500">{error}</p>}

        <Button
          onClick={handleGenerate}
          disabled={isGenerating || !topic.trim() || disponivel !== true || Boolean(cota?.bloqueio)}
          className="w-full gap-2 bg-gradient-to-r from-highlight-600 to-highlight-600 hover:from-highlight-700 hover:to-highlight-700"
        >
          {isGenerating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Gerando...
            </>
          ) : (
            <>
              <Wand2 className="h-4 w-4" />
              Gerar Lição de Casa
            </>
          )}
        </Button>

        {!cota?.bloqueio && cota?.aviso && <p className="text-xs text-warning-700 text-center">{cota.aviso}</p>}

        <p className="text-[10px] text-highlight-400 text-center">
          Disciplina: {subjectName || "Não selecionada"} | Série: {gradeName || "Não selecionada"}
        </p>
      </CardContent>
    </Card>
  )
}
