import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'

export const SIDEBAR_SECTIONS_ID = 'sidebar-sections'

export {
  selectBotsListed,
  selectProjectsListed,
  sidebarSectionVisibility
} from '@/lib/sidebar-section-visibility'

/** The Unified sidebar has no Threads section to choose. */
export function isSidebarSectionOffered(settings: GlobalSettings | null, section: string): boolean {
  return section !== 'threads' || settings?.experimentalUnifiedSidebar !== true
}
