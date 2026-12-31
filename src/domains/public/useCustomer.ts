import { useQuery } from '@tanstack/react-query'
import { ApiError } from '../../api/client'
import { publicApi } from '../../api/public'

/** O cliente está identificado neste estabelecimento? `null` se não. */
export function useCustomer(slug: string) {
  return useQuery({
    queryKey: ['customer-me', slug],
    queryFn: async () => {
      try {
        return await publicApi.me(slug)
      } catch (e) {
        // 403 = credencial de outro estabelecimento: aqui também não está identificado
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return null
        throw e
      }
    },
    retry: false,
  })
}
