import { NOME_DO_PRODUTO } from "@/lib/marca"
import Link from "next/link"

export default function PublicoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <Link href="/" className="text-lg font-bold text-primary">{NOME_DO_PRODUTO}</Link>
          <Link href="/login" className="text-sm text-muted-foreground hover:text-foreground">Entrar</Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-6 py-10">
        <article className="space-y-4 text-[15px] leading-relaxed text-slate-700 [&_h1]:mb-2 [&_h1]:text-3xl [&_h1]:font-bold [&_h1]:text-slate-900 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-slate-900 [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </article>
      </main>
    </div>
  )
}
