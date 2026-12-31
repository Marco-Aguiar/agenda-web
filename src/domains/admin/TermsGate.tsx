import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { ApiError } from '../../api/client'
import { legalApi } from '../../api/staff'
import type { LegalAcceptance } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { CheckField } from '../../components/ui/Field'
import { ErrorNote, Spinner } from '../../components/ui/feedback'
import { LegalDocs, useLegal } from '../legal/LegalDocs'

/** Tela que o dono vê enquanto não aceita a versão vigente dos termos e da política. */
export function TermsGate({ onAccepted, onLogout }: { onAccepted: (acceptance: LegalAcceptance) => void; onLogout: () => void }) {
  const legal = useLegal()
  const [agreed, setAgreed] = useState(false)
  const accept = useMutation({
    mutationFn: () => legalApi.accept(legal.data!.terms.version, legal.data!.privacy.version),
    onSuccess: onAccepted,
    // 409: a versão mudou com a tela aberta. Mostra a nova e pede o aceite de novo.
    onError: (e) => { if (e instanceof ApiError && e.status === 409) { setAgreed(false); void legal.refetch() } },
  })

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-5 py-8">
      <h1 className="text-2xl font-extrabold">Termos de uso e privacidade</h1>
      <p className="text-[15px] text-muted">Para continuar usando o painel, leia e aceite a versão atual dos dois documentos. Sua equipe continua trabalhando normalmente enquanto isso.</p>
      {legal.isPending && <Spinner />}
      {legal.isError && <ErrorNote error={legal.error} onRetry={() => legal.refetch()} />}
      {legal.data && (
        <>
          <LegalDocs legal={legal.data} />
          <CheckField label="Li e aceito os termos de uso e a política de privacidade" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          {accept.isError && <ErrorNote error={accept.error} />}
          <Button size="lg" disabled={!agreed} loading={accept.isPending} onClick={() => accept.mutate()}>Aceitar e continuar</Button>
        </>
      )}
      <Button variant="ghost" onClick={onLogout}>Sair</Button>
    </main>
  )
}
