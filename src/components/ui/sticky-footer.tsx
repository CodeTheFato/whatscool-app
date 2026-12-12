"use client"

import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"

interface StickyFooterProps {
  cancelPath: string
  onSubmit: (e: React.FormEvent) => void
  isSubmitting: boolean
  submitLabel: string
  submittingLabel: string
  disabled?: boolean
  extraLeft?: ReactNode
}

export function StickyFooter({
  cancelPath,
  onSubmit,
  isSubmitting,
  submitLabel,
  submittingLabel,
  disabled,
  extraLeft,
}: StickyFooterProps) {
  const router = useRouter()

  // Fica presa ao pé da tela dentro da coluna do formulário. Antes era `fixed` na largura da janela
  // inteira e cobria o rodapé do menu lateral (item 19 do QA). A bolha do chat sobe enquanto esta
  // barra existe na página (data-sticky-footer, veja ChatWidgetBubble).
  return (
    <div
      data-sticky-footer
      className="sticky bottom-4 z-10 mt-8 rounded-xl border bg-background/95 shadow-lg backdrop-blur supports-[backdrop-filter]:bg-background/80"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        {extraLeft ?? <div />}
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={() => router.push(cancelPath)}
            disabled={disabled ?? isSubmitting}
          >
            Cancelar
          </Button>
          <Button disabled={disabled ?? isSubmitting} onClick={onSubmit}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                {submittingLabel}
              </>
            ) : (
              submitLabel
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
