import type { Exporter } from './interfaces'
import WebExporter from './web_exporter'

export default class DesktopExporter extends WebExporter implements Exporter {}
