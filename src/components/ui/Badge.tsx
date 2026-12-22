import clsx from 'clsx'
import type { ReactNode } from 'react'

export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'info'

const tones: Record<Tone, string> = {
  neutral: 'bg-ink/8 text-ink',
  good: 'bg-tonic-soft text-tonic',
  warn: 'bg-brass-soft text-[#7a5d12]',
  bad: 'bg-pole-soft text-pole',
  info: 'bg-[#e6ecf7] text-[#24407a]',
}

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', tones[tone])}>{children}</span>
}
