import type React from 'react'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { FolderOpen } from 'lucide-react'
import { DropdownMenuItem } from '@/components/ui/dropdown-menu'
import { useTranslate } from '@/i18n/use-translate'
import { getLocalFileManagerLabel } from '@/lib/files/os-open/local-file-manager-label'
import {
  getLocalPathOpenOwnerForRoute,
  isRevealOrEditorOpenBlocked
} from '@/lib/files/os-open/local-path-open-guard'
import { showOpenFailureToast } from './worktree-open-failure-toast'
import { useShallow } from '@/store/shallow'
import { useAppStore } from '@/store'
import { resolveWorktreeRowOpenInRuntimeOwner } from '@/lib/workspace/ownership/worktree-row-open-in-owner'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { WorktreeOpenInSubMenu } from './WorktreeOpenInMenu'

export function WorktreeRowOpenInSubMenu({
  worktree,
  connectionId,
  disabled
}: {
  worktree: Pick<Worktree, 'id' | 'path' | 'prunable' | 'hostId' | 'runtimeOwnerEnvironmentId'>
  connectionId: string | null
  disabled?: boolean
}): React.JSX.Element {
  // Resolve owner only while its menu is open, avoiding per-row work on unrelated store updates.
  const owner = useAppStore(useShallow((s) => resolveWorktreeRowOpenInRuntimeOwner(s, worktree)))
  const t = useTranslate()
  const route = { ...owner, connectionId: owner.connectionId ?? connectionId }
  const pathOwner = getLocalPathOpenOwnerForRoute(route)
  return (
    <>
      {!isWebClientLocation() &&
        pathOwner !== 'unresolved' &&
        !isRevealOrEditorOpenBlocked(pathOwner) && (
          <DropdownMenuItem
            disabled={disabled || worktree.prunable || !worktree.path.trim()}
            onClick={(event) => event.stopPropagation()}
            onSelect={async () => {
              const result = await window.api.shell.openInFileManager(
                worktree.path,
                pathOwner,
                'open-directory'
              )
              if (!result.ok) {
                showOpenFailureToast(result, false)
              }
            }}
          >
            <FolderOpen className="size-3.5" />
            {t(
              'auto.components.sidebar.WorktreeContextMenu.openInFileManager',
              'Open in {{name}}',
              {
                name: getLocalFileManagerLabel()
              }
            )}
          </DropdownMenuItem>
        )}
      <WorktreeOpenInSubMenu
        worktreePath={worktree.path}
        {...route}
        workspace={{ workspaceId: worktree.id, hostId: worktree.hostId }}
        disabled={disabled}
      />
    </>
  )
}
