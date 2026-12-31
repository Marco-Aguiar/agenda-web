import type { WhatsAppSignup } from '../api/types'

interface FacebookSdk {
  init(options: object): void
  login(callback: (response: { authResponse?: { code?: string } | null }) => void, options: object): void
}
declare global { interface Window { FB?: FacebookSdk } }

export interface SignupResult { code: string; wabaId: string; phoneNumberId: string; businessId?: string }

const SDK_FAILED = 'Não foi possível abrir a conexão com a Meta. Desative bloqueadores de anúncio nesta página e tente de novo.'

let sdk: Promise<FacebookSdk> | undefined

/** Carrega o SDK da Meta uma vez. Falha de rede ou bloqueador rejeita, e a próxima chamada tenta de novo. */
export function loadMetaSdk(signup: WhatsAppSignup): Promise<FacebookSdk> {
  sdk ??= new Promise<FacebookSdk>((resolve, reject) => {
    const ready = (fb: FacebookSdk) => {
      fb.init({ appId: signup.appId, autoLogAppEvents: true, xfbml: false, version: signup.graphApiVersion ?? 'v21.0' })
      resolve(fb)
    }
    if (window.FB) return ready(window.FB)
    const script = document.createElement('script')
    script.src = 'https://connect.facebook.net/pt_BR/sdk.js'
    script.async = true
    script.crossOrigin = 'anonymous'
    script.onload = () => {
      if (window.FB) ready(window.FB)
      else reject(new Error(SDK_FAILED))
    }
    script.onerror = () => { script.remove(); reject(new Error(SDK_FAILED)) }
    document.head.append(script)
  }).catch((e) => { sdk = undefined; throw e })
  return sdk
}

/**
 * Abre o Embedded Signup. O código temporário chega pelo retorno do FB.login e os ids pelo evento
 * WA_EMBEDDED_SIGNUP, em qualquer ordem: só conclui com os dois.
 */
export async function runEmbeddedSignup(signup: WhatsAppSignup): Promise<SignupResult> {
  const FB = await loadMetaSdk(signup)
  return new Promise<SignupResult>((resolve, reject) => {
    let code: string | undefined
    let ids: { waba_id?: string; phone_number_id?: string; business_id?: string } | undefined
    let timer: ReturnType<typeof setTimeout> | undefined

    const fail = (message: string) => { window.removeEventListener('message', onMessage); clearTimeout(timer); reject(new Error(message)) }
    const finish = () => {
      if (!code || !ids?.waba_id || !ids.phone_number_id) return
      window.removeEventListener('message', onMessage)
      clearTimeout(timer)
      resolve({ code, wabaId: ids.waba_id, phoneNumberId: ids.phone_number_id, businessId: ids.business_id || undefined })
    }
    function onMessage(event: MessageEvent) {
      if (!/^https:\/\/([\w-]+\.)*facebook\.com$/.test(event.origin)) return
      let data: { type?: string; event?: string; data?: typeof ids & { error_message?: string } }
      try { data = JSON.parse(String(event.data)) } catch { return }
      if (data?.type !== 'WA_EMBEDDED_SIGNUP') return
      if (data.event?.startsWith('FINISH')) { ids = data.data; finish() }
      else if (data.event === 'ERROR') fail(data.data?.error_message || 'A Meta informou um erro durante a conexão. Tente de novo.')
    }
    window.addEventListener('message', onMessage)

    // o retorno do FB.login não pode ser async: o SDK recusa
    FB.login((response) => {
      code = response.authResponse?.code
      if (!code) return fail('A conexão não foi concluída. Se você fechou a janela da Meta, é só tentar de novo.')
      finish()
      timer = setTimeout(() => fail('A Meta não informou qual número foi escolhido. Tente conectar de novo.'), 5000)
    }, {
      config_id: signup.configId,
      response_type: 'code',
      override_default_response_type: true,
      extras: { setup: {}, featureType: '', sessionInfoVersion: '3' },
    })
  })
}
