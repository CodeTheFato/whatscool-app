// Mensagem de erro abaixo de um campo de formulário. O campo aponta para ela com aria-describedby.
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  )
}

/** Atributos de acessibilidade de um campo com erro (o id da mensagem é `${campo}-erro`). */
export function invalidProps(campo: string, message?: string) {
  return message ? { "aria-invalid": true, "aria-describedby": `${campo}-erro` } : {}
}
