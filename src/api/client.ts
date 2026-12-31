/** Erro devolvido pela API (ou falha de conexão, com status 0). */
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  signal?: AbortSignal
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'

  let response: Response
  try {
    // Sempre same-origin (/api pelo proxy): é o que faz o navegador enviar o cookie de sessão.
    response = await fetch(path, {
      credentials: 'same-origin',
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError(0, 'Não foi possível conectar ao servidor. Verifique sua conexão e tente de novo.')
  }

  if (response.status === 204) return undefined as T
  const text = await response.text()
  let data: unknown
  try {
    data = text ? JSON.parse(text) : undefined
  } catch {
    data = undefined
  }
  if (!response.ok) {
    const message = (data as { error?: string } | undefined)?.error
    const fallback = response.status === 403
      ? 'Acesso bloqueado. Recarregue a página e tente de novo.'
      : `Algo deu errado (código ${response.status}). Tente novamente.`
    throw new ApiError(response.status, message ?? fallback)
  }
  return data as T
}

/** Texto amigável para mostrar a qualquer erro capturado. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Algo deu errado. Tente novamente.'
}