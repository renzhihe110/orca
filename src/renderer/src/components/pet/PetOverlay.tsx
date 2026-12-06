import { useMediaQuery } from '@/hooks/use-media-query'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { useTranslate } from '@/i18n/use-translate'
import { PET_SIZE_DEFAULT } from '../../../../shared/pets/pet-types'
import { getAgentStatusEpochNow } from '@/lib/agent-status/evidence/agent-status-epoch-clock'
import { AGENT_STATUS_STALE_AFTER_MS } from '../../../../shared/agent-status/contracts/agent-status-freshness'
import { createPetFailureSelector } from './pet-agent-state'
import { useEffect, useState } from 'react'
import { useAppStoreFields, useAppStoreKey } from '@/store/use-app-store-keys'
import { usePluginViewCaptureStore } from '@/store/plugins/capture/plugin-view-capture'
import { PetCharacter } from './PetCharacter'
import { usePetAgentBaseAnimation } from './use-pet-agent-base-animation'
import { saveStoredPosition, usePetOverlayPosition } from './usePetOverlayPosition'
import { usePetPointerInteraction } from './usePetPointerInteraction'
import { usePetUrl } from './usePetUrl'

export function PetOverlay(): React.JSX.Element {
  const pet = usePetUrl()
  const t = useTranslate()
  const preferredSize = useAppStoreKey('petSize')
  const narrowWindow = useMediaQuery('(width < 1100px)')
  const desktop = !isWebClientLocation()
  // Keep the stored size separate from the compact card used by a narrow desktop window.
  const compact = desktop && narrowWindow
  const size = compact ? 44 : (preferredSize ?? PET_SIZE_DEFAULT)
  const artSize = desktop ? size - (compact ? 12 : 18) : size

  const baseAnimation = usePetAgentBaseAnimation()
  const [selectFailure] = useState(() =>
    createPetFailureSelector(getAgentStatusEpochNow, AGENT_STATUS_STALE_AFTER_MS)
  )
  const failed = useAppStoreFields(
    ['agentStatusByPaneKey', 'acknowledgedAgentsByPaneKey', 'agentStatusEpoch'],
    selectFailure
  )
  const activity = failed ? 'failed' : baseAnimation
  const activityLabel = {
    failed: t('workspace.activity.failed', 'Failed'),
    running: t('workspace.activity.working', 'Working'),
    waiting: t('components.native-chat.taskList.pending', 'Pending'),
    review: t('workspace.activity.done', 'Done'),
    idle: t('workspace.activity.inactive', 'Inactive')
  }[activity]

  // Why: `orca plugin shot` keeps Orca's floating overlays out of the picture.
  const capturing = usePluginViewCaptureStore((s) => s.capturing)

  const { preferredPosition, position, moveTo } = usePetOverlayPosition(size)
  const interaction = usePetPointerInteraction(position, moveTo)
  const { dragging } = interaction

  useEffect(() => {
    if (dragging) {
      return
    }
    saveStoredPosition(preferredPosition)
  }, [dragging, preferredPosition])

  return (
    // Only the content-fit wrapper takes pointer events so empty overlay space cannot block app chrome.
    <div
      className="pointer-events-none fixed z-40"
      style={{
        left: position.x,
        top: position.y,
        width: size,
        height: size,
        visibility: capturing ? 'hidden' : undefined
      }}
    >
      {desktop ? (
        <span role="status" className="sr-only">
          {activityLabel}
        </span>
      ) : null}
      <div aria-hidden className="pointer-events-none flex size-full items-center justify-end">
        <PetCharacter
          pet={pet}
          size={artSize}
          activity={activity}
          baseAnimation={baseAnimation}
          interaction={interaction}
        />
      </div>
    </div>
  )
}
