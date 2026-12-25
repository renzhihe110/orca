import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import { useLiveTabTitlesVersion } from '@/store/keyed-subscriptions/use-keyed-store-hooks'
import {
  readLiveTabLabel,
  readLiveTerminalTabTitle
} from '@/store/keyed-subscriptions/live-tab-title-store'
import { resolveUnifiedTabLabel } from '../../../../../shared/workspace-layout/tab-groups/tab-title-resolution'
import { useAppStoreEntry, useAppStoreKey } from '@/store/use-app-store-keys'
import { openFileIndex } from '@/store/slices/editor/tabs/workspace-editor-files'
import { useBotGroups } from '@/lib/bot-group-list'
import type { TabBarItem } from '../model/tab-bar-item-model'
import { appStoreActions } from '@/store/actions'
import { useAgentPresentation } from '@/components/sidebar/workspace-card/activity/useWorktreeAgentRows'
import { taskActivityTime } from '@/components/sidebar/workspace-card/activity/worktree-title-derived-agent-rows'
import { resolveRowProgramStatus } from '@/lib/program-status/agent-row-presentation'
import { agentRowDisplayDotState } from '../../../../../shared/agent-row-dot-state'
import { agentListStatusNeedsYou } from '../../../../../shared/agent-status/presentation/agent-list-status'
import { chatPaneKey } from '../../../../../shared/agent-session/view/structured-agent-session-projection'
import { useStructuredChatTabNames } from '@/runtime/native-chat/naming/structured-chat-name-observation'
import { projectedStructuredChatTabSavedName } from '@/runtime/native-chat/naming/structured-chat-tab-name'
import { selectClientHostedBrowserRow } from '@/runtime/browser/client-hosting/client-hosted-browser-row-state'
import { getClientHostedBrowserRowLabel } from '../browser-tabs/client-hosted-browser-row-label'
import { resolveRoomTabNames, tabItemLabel } from '../model/tab-bar-item-label'
import type { TabBarItemActions } from '../model/use-tab-bar-item-actions'
import type { TabBarItemProjection } from '../model/use-tab-bar-item-projection'
import type { TabBarRuntimeModel } from '../model/use-tab-bar-runtime-model'
import type { RenderedTabStrip } from './rendered-tab-strip'

type Props = {
  worktreeId: string
  runtime: TabBarRuntimeModel
  projection: TabBarItemProjection
  strip: RenderedTabStrip
  actions: TabBarItemActions
  activeBrowserRow: string | null
  groupActiveTabId: string | null
}

