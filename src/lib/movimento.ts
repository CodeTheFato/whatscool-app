// Convenção de movimento das telas (pacote `motion`, import de "motion/react").
//
// Regras:
// - Anime só transform (x, y, scale) e opacity: nada de altura, largura ou margem. Não empurra o
//   layout (sem "layout shift") e roda liso em celular simples.
// - Toda tela animada fica dentro de <MotionConfig reducedMotion="user"> (ProvedorDeMovimento em
//   src/components/feed): com "reduzir movimento" ligado no sistema, os deslocamentos somem e só a
//   opacidade continua.
// - Movimento confirma o que a pessoa fez (toque, reação, resposta salva) ou mostra o que chegou.
//   Nunca atrasa uma leitura: durações curtas, nada acima de LENTA.
// - Conteúdo que já vem pronto do servidor entra com animação de CSS (ENTRADA_CSS), que roda antes
//   do JavaScript carregar; com o `initial` do Motion ele ficaria invisível até a hidratação.
import type { CSSProperties } from "react"
import type { Transition, Variants } from "motion/react"

/** Durações em segundos */
export const DURACAO = {
  /** Retorno de toque, troca de ícone */
  instantanea: 0.12,
  /** Contadores, aparecer e sumir de detalhes */
  rapida: 0.18,
  /** Entrada de cartões e blocos */
  base: 0.28,
  /** O máximo: destaque de um post, entrada da primeira página */
  lenta: 0.45,
} as const

/** Curvas (cubic-bezier) */
export const CURVA = {
  /** Entra rápido e assenta devagar: para o que aparece */
  saida: [0.22, 1, 0.36, 1],
  /** Começa devagar e acelera: para o que sai da tela */
  entrada: [0.55, 0, 1, 0.45],
  /** Ida e volta (destaques) */
  padrao: [0.4, 0, 0.2, 1],
} as const satisfies Record<string, [number, number, number, number]>

/** Molas: respondem ao toque sem parecer mecânicas */
export const MOLA = {
  /** Painéis, mudanças de estado (presença, ciente) */
  suave: { type: "spring", stiffness: 380, damping: 34, mass: 0.9 },
  /** O "pop" da reação */
  viva: { type: "spring", stiffness: 700, damping: 18, mass: 0.7 },
  /** Retorno do botão pressionado */
  firme: { type: "spring", stiffness: 900, damping: 40 },
} as const satisfies Record<string, Transition>

/** Escala do botão enquanto está pressionado (whileTap) */
export const ESCALA_AO_TOCAR = 0.96

/** Intervalo entre um cartão e o seguinte na primeira carga; só os primeiros entram em cascata */
export const ESCALONAMENTO = 0.06
export const MAXIMO_ESCALONADOS = 5

/** Atraso de entrada do item `indice` na primeira carga (em segundos) */
export function atrasoEscalonado(indice: number): number {
  return Math.min(Math.max(indice, 0), MAXIMO_ESCALONADOS) * ESCALONAMENTO
}

/** Cartão que chega depois (rolagem contínua, novos posts): sobe um pouco e aparece */
export const ENTRADA_DO_CARTAO: Variants = {
  oculto: { opacity: 0, y: 14 },
  visivel: { opacity: 1, y: 0, transition: { duration: DURACAO.base, ease: CURVA.saida } },
}

/** Detalhe que aparece no lugar de outro (troca de estado no mesmo espaço) */
export const TROCA: Variants = {
  oculto: { opacity: 0, y: 6 },
  visivel: { opacity: 1, y: 0, transition: { duration: DURACAO.rapida, ease: CURVA.saida } },
  saindo: { opacity: 0, y: -6, transition: { duration: DURACAO.instantanea, ease: CURVA.entrada } },
}

/**
 * Entrada em CSS (tw-animate-css) para o que vem pronto do servidor. `motion-safe:` tira o
 * deslocamento de quem pediu menos movimento. Use com `estiloDaEntradaCss(indice)`.
 */
export const ENTRADA_CSS = "animate-in fade-in-0 motion-safe:slide-in-from-bottom-3 [animation-fill-mode:both]"

export function estiloDaEntradaCss(indice: number): CSSProperties {
  return {
    animationDuration: `${DURACAO.lenta}s`,
    animationDelay: `${atrasoEscalonado(indice)}s`,
    animationTimingFunction: `cubic-bezier(${CURVA.saida.join(",")})`,
  }
}
