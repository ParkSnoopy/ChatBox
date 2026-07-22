// Generates src/renderer/static/katex-export.css with woff2 fonts inlined as data URIs.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const css = readFileSync('node_modules/katex/dist/katex.min.css', 'utf8')
const out = css.replace(/url\(fonts\/([A-Za-z0-9_-]+\.woff2)\)/g, (match, name) => {
  const buf = readFileSync(join('node_modules/katex/dist/fonts', name))
  return `url(data:font/woff2;base64,${buf.toString('base64')})`
})
writeFileSync('src/renderer/static/katex-export.css', out)
console.log('wrote', out.length, 'chars')
