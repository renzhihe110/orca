import { stat } from 'node:fs/promises'
import { inspectLinkedFile } from './linked-file-inspection'
import { openPathInDefaultApp } from '../../external-editors/default-app-location-open'
import { shell } from 'electron'
import type { ShellOpenLocalPathResult } from '../../../shared/shell/opening/shell-open-types'
import { wslMountedDriveEntryPath } from '../../wsl/filesystem/wsl-mounted-drive-path'
import type { ShellCorePort } from './shell-core-port'
import { resolveOwnedPathTarget } from './shell-owned-path-target'

export async function openInFileManager(
  core: Pick<ShellCorePort, 'permitNetworkPaths'>,
  pathValue: string,
  ownerHostId: unknown,
  mode?: 'open-directory'
): Promise<ShellOpenLocalPathResult> {
  const target = await resolveOwnedPathTarget(
    pathValue,
    ownerHostId,
    core,
    wslMountedDriveEntryPath
  )
  if (!target.ok) {
    return target
  }
  try {
    if (mode === 'open-directory') {
      if (
        !(await stat(target.path)).isDirectory() ||
        (await inspectLinkedFile(target.path)) !== 'open'
      ) {
        return { ok: false, reason: 'not-found' }
      }
      const error = await openPathInDefaultApp(target.path, undefined)
      return error ? { ok: false, reason: 'launch-failed' } : { ok: true }
    }
    shell.showItemInFolder(target.path)
    return { ok: true }
  } catch {
    return { ok: false, reason: 'launch-failed' }
  }
}
