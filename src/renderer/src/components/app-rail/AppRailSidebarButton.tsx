import { Bot, Layers } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { activateListRailItem, navigateFromRail } from './app-rail-navigation'
import {
  APP_RAIL_ICON_SIZE,
  APP_RAIL_ICON_STROKE_WIDTH,
  AppRailButton,
  RailItem
} from './AppRailButton'

/** Bots and Workspaces share the list column and the same navigation behavior. */
export function AppRailSidebarButton({
  itemId,
  active,
  expanded,
  controls,
  tabStop
}: {
  itemId: 'bots' | 'workspaces'
  active: boolean
  expanded?: boolean
  controls?: string
  tabStop: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const bots = itemId === 'bots'
  const label = bots ? t('bots.section.title', 'Bots') : t('appRail.workspaces', 'Workspaces')
  const Icon = bots ? Bot : Layers
  return (
    <RailItem tooltip={label}>
      <AppRailButton
        itemId={itemId}
        icon={
          <Icon size={APP_RAIL_ICON_SIZE} strokeWidth={APP_RAIL_ICON_STROKE_WIDTH} aria-hidden />
        }
        label={label}
        active={active}
        aria-expanded={expanded}
        aria-controls={controls}
        tabStop={tabStop}
        onClick={() =>
          navigateFromRail(() =>
            activateListRailItem(
              { getState: useAppStore.getState, setState: useAppStore.setState },
              itemId
            )
          )
        }
      />
    </RailItem>
  )
}
