import "dotenv/config"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"

const connectionString = `${process.env.DATABASE_URL}`
const adapter = new PrismaPg({ connectionString })
const prisma = new PrismaClient({ adapter })

// O e-mail e a senha padrão do admin estão neste repositório, que é público. Num banco que não
// é local (Supabase), o admin precisa vir de SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD.
const BANCO_LOCAL = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(connectionString)
const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@whatschool.com.br"
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "admin123"

function conferirCredenciaisDoAdmin() {
  if (BANCO_LOCAL) return
  if (!process.env.SEED_ADMIN_EMAIL || !process.env.SEED_ADMIN_PASSWORD) {
    throw new Error("Banco remoto: defina SEED_ADMIN_EMAIL e SEED_ADMIN_PASSWORD. O admin padrão é público.")
  }
  if (ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD === "admin123") {
    throw new Error("Banco remoto: SEED_ADMIN_PASSWORD precisa ter pelo menos 12 caracteres.")
  }
}

async function main() {
  conferirCredenciaisDoAdmin()
  console.log("🌱 Iniciando seed...")

  // Criar escola básica
  const school = await prisma.school.upsert({
    where: { id: "seed-school-1" },
    update: {},
    create: {
      id: "seed-school-1",
      name: "Whatscool",
      city: "São Paulo",
      state: "SP",
      phone: "(11) 0000-0000",
      email: "admin@whatschool.com.br",
      timezone: "America/Sao_Paulo",
      // Escola da plataforma: sem implantação (os avisos já podem sair pelo WhatsApp)
      onboardedAt: new Date(),
    },
  })

  console.log(`✅ Escola criada: ${school.name}`)

  // Criar usuário admin
  const hashedPassword = await bcrypt.hash(ADMIN_PASSWORD, 10)

  const admin = await prisma.user.upsert({
    where: {
      email_schoolId: {
        email: ADMIN_EMAIL,
        schoolId: school.id,
      },
    },
    update: {},
    create: {
      name: "Administrador",
      email: ADMIN_EMAIL,
      password: hashedPassword,
      role: "ADMIN",
      schoolId: school.id,
      isActive: true,
    },
  })

  console.log(`✅ Usuário admin criado: ${admin.email}`)

  console.log("\n🎉 Seed concluído!")
  console.log("\n📝 Credenciais de acesso:")
  console.log(`   Email: ${ADMIN_EMAIL}`)
  // A senha só aparece quando é a padrão de desenvolvimento.
  console.log(`   Senha: ${process.env.SEED_ADMIN_PASSWORD ? "(a de SEED_ADMIN_PASSWORD)" : ADMIN_PASSWORD}`)
}

main()
  .catch((e) => {
    console.error("❌ Erro ao executar seed:", e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
