// Lista de confirmação de presença em CSV, do jeito que o Excel em português abre direto:
// UTF-8 com BOM (acentos certos), ponto e vírgula como separador e quebras de linha CRLF.
import { FUSO_DO_FEED } from "./regras"
import type { RespostaDePresenca, ResumoDePresenca } from "./tipos"

const BOM = "﻿"
const SEPARADOR = ";"
const QUEBRA = "\r\n"

/**
 * Uma célula. Texto com ; aspas ou quebra de linha vai entre aspas (aspas dobradas). Texto que
 * começa com = + - @ ganha um apóstrofo na frente, para o Excel não tratar como fórmula.
 */
export function celulaCsv(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return ""
  if (typeof valor === "number") return String(valor)
  let texto = valor
  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`
  if (/[;"\r\n]/.test(texto) || texto !== texto.trim()) return `"${texto.replace(/"/g, '""')}"`
  return texto
}

export function montarCsv(cabecalho: string[], linhas: Array<Array<string | number | null | undefined>>): string {
  return BOM + [cabecalho, ...linhas].map((linha) => linha.map(celulaCsv).join(SEPARADOR)).join(QUEBRA) + QUEBRA
}

const ROTULO: Record<RespostaDePresenca, string> = { VOU: "Vai", NAO_VOU: "Não vai" }

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO_DO_FEED,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
})

/** "05/01/2027 14:30" no horário de Brasília */
export function dataHoraCsv(iso: string | null): string {
  return iso ? dataHora.format(new Date(iso)).replace(",", "") : ""
}

export const CABECALHO_DA_PRESENCA = ["Turma", "Aluno", "Resposta", "Pessoas", "Respondido por", "Respondido em"]

export function csvDaPresenca(resumo: ResumoDePresenca): string {
  return montarCsv(
    CABECALHO_DA_PRESENCA,
    resumo.alunos.map((a) => [
      a.turma,
      a.aluno,
      a.resposta ? ROTULO[a.resposta] : "Sem resposta",
      a.pessoas,
      a.respondidoPor,
      dataHoraCsv(a.respondidoEm),
    ]),
  )
}

/** Nome do arquivo: "presenca-festa-junina.csv" (sem acentos, para qualquer sistema). */
export function nomeDoArquivo(titulo: string): string {
  const base = titulo
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "")
  return `presenca${base ? `-${base}` : ""}.csv`
}
