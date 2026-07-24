import type { BrowserWindow } from 'electron'
import { ipcMain } from 'electron'
import { getLatestReleaseCommit, isDifferentReleaseCommit } from './release-update'
import { getSettings } from './store-node'
import { getLogger } from './util'

const log = getLogger('app-updater')
const BUILD_COMMIT = process.env.CHATBOX_BUILD_COMMIT || ''
const COMMIT_HASH_PATTERN = /^[0-9a-f]{40}$/i

function sendToRenderer(win: BrowserWindow | null, channel: string, data?: unknown) {
  if (win && !win.isDestroyed()) {
    win.webContents.send(channel, data)
  }
}

export class AppUpdater {
  private getWindow: () => BrowserWindow | null
  private isChecking = false

  constructor(getWindow: () => BrowserWindow | null) {
    this.getWindow = getWindow

    // Guard against double-registration (defensive — AppUpdater is singleton)
    ipcMain.removeHandler('updater:check')
    ipcMain.handle('updater:check', async () => {
      if (this.isChecking) return { started: false }
      try {
        await this.tryUpdate()
      } catch (e) {
        log.error('auto_updater: check failed', e)
      }
      return { started: true }
    })

    const settings = getSettings()
    if (settings.autoUpdate) {
      setTimeout(() => this.tryUpdate().catch((e) => log.error('auto_updater: startup check failed', e)), 5_000)
      setInterval(
        () => this.tryUpdate().catch((e) => log.error('auto_updater: scheduled check failed', e)),
        1000 * 60 * 60
      )
      log.info('Update timer started, checking every hour')
    }
  }

  async tryUpdate() {
    if (this.isChecking) {
      log.info('auto_updater: check already in progress, skipping')
      return null
    }

    this.isChecking = true
    try {
      sendToRenderer(this.getWindow(), 'updater:checking')
      if (!COMMIT_HASH_PATTERN.test(BUILD_COMMIT)) {
        throw new Error('This build does not contain a valid commit hash')
      }

      const latestCommit = await getLatestReleaseCommit()
      if (isDifferentReleaseCommit(BUILD_COMMIT, latestCommit)) {
        sendToRenderer(this.getWindow(), 'updater:available', { commitHash: latestCommit.slice(0, 7) })
      } else {
        sendToRenderer(this.getWindow(), 'updater:not-available')
      }
      return { currentCommit: BUILD_COMMIT.toLowerCase(), latestCommit }
    } catch (e) {
      sendToRenderer(this.getWindow(), 'updater:error', {
        message: e instanceof Error ? e.message : 'Unknown error',
      })
      throw e
    } finally {
      this.isChecking = false
    }
  }
}
