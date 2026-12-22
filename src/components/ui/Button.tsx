import clsx from 'clsx'
import { Loader2 } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
  full?: boolean
}

const variants: Record<Variant, string> = {
  primary:   'bg-brand text-on-brand hover:opacity-90 active:opacity-80',
  accent:    'bg-accent text-on-accent hover:opacity-90 active:opacity-80',
  secondary: 'border border-line bg-surface text-ink hover:bg-tile active:bg-line/50',
  ghost:     'text-ink hover:bg-ink/[0.06] active:bg-ink/10',
  danger:    'bg-pole text-white hover:opacity-90 active:opacity-80',
}

const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm rounded-lg',
  md: 'h-11 px-4 text-[15px] rounded-xl',
  lg: 'h-12 px-5 text-base rounded-xl',
}

export function Button({ variant = 'primary', size = 'md', loading, icon, full, className, children, disabled, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 font-semibold transition-all duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100',
        variants[variant], sizes[size], full && 'w-full', className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
}
