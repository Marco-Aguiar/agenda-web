import { useState, type FormEvent } from 'react'
import { errorMessage } from '../../api/client'
import { integrationApi } from '../../api/staff'
import type { WhatsAppConnection } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { TextField } from '../../components/ui/Field'

const EMPTY = { wabaId: '', phoneNumberId: '', accessToken: '', displayPhoneNumber: '', businessId: '', pin: '' }
const digits = (v: string) => v.replace(/\D/g, '')

/**
 * Importação manual da credencial (piloto assistido, até o App Review da Meta).
 * Sem useMutation de propósito: o cache de mutações guardaria o token e o PIN enviados.
 */
export function WhatsAppManual({ replacing, onConnected, onFailed }: {
  replacing: boolean
  onConnected: (data: WhatsAppConnection) => void
  onFailed: () => void
}) {
  const [form, setForm] = useState(EMPTY)
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string>()
  const field = (name: keyof typeof EMPTY, clean: (v: string) => string = (v) => v) => ({
    value: form[name],
    onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [name]: clean(e.target.value) })),
    autoComplete: 'off',
  })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const { wabaId, phoneNumberId, accessToken, displayPhoneNumber, businessId, pin } = form
    setForm((f) => ({ ...f, accessToken: '', pin: '' }))
    setProblem(undefined)
    setSending(true)
    try {
      onConnected(await integrationApi.whatsappImport({
        wabaId, phoneNumberId, accessToken,
        displayPhoneNumber: displayPhoneNumber.trim() || undefined, businessId: businessId || undefined, pin: pin || undefined,
      }))
      setForm(EMPTY)
    } catch (error) {
      setProblem(errorMessage(error).replaceAll(accessToken, '•••'))
      onFailed()
    } finally {
      setSending(false)
    }
  }

  return (
    <details className="rounded-xl border border-line p-3">
      <summary className="cursor-pointer font-semibold">Conexão assistida (piloto)</summary>
      <p className="mt-2 text-sm text-muted">
        Use só com o acompanhamento do suporte da Temlina, quando não der para conectar pela janela da Meta.
        {replacing && ' Enviar estes dados substitui a conexão atual inteira.'}
      </p>
      <form onSubmit={submit} className="mt-3">
        <fieldset disabled={sending} className="flex min-w-0 flex-col gap-3">
          <TextField label="ID da conta do WhatsApp Business (WABA ID)" required inputMode="numeric" {...field('wabaId', digits)} />
          <TextField label="ID do número (Phone number ID)" required inputMode="numeric" {...field('phoneNumberId', digits)} />
          <TextField label="Token de acesso" type="password" required minLength={20} {...field('accessToken', (v) => v.replace(/\s/g, ''))}
            hint="Por segurança, o campo é apagado a cada envio." />
          <TextField label="Número exibido (opcional)" type="tel" maxLength={32} {...field('displayPhoneNumber')} />
          <TextField label="ID da empresa na Meta (opcional)" inputMode="numeric" {...field('businessId', digits)} />
          <TextField label="PIN de 6 dígitos (opcional)" type="password" inputMode="numeric" maxLength={6} pattern="\d{6}" {...field('pin', digits)}
            hint="Preencha só se o número ainda precisa ser registrado na Cloud API." />
          {problem && <p role="alert" className="break-words rounded-lg bg-pole-soft p-3 text-sm text-pole">Não foi possível conectar. {problem}</p>}
          <Button type="submit" variant="secondary" loading={sending}>{replacing ? 'Substituir conexão' : 'Conectar com estes dados'}</Button>
        </fieldset>
      </form>
    </details>
  )
}
