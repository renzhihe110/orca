import { useAppStoreFieldsWhen } from '@/store/use-app-store-keys'
import {
  selectSidebarListBody,
  selectSidebarShowsBots
} from '@/components/app-rail/app-rail-layout'

const fields = ['settings', 'orcaProfileAuthStatus', 'sidebarBody', 'appRailIntroStage'] as const

export function useSidebarListBody(scoped: boolean) {
  const sidebarBody = useAppStoreFieldsWhen(
    !scoped,
    fields,
    selectSidebarListBody,
    'workspaces' as const
  )
  const botsVisible = useAppStoreFieldsWhen(!scoped, fields, selectSidebarShowsBots, false)
  return { sidebarBody, botsVisible }
}
