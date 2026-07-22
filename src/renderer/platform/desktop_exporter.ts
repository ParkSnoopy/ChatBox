import type { ElectronIPC } from 'src/shared/electron-types'
import type { Exporter } from './interfaces'
import WebExporter from './web_exporter'

/**
 * Desktop exporter: file downloads reuse the web implementation, while PDF
 * export goes through the main process, which renders the print-ready HTML in
 * an offscreen window and saves a real single-long-page PDF via a save dialog.
 */
export default class DesktopExporter extends WebExporter implements Exporter {
  constructor(private ipc: ElectronIPC) {
    super()
  }

  override async exportPdf(filename: string, printHtml: string): Promise<void> {
    const result = await this.ipc.invoke('export:print-to-pdf', printHtml, filename)
    if (result?.canceled) {
      return
    }
  }
}
