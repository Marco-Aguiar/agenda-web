import { useQuery } from '@tanstack/react-query'
import { publicApi } from '../../api/public'
import type { LegalDocument, LegalInfo } from '../../api/types'
import { Badge } from '../../components/ui/Badge'
import { dayMonthYear } from '../../lib/time'

/** Termos, política e textos de consentimento vigentes. Rota pública, serve ao painel e ao link. */
export function useLegal() {
  return useQuery({ queryKey: ['legal'], queryFn: publicApi.legal, retry: false, staleTime: 5 * 60_000 })
}

/** A API marca texto ainda sem revisão jurídica pela própria versão ("rascunho-1"). */
const isDraft = (version: string) => /rascunho|draft/i.test(version)

// shortcut: só títulos (#), citação (>) e parágrafos, que é o que os textos da API usam; se vierem listas ou links, trocar por uma biblioteca de Markdown.
function Markdown({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((raw, i) => {
        const line = raw.trim()
        if (!line) return null
        const heading = /^#+\s+(.*)$/.exec(line)
        return heading
          ? <h3 key={i} className="mt-3 font-bold first:mt-0">{heading[1]}</h3>
          : <p key={i} className="mt-1 leading-relaxed">{line.replace(/^>\s*/, '')}</p>
      })}
    </>
  )
}

function Doc({ title, doc, open }: { title: string; doc: LegalDocument; open?: boolean }) {
  return (
    <details open={open} className="rounded-xl border border-line bg-surface">
      <summary className="flex cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3 font-semibold">
        {title}
        {isDraft(doc.version) && <Badge tone="warn">Rascunho</Badge>}
        <span className="w-full text-sm font-normal text-muted">Versão {doc.version}, em vigor desde {dayMonthYear(doc.effectiveDate)}</span>
      </summary>
      <div className={open ? 'border-t border-line px-4 py-3 text-sm' : 'max-h-72 overflow-y-auto border-t border-line px-4 py-3 text-sm'}>
        {doc.url
          ? <a href={doc.url} target="_blank" rel="noreferrer" className="font-semibold underline">Abrir {title.toLowerCase()} em outra aba</a>
          : <Markdown text={doc.text ?? ''} />}
      </div>
    </details>
  )
}

/** Os dois documentos como vieram da API, com versão e data. `open` mostra o texto já aberto. */
export function LegalDocs({ legal, open }: { legal: LegalInfo; open?: boolean }) {
  return (
    <div className="flex flex-col gap-2">
      <Doc title="Termos de uso" doc={legal.terms} open={open} />
      <Doc title="Política de privacidade" doc={legal.privacy} open={open} />
    </div>
  )
}
