import { Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreFields } from '@/store/use-app-store-keys'
import { selectWorktreesByRepo } from '@/store/workspaces/catalog/workspace-record-fields'
import {
  getRepoExecutionHostId,
  getWorktreeExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import type { GroupHeaderRow } from '../../../../../../shared/sidebar-list/row-types'
import { lineageFields } from '../../workspace-card/activity/worktree-agent-rows-projection'
import { selectWorktreeActivityStatus } from '../../workspace-card/activity/use-worktree-activity-status'
import {
  handleRepoHeaderActionPointerDown,
  stopRepoHeaderKeyboardToggle
} from './header-event-guards'

export function ProjectHeaderAttentionButton({
  row,
  label
}: {
  row: GroupHeaderRow
  label: string
}): React.JSX.Element | null {
  const t = useTranslate()
  const { repo, hostId, hostRepos } = row
  const count = useAppStoreFields(
    [
      ...lineageFields,
      'browserTabsByWorktree',
      'structuredChatSleptAtByPaneKey',
      'wslHostStatuses'
    ],
    (state) => {
      if (!repo) {
        return 0
      }
      const worktreesByRepo = selectWorktreesByRepo(state)
      const repoHost = hostId ?? getRepoExecutionHostId(repo)
      // A header scoped to one host counts only that registration of a shared project.
      const registrations = !hostId && hostRepos ? hostRepos : ([[repoHost, repo]] as const)
      let waiting = 0
      for (const [host, registration] of registrations) {
        for (const worktree of worktreesByRepo[registration.id] ?? []) {
          if (
            !worktree.isArchived &&
            getWorktreeExecutionHostId(worktree, registration, host) === host &&
            selectWorktreeActivityStatus(state, worktree.id, host) === 'permission'
          ) {
            waiting++
          }
        }
      }
      return waiting
    }
  )

  if (count === 0) {
    return null
  }

  const needsYou = t('dashboardPopout.bucket.attention', 'Needs You')
  const viewActivity = t('dashboard.sidebar.openActivity', 'View activity')
  const activityLabel = `${label} · ${needsYou} ${count} · ${viewActivity}`

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="sidebar-chip-filled"
          size="xs"
          data-repo-header-action=""
          data-project-header-attention=""
          aria-label={activityLabel}
          onPointerDown={handleRepoHeaderActionPointerDown}
          onKeyDown={stopRepoHeaderKeyboardToggle}
          onClick={(event) => {
            event.stopPropagation()
            if (event.detail === 0) {
              // The project row unmounts when the sidebar switches to Activity.
              document
                .querySelector<HTMLElement>(
                  '[data-app-rail-item="activity"], [data-sidebar-activity-toggle]'
                )
                ?.focus({ preventScroll: true })
            }
            appStoreActions.setSidebarBody('agents')
          }}
        >
          <span className="inline-flex items-center gap-1 text-agent-question-text tabular-nums">
            <Bell className="size-3" aria-hidden />
            {count}
          </span>
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{activityLabel}</TooltipContent>
    </Tooltip>
  )
}
