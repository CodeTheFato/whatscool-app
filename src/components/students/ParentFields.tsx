"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { FieldError, invalidProps } from "@/components/ui/field-error"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const KINSHIP_OPTIONS = [
  "Pai",
  "Mãe",
  "Avô",
  "Avó",
  "Tio(a)",
  "Responsável Legal",
  "Outro",
]

interface ParentFieldsProps {
  prefix: "parent1" | "parent2"
  form: Record<string, string>
  onUpdate: (field: string, value: string) => void
  onUpdatePhone: (field: string, value: string) => void
  onUpdateCPF: (field: string, value: string) => void
  disabled?: boolean
  required?: boolean
  /** Erros por nome de campo (ex.: parent1Email) */
  errors?: Record<string, string | undefined>
}

export function ParentFields({
  prefix,
  form,
  onUpdate,
  onUpdatePhone,
  onUpdateCPF,
  disabled,
  required = false,
  errors = {},
}: ParentFieldsProps) {
  const f = (field: string) => `${prefix}${field.charAt(0).toUpperCase() + field.slice(1)}`
  const erro = (field: string) => errors[f(field)]

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="md:col-span-2 space-y-2">
        <Label htmlFor={f("name")}>
          Nome completo {required && <span className="text-destructive">*</span>}
        </Label>
        <Input
          id={f("name")}
          placeholder="Nome do responsável"
          value={form[f("name")] ?? ""}
          onChange={(e) => onUpdate(f("name"), e.target.value)}
          disabled={disabled}
          {...invalidProps(f("name"), erro("name"))}
        />
        <FieldError id={`${f("name")}-erro`} message={erro("name")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor={f("email")}>
          Email <span className="text-xs font-normal text-muted-foreground">(opcional)</span>
        </Label>
        <Input
          id={f("email")}
          type="email"
          placeholder="email@exemplo.com"
          value={form[f("email")] ?? ""}
          onChange={(e) => onUpdate(f("email"), e.target.value)}
          disabled={disabled}
          {...invalidProps(f("email"), erro("email"))}
        />
        <FieldError id={`${f("email")}-erro`} message={erro("email")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor={f("phone")}>
          Celular (WhatsApp) {required && <span className="text-destructive">*</span>}
        </Label>
        <Input
          id={f("phone")}
          placeholder="(00) 00000-0000"
          value={form[f("phone")] ?? ""}
          onChange={(e) => onUpdatePhone(f("phone"), e.target.value)}
          disabled={disabled}
          {...invalidProps(f("phone"), erro("phone"))}
        />
        <FieldError id={`${f("phone")}-erro`} message={erro("phone")} />
        {!erro("phone") && (
          <p className="text-xs text-muted-foreground">O convite e o código de acesso chegam por aqui.</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor={f("kinship")}>
          Parentesco {required && <span className="text-destructive">*</span>}
        </Label>
        <Select
          value={form[f("kinship")] ?? ""}
          onValueChange={(v) => onUpdate(f("kinship"), v)}
          disabled={disabled}
        >
          <SelectTrigger id={f("kinship")} {...invalidProps(f("kinship"), erro("kinship"))}>
            <SelectValue placeholder="Selecione" />
          </SelectTrigger>
          <SelectContent>
            {KINSHIP_OPTIONS.map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError id={`${f("kinship")}-erro`} message={erro("kinship")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor={f("cpf")}>CPF</Label>
        <Input
          id={f("cpf")}
          placeholder="000.000.000-00"
          value={form[f("cpf")] ?? ""}
          onChange={(e) => onUpdateCPF(f("cpf"), e.target.value)}
          disabled={disabled}
        />
      </div>
    </div>
  )
}
