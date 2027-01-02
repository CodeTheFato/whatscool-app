import { NOME_DO_PRODUTO } from "@/lib/marca"
import { Body, Container, Head, Hr, Html, Preview, Section, Text } from "@react-email/components"
import type { ReactNode } from "react"

// Moldura comum dos e-mails do Whatscool: nome do produto, conteúdo e rodapé.
export function Layout({ previa, children, rodape }: { previa: string; children: ReactNode; rodape?: string }) {
  return (
    <Html lang="pt-BR">
      <Head />
      <Preview>{previa}</Preview>
      <Body style={{ backgroundColor: "#f4f5f7", fontFamily: "Arial, Helvetica, sans-serif", margin: 0, padding: "24px 0" }}>
        <Container style={{ backgroundColor: "#ffffff", borderRadius: 12, maxWidth: 520, padding: "32px 32px 24px" }}>
          <Text style={{ color: "#2563eb", fontSize: 20, fontWeight: 700, margin: "0 0 24px" }}>{NOME_DO_PRODUTO}</Text>
          <Section>{children}</Section>
          <Hr style={{ borderColor: "#e5e7eb", margin: "28px 0 16px" }} />
          <Text style={{ color: "#6b7280", fontSize: 12, lineHeight: "18px", margin: 0 }}>
            {rodape ?? `Você recebeu este e-mail porque uma escola cadastrou este endereço no ${NOME_DO_PRODUTO}.`}
          </Text>
        </Container>
      </Body>
    </Html>
  )
}

export const estilos = {
  titulo: { color: "#111827", fontSize: 22, fontWeight: 700, lineHeight: "30px", margin: "0 0 12px" },
  texto: { color: "#374151", fontSize: 15, lineHeight: "24px", margin: "0 0 16px" },
  botao: {
    backgroundColor: "#2563eb",
    borderRadius: 8,
    color: "#ffffff",
    display: "inline-block",
    fontSize: 15,
    fontWeight: 600,
    padding: "12px 22px",
    textDecoration: "none",
  },
  pequeno: { color: "#6b7280", fontSize: 13, lineHeight: "20px", margin: "16px 0 0" },
  codigo: { color: "#111827", fontSize: 32, fontWeight: 700, letterSpacing: 6, margin: "8px 0 16px" },
} as const
