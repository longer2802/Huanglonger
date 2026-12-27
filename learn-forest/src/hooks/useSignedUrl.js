import { useQuery } from '@tanstack/react-query'
import { core } from '@/api/db'

// 私有檔案只透過短期簽章網址顯示
export function useSignedUrl(fileUri) {
  return useQuery({
    queryKey: ['signed', fileUri],
    enabled: !!fileUri,
    staleTime: 45 * 60 * 1000,
    queryFn: async () => (await core.CreateFileSignedUrl({ file_uri: fileUri, expires_in: 3600 })).signed_url,
  })
}
