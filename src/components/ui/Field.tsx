import clsx from 'clsx'
import { forwardRef, useId } from 'react'
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'

interface FieldProps {
  label: string
  hint?: string
  error?: string | null
  children: (id: string, describedBy: string | undefined) => ReactNode
  className?: string
}

/** Rótulo, ajuda e erro ligados ao campo por acessibilidade. */
export function Field({ label, hint, error, children, className }: FieldProps) {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink/80">{label}</label>
      {children(id, describedBy)}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-pole">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted">{hint}</p>
      ) : null}
    </div>
  )
}

const control = 'h-11 w-full rounded-xl border border-line bg-surface px-3.5 text-[15px] text-ink placeholder:text-muted/50 transition-colors duration-150 focus:outline-none focus:border-brand focus:ring-2 focus:ring-brand/[0.08] disabled:bg-tile disabled:text-muted disabled:cursor-not-allowed'

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string
  hint?: string
  error?: string | null
  wrapperClassName?: string
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, hint, error, className, wrapperClassName, ...rest }, ref,
) {
  return (
    <Field label={label} hint={hint} error={error} className={wrapperClassName}>
      {(id, describedBy) => (
        <input ref={ref} id={id} aria-describedby={describedBy} aria-invalid={!!error} className={clsx(control, error && 'border-pole', className)} {...rest} />
      )}
    </Field>
  )
})

interface SelectFieldProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> {
  label: string
  hint?: string
  error?: string | null
  wrapperClassName?: string
}

export function SelectField({ label, hint, error, className, wrapperClassName, children, ...rest }: SelectFieldProps) {
  return (
    <Field label={label} hint={hint} error={error} className={wrapperClassName}>
      {(id, describedBy) => (
        <select id={id} aria-describedby={describedBy} className={clsx(control, 'pr-8', className)} {...rest}>{children}</select>
      )}
    </Field>
  )
}

interface TextAreaFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  label: string
  hint?: string
  error?: string | null
}

export function TextAreaField({ label, hint, error, className, ...rest }: TextAreaFieldProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, describedBy) => (
        <textarea id={id} aria-describedby={describedBy} className={clsx(control, 'h-24 py-2', className)} {...rest} />
      )}
    </Field>
  )
}

interface CheckFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'type'> {
  label: ReactNode
  hint?: string
  error?: string | null
}

/** Caixa de seleção com rótulo longo (consentimentos, aceite), alvo de toque grande. */
export function CheckField({ label, hint, error, ...rest }: CheckFieldProps) {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3 py-1 text-[15px] leading-snug">
        <input id={id} type="checkbox" aria-describedby={describedBy} aria-invalid={!!error} className="mt-0.5 size-5 shrink-0" {...rest} />
        <span>{label}</span>
      </label>
      {error ? <p id={`${id}-error`} className="pl-8 text-sm text-pole">{error}</p>
        : hint ? <p id={`${id}-hint`} className="pl-8 text-sm text-muted">{hint}</p> : null}
    </div>
  )
}
