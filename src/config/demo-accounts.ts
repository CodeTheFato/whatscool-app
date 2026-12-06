// Contas criadas por prisma/seed.ts (admin) e prisma/seed-demo.ts (as demais), para entrar com um clique
// na tela de login durante os testes.
//
// Só a página de login (componente de servidor) importa este arquivo, e só passa a lista para o navegador
// em desenvolvimento ou com DEMO_LOGIN=true. O repositório é público e admin123 é a senha do seed, que
// pode existir em produção: num build de produção sem DEMO_LOGIN, as senhas não chegam ao navegador.

export interface ContaDeDemonstracao {
  grupo: "Plataforma e escola" | "Professores" | "Responsáveis"
  nome: string
  papel: string
  detalhe: string
  email: string
  senha: string
}

const SENHA_DEMO = "demo123"

const CONTAS: ContaDeDemonstracao[] = [
  { grupo: "Plataforma e escola", nome: "Administrador", papel: "Admin da plataforma", detalhe: "Escolas e contas de acesso", email: "admin@whatschool.com.br", senha: "admin123" },
  { grupo: "Plataforma e escola", nome: "Ana Souza", papel: "Secretaria", detalhe: "Cadastros e comunicados da escola", email: "secretaria@demo.whatschool.com", senha: SENHA_DEMO },
  { grupo: "Professores", nome: "Carla Mendes", papel: "Professora", detalhe: "Infantil 5 e 1º ano A (Português)", email: "professora@demo.whatschool.com", senha: SENHA_DEMO },
  { grupo: "Professores", nome: "Rafael Lima", papel: "Professor", detalhe: "Matemática no 1º ano A e no 2º ano B", email: "rafael@demo.whatschool.com", senha: SENHA_DEMO },
  { grupo: "Professores", nome: "Juliana Rocha", papel: "Professora", detalhe: "Ciências no 2º ano B", email: "juliana@demo.whatschool.com", senha: SENHA_DEMO },
  { grupo: "Responsáveis", nome: "Marcos Oliveira", papel: "Pai", detalhe: "Lucas (1º ano A) e Sofia (2º ano B)", email: "pai@demo.whatschool.com", senha: SENHA_DEMO },
  { grupo: "Responsáveis", nome: "Bruno Costa", papel: "Pai", detalhe: "Laura (1º ano A)", email: "bruno@demo.whatschool.com", senha: SENHA_DEMO },
  { grupo: "Responsáveis", nome: "Patrícia Almeida", papel: "Mãe", detalhe: "Gabriel (2º ano B), com cobrança individual", email: "patricia@demo.whatschool.com", senha: SENHA_DEMO },
  { grupo: "Responsáveis", nome: "Aline Martins", papel: "Mãe", detalhe: "Davi (Infantil 5)", email: "aline@demo.whatschool.com", senha: SENHA_DEMO },
]

/** A lista para a tela de login, ou null quando ela não deve aparecer. DEMO_LOGIN=false esconde também em desenvolvimento. */
export function contasDeDemonstracao(): ContaDeDemonstracao[] | null {
  const flag = process.env.DEMO_LOGIN
  if (flag === "false") return null
  if (flag === "true" || process.env.NODE_ENV === "development") return CONTAS
  return null
}
