// Monta o post como o responsável vai ver no Início, a partir do que a escola está escrevendo
// na tela de novo comunicado. O cartão usa isso no modo "previa", sem chamar a API.
import type { ItemDoFeed } from "@/lib/feed/tipos"

const CATEGORIAS: Record<string, string> = {
  comunicados: "COMUNICADOS",
  boletos: "BOLETOS",
  "atraso-boletos": "ATRASO_BOLETOS",
  avisos: "AVISOS",
}

export interface DadosDaPrevia {
  autor: string
  papel: "ADMIN" | "SECRETARY" | "TEACHER"
  titulo: string
  texto: string
  categoria: string
  // Para quem: turma escolhida, aluno escolhido (com a turma dele) ou a escola toda
  turma: { id: string; nome: string } | null
  aluno: { id: string; nome: string } | null
  pedeCiente: boolean
  permiteResposta: boolean
  permiteReacoes: boolean
  pedePresenca: boolean
  // O que vai para a API: ISO ou "AAAA-MM-DD" (vale até 23:59 em São Paulo)
  prazoDaPresenca: string | null
  agora: Date
}

const SO_O_DIA = /^\d{4}-\d{2}-\d{2}$/

// Só o dia vale até 23:59:59 em São Paulo (sem horário de verão desde 2019). Data inválida: sem prazo.
function instanteDoPrazo(prazo: string | null): string | null {
  if (!prazo) return null
  const instante = new Date(SO_O_DIA.test(prazo) ? `${prazo}T23:59:59-03:00` : prazo)
  return Number.isNaN(instante.getTime()) ? null : instante.toISOString()
}

export function previaDoCartao(dados: DadosDaPrevia): ItemDoFeed {
  const prazo = instanteDoPrazo(dados.prazoDaPresenca)
  const aluno = dados.aluno ?? { id: "previa", nome: "Seu filho" }
  return {
    chave: "comunicado:previa",
    origem: "comunicado",
    tipo: "COMUNICADO",
    id: "previa",
    titulo: dados.titulo.trim() || "Título do comunicado",
    texto: dados.texto.trim() || "O texto do comunicado aparece aqui.",
    publicadoEm: dados.agora.toISOString(),
    autor: { nome: dados.autor || "Escola", papel: dados.papel },
    turma: dados.turma,
    filhos: dados.aluno ? [dados.aluno] : [],
    categoria: CATEGORIAS[dados.categoria] ?? "COMUNICADOS",
    materia: null,
    data: null,
    lido: false,
    pedeCiente: dados.pedeCiente,
    cienteEm: null,
    permiteResposta: dados.permiteResposta,
    reacoes: { permitidas: dados.permiteReacoes, total: 0, contagem: {}, minha: null },
    presenca: dados.pedePresenca
      ? { prazo, encerrada: false, respostas: [{ studentId: aluno.id, aluno: aluno.nome, resposta: null, pessoas: 0 }] }
      : null,
  }
}
