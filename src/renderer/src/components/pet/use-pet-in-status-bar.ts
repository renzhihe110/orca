import { useMediaQuery } from '@/hooks/use-media-query'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'

export function usePetInStatusBar(visible: boolean): boolean {
  return useMediaQuery('(width < 900px)') && visible && !isWebClientLocation()
}
