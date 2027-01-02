"use client"

import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import * as z from "zod"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"

// O admin da plataforma cria a conta da secretaria de cada escola ou de outro admin (item 11 do QA).
// Professores, alunos e responsáveis são cadastrados pela secretaria.
const userSchema = z
  .object({
    name: z.string().min(3, "Nome deve ter no mínimo 3 caracteres"),
    email: z.string().email("Email inválido"),
    role: z.enum(["SECRETARY", "ADMIN"], { message: "Selecione o tipo de acesso" }),
    schoolId: z.string().optional(),
    phone: z.string().optional(),
  })
  .refine((dados) => dados.role !== "SECRETARY" || Boolean(dados.schoolId), {
    message: "Escolha a escola",
    path: ["schoolId"],
  })

interface Escola {
  id: string
  name: string
}

type UserFormValues = z.infer<typeof userSchema>

interface AddUserModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onUserAdded: () => void
}

export function AddUserModal({ open, onOpenChange, onUserAdded }: AddUserModalProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [escolas, setEscolas] = useState<Escola[]>([])

  useEffect(() => {
    if (!open) return
    fetch("/api/schools?limit=100")
      .then((resposta) => (resposta.ok ? resposta.json() : { schools: [] }))
      .then((dados) => setEscolas(dados.schools ?? []))
      .catch(() => setEscolas([]))
  }, [open])

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    setValue,
    watch,
  } = useForm<UserFormValues>({
    resolver: zodResolver(userSchema),
    defaultValues: { role: "SECRETARY" },
  })

  const roleValue = watch("role")
  const schoolValue = watch("schoolId")

  const onSubmit = async (data: UserFormValues) => {
    try {
      setIsLoading(true)

      const response = await fetch("/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      })

      if (!response.ok) {
        const error = await response.json()
        throw new Error(error.error || "Erro ao criar usuário")
      }

      const criado = await response.json().catch(() => null)
      const convite = criado?.data?.convite ?? criado?.convite
      if (convite?.enviado) {
        toast.success("Conta criada", { description: "O convite para criar a senha foi enviado por e-mail." })
      } else {
        toast.warning("Conta criada, mas o convite não saiu", {
          description: convite?.erro ?? "Reenvie o convite pela lista de usuários.",
        })
      }

      reset()
      onUserAdded()
    } catch (error) {
      console.error("Error creating user:", error)
      toast.error(error instanceof Error ? error.message : "Erro ao criar usuário")
    } finally {
      setIsLoading(false)
    }
  }

  const handleClose = () => {
    if (!isLoading) {
      reset()
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Adicionar acesso</DialogTitle>
          <DialogDescription>
            Crie a conta da secretaria de uma escola ou de outro admin da plataforma.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 mt-4">
          {/* Nome */}
          <div className="space-y-2">
            <Label htmlFor="name">
              Nome Completo <span className="text-danger-500">*</span>
            </Label>
            <Input
              id="name"
              placeholder="Ex: João da Silva"
              {...register("name")}
              disabled={isLoading}
              className={errors.name ? "border-danger-500" : ""}
            />
            {errors.name && <p className="text-sm text-danger-500">{errors.name.message}</p>}
          </div>

          {/* Email */}
          <div className="space-y-2">
            <Label htmlFor="email">
              Email <span className="text-danger-500">*</span>
            </Label>
            <Input
              id="email"
              type="email"
              placeholder="Ex: joao@email.com"
              {...register("email")}
              disabled={isLoading}
              className={errors.email ? "border-danger-500" : ""}
            />
            {errors.email && <p className="text-sm text-danger-500">{errors.email.message}</p>}
          </div>

          {/* Tipo de Usuário */}
          <div className="space-y-2">
            <Label htmlFor="role">
              Tipo de acesso <span className="text-danger-500">*</span>
            </Label>
            <Select
              value={roleValue}
              onValueChange={(value) => setValue("role", value as UserFormValues["role"])}
              disabled={isLoading}
            >
              <SelectTrigger id="role" aria-label="Tipo de acesso" className={errors.role ? "border-danger-500" : ""}>
                <SelectValue placeholder="Selecione o tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="SECRETARY">Secretaria da escola</SelectItem>
                <SelectItem value="ADMIN">Admin da plataforma</SelectItem>
              </SelectContent>
            </Select>
            {errors.role && <p className="text-sm text-danger-500">{errors.role.message}</p>}
          </div>

          {/* Escola (só para a secretaria) */}
          {roleValue === "SECRETARY" && (
            <div className="space-y-2">
              <Label htmlFor="schoolId">
                Escola <span className="text-danger-500">*</span>
              </Label>
              <Select
                value={schoolValue}
                onValueChange={(value) => setValue("schoolId", value, { shouldValidate: true })}
                disabled={isLoading}
              >
                <SelectTrigger id="schoolId" aria-label="Escola" className={errors.schoolId ? "border-danger-500" : ""}>
                  <SelectValue placeholder="Selecione a escola" />
                </SelectTrigger>
                <SelectContent>
                  {escolas.map((escola) => (
                    <SelectItem key={escola.id} value={escola.id}>
                      {escola.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.schoolId && <p className="text-sm text-danger-500">{errors.schoolId.message}</p>}
            </div>
          )}

          {/* Telefone */}
          <div className="space-y-2">
            <Label htmlFor="phone">Telefone</Label>
            <Input
              id="phone"
              placeholder="Ex: (11) 99999-9999"
              {...register("phone")}
              disabled={isLoading}
              className={errors.phone ? "border-danger-500" : ""}
            />
            {errors.phone && <p className="text-sm text-danger-500">{errors.phone.message}</p>}
          </div>

          {/* Info */}
          <div className="bg-brand-50 dark:bg-brand-950 p-3 rounded-lg">
            <p className="text-sm text-brand-900 dark:text-brand-200">
              <strong>Nota:</strong> a pessoa recebe um convite por e-mail (e pelo WhatsApp, se tiver celular) para
              criar a senha. O link vale por 7 dias.
            </p>
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-3 pt-4">
            <Button type="button" variant="outline" onClick={handleClose} disabled={isLoading}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Criar acesso
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