export function WorkspaceTabPicker(props: Props): React.JSX.Element | null {
  const t = useTranslate()
  const [open, setOpen] = useState(false)
  const switching = useRef(false)
  const { runtime, strip } = props
  // Split groups share a workspace. Include tabs outside this strip and paired browser pages.
  const others = useMemo(
    () => runtime.unifiedTabs.filter((tab) => tab.groupId !== runtime.resolvedGroupId),
    [runtime.unifiedTabs, runtime.resolvedGroupId]
  )
  const count = strip.orderedItems.length + others.length + strip.clientHostedBrowserRows.length
  const triggerRef = useRef<HTMLButtonElement>(null)
  // Portaled content outlives a trigger hidden by a container query.
  useEffect(() => {
    if (!open) {
      return
    }
    const trigger = triggerRef.current
    if (!trigger || count < 2) {
      setOpen(false)
      return
    }
    if (typeof ResizeObserver === 'undefined') {
      return
    }
    const observer = new ResizeObserver(() => {
      if (trigger.checkVisibility?.() === false || trigger.getClientRects().length === 0) {
        setOpen(false)
      }
    })
    observer.observe(trigger)
    return () => observer.disconnect()
  }, [open, count])
  if (count < 2) {
    return null
  }
  // Leave a 40px floor for each strip and reserve the picker before the new-tab button.
  const narrow =
    strip.pinnedCount > 0 && strip.stripHasTabs
      ? '@max-[108px]/tab-space:hidden @max-[140px]/tab-space:[&~button]:hidden'
      : '@max-[68px]/tab-space:hidden @max-[100px]/tab-space:[&~button]:hidden'
  const label = t('auto.components.tab.bar.TabBar.allTabs', 'All tabs')
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          ref={triggerRef}
          variant="ghost"
          size="xs"
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
          className={`my-auto h-pill shrink-0 @max-[200px]/tab-space:w-6 ${narrow}`}
          aria-label={`${label} (${count})`}
          title={label}
        >
          {/* Keep search discoverable when the tab count no longer fits. */}
          <Search aria-hidden className="hidden @max-[200px]/tab-space:block" />
          <ChevronDown aria-hidden className="@max-[200px]/tab-space:hidden" />
          <span className="tabular-nums @max-[200px]/tab-space:hidden">{count}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        tone="panel"
        className="w-96 max-w-[calc(100vw-2rem)]"
        onCloseAutoFocus={(event) => {
          // A selected tab takes focus. Escape should still return to the trigger.
          if (switching.current) {
            event.preventDefault()
            switching.current = false
          }
        }}
      >
        <TabChoices
          {...props}
          others={others}
          select={(activate) => {
            switching.current = true
            setOpen(false)
            activate()
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

// Subscribe to agent activity only while the popover is mounted.
function TabChoices({
  worktreeId,
  runtime,
  projection,
  strip,
  actions,
  activeBrowserRow,
  groupActiveTabId,
  others,
  select
}: Props & {
  others: TabBarRuntimeModel['unifiedTabs']
  select: (activate: () => void) => void
}): React.JSX.Element {
  const t = useTranslate()
  // Live titles can change without replacing the tab records.
  useLiveTabTitlesVersion()
  const names = useStructuredChatTabNames()
  const terminals = useAppStoreEntry('tabsByWorktree', worktreeId)
  const browsers = useAppStoreEntry('browserTabsByWorktree', worktreeId)
  const files = useAppStoreKey('openFiles', openFileIndex)
  const groups = useBotGroups(runtime.unifiedTabs.some((tab) => tab.contentType === 'room'))
  const rows = useAgentPresentation(
    `list\0${worktreeId}`,
    useCallback((p) => p.list(worktreeId), [worktreeId])
  )
  const activity = new Map<string, { rank: number; time: number }>()
  for (const row of rows) {
    const state = resolveRowProgramStatus(row).dotStateOverride ?? agentRowDisplayDotState(row)
    // A blocked pane must stay discoverable even when a sibling is running.
    const rank = agentListStatusNeedsYou(state) ? 1 : state === 'working' ? 0 : 2
    const time = taskActivityTime(row)
    for (const key of [row.tab.id, row.paneKey]) {
      const prior = activity.get(key)
      activity.set(key, {
        rank: prior?.rank === 1 || rank === 1 ? 1 : Math.min(prior?.rank ?? 2, rank),
        time: Math.max(prior?.time ?? 0, time)
      })
    }
  }
  const tabs = new Map(runtime.unifiedTabs.map((tab) => [tab.id, tab]))
  const choices: {
    id: string
    title: string
    active: boolean
    rank: number
    time: number
    activate: () => void
  }[] = []
  // Rebuild the same display records for tabs outside this strip, including split copies.
  const terminalById = new Map(terminals?.map((tab) => [tab.id, tab]))
  const browserById = new Map(browsers?.map((tab) => [tab.id, tab]))
  const items = new Map(strip.orderedItems.map((item) => [item.unifiedTabId, item]))
  for (const tab of others) {
    const base = { id: tab.id, unifiedTabId: tab.id, isPinned: !!tab.isPinned }
    if (tab.contentType === 'terminal') {
      // Restored tabs may be searchable before their terminal attaches.
      const terminal = terminalById.get(tab.entityId)
      items.set(tab.id, {
        ...base,
        id: tab.entityId,
        type: 'terminal',
        data: {
          ...terminal,
          id: tab.entityId,
          worktreeId,
          ptyId: terminal?.ptyId ?? null,
          color: tab.color,
          sortOrder: tab.sortOrder,
          createdAt: tab.createdAt,
          title: tab.label || terminal?.title || '',
          customTitle: tab.customLabel ?? terminal?.customTitle ?? null,
          quickCommandLabel: terminal?.quickCommandLabel ?? tab.quickCommandLabel,
          generatedTitle: terminal?.generatedTitle ?? tab.generatedLabel,
          aiVaultTitle: tab.aiVaultTitle ?? terminal?.aiVaultTitle
        }
      })
    } else if (tab.contentType === 'browser') {
      const browser = browserById.get(tab.entityId)
      if (browser) {
        items.set(tab.id, { ...base, id: tab.entityId, type: 'browser', data: browser })
      }
    } else if (tab.contentType === 'agent-session') {
      items.set(tab.id, {
        ...base,
        type: 'agent-session',
        data: { ...tab, contentType: 'agent-session' }
      })
    } else if (tab.contentType === 'room' || tab.contentType === 'simulator') {
      items.set(tab.id, { ...base, type: tab.contentType, data: tab })
    } else {
      const file = files.get(tab.entityId)
      if (file) {
        items.set(tab.id, { ...base, type: 'editor', data: file })
      }
    }
  }
  const roomNames = resolveRoomTabNames([...items.values()], groups)
  const fallback = t('auto.components.browser.pane.BrowserPane.366bf5d62c', 'New Tab')
  function choiceTitle(item: TabBarItem): string {
    const savedName =
      item.type === 'agent-session'
        ? projectedStructuredChatTabSavedName(item.data, names)
        : (roomNames?.get(item.id) ?? null)
    let namedItem = item
    if (item.type === 'terminal') {
      namedItem = {
        ...item,
        data: { ...item.data, title: readLiveTerminalTabTitle(item.id, item.data.title) }
      }
    } else if (item.type === 'agent-session' && !savedName) {
      namedItem = {
        ...item,
        data: { ...item.data, label: readLiveTabLabel(item.unifiedTabId, item.data.label) }
      }
    } else if (item.type === 'room' || item.type === 'simulator') {
      namedItem = {
        ...item,
        data: { ...item.data, label: readLiveTabLabel(item.unifiedTabId, item.data.label) }
      }
    }
    return (
      tabItemLabel(
        namedItem,
        runtime.generatedTabTitlesEnabled,
        savedName,
        t,
        projection.disambiguatedTerminalTitles.get(item.id)
      ).trim() || fallback
    )
  }
  for (const item of strip.orderedItems) {
    const tab = tabs.get(item.unifiedTabId)
    const chat = item.type === 'agent-session' ? item.data : null
    const title = choiceTitle(item)
    const status = activity.get(chat ? chatPaneKey(chat.entityId) : item.id)
    choices.push({
      id: item.unifiedTabId,
      title,
      active: !activeBrowserRow && item.id === projection.activeVisibleTabId,
      rank: status?.rank ?? 2,
      time: status?.time ?? tab?.lastFocusedAt ?? tab?.createdAt ?? 0,
      activate: () => {
        if (item.type === 'terminal') {
          actions.activateTerminal(item.id)
        } else if (item.type === 'browser') {
          actions.activateBrowserTab(item.id)
        } else if (item.type === 'agent-session' || item.type === 'room') {
          actions.activateAgentSession(item.id)
        } else {
          actions.activateFile(item.id)
        }
      }
    })
  }
  for (const tab of others) {
    const item = items.get(tab.id)
    const chat = tab.contentType === 'agent-session'
    const status = activity.get(chat ? chatPaneKey(tab.entityId) : tab.entityId)
    choices.push({
      id: tab.id,
      title: item
        ? choiceTitle(item)
        : resolveUnifiedTabLabel(tab, runtime.generatedTabTitlesEnabled, fallback) || fallback,
      active: false,
      rank: status?.rank ?? 2,
      time: status?.time ?? tab.lastFocusedAt ?? tab.createdAt,
      activate: () => actions.activateOtherGroupTab(tab.id)
    })
  }
  for (const row of strip.clientHostedBrowserRows) {
    choices.push({
      id: `page:${row.browserPageId}`,
      title: getClientHostedBrowserRowLabel(row, t),
      active: activeBrowserRow === row.browserPageId,
      rank: 2,
      time: 0,
      activate: () => {
        const groupId = runtime.resolvedGroupId
        appStoreActions.focusGroup(worktreeId, groupId)
        selectClientHostedBrowserRow({
          worktreeId,
          groupId,
          browserPageId: row.browserPageId,
          groupActiveTabIdAtSelection: groupActiveTabId
        })
      }
    })
  }
  const headings = [
    t('auto.components.tab.bar.TabBar.runningTabs', 'Running'),
    t('auto.components.tab.bar.TabBar.attentionTabs', 'Needs attention'),
    t('auto.components.tab.bar.TabBar.recentTabs', 'Recently updated')
  ]
  choices.sort((a, b) => b.time - a.time)
  return (
    <Command
      filter={(_, query, keywords) =>
        keywords?.[0]?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()) ? 1 : 0
      }
      label={t('auto.components.tab.bar.TabBar.allTabs', 'All tabs')}
      loop
    >
      <CommandInput
        placeholder={t('auto.components.tab.bar.TabBar.searchTabs', 'Search tasks or tabs…')}
      />
      <CommandList>
        <CommandEmpty>
          {t('auto.components.tab.bar.TabBar.noTabs', 'No matching tabs')}
        </CommandEmpty>
        {headings.map((heading, rank) => {
          const group = choices.filter((choice) => choice.rank === rank)
          return group.length ? (
            <CommandGroup key={rank} heading={heading}>
              {group.map((choice) => (
                <CommandItem
                  key={choice.id}
                  value={choice.id}
                  keywords={[choice.title]}
                  onSelect={() => select(choice.activate)}
                  aria-current={choice.active || undefined}
                >
                  <span className="min-w-0 flex-1 whitespace-normal break-words">
                    {choice.title}
                  </span>
                  {choice.active && <Check className="size-4" />}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null
        })}
      </CommandList>
    </Command>
  )
}
