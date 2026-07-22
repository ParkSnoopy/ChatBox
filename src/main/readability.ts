import { Readability } from '@mozilla/readability'
import { parseHTML } from 'linkedom'
import { fetch } from 'ofetch'

const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Safari/537.36'

export async function readability(url: string, options: { maxLength?: number } = {}) {
  const parsedUrl = new URL(url)
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol: ${parsedUrl.protocol}`)
  }

  const documentString = await fetch(parsedUrl.toString(), {
    headers: { 'User-Agent': USER_AGENT },
  }).then((response) => response.text())
  const { document } = parseHTML(documentString)
  const result = new Readability(document as unknown as Document).parse()
  const text = (result?.textContent || '').trim()
  if (!text) {
    throw new Error(`No readable content found at ${parsedUrl.toString()}`)
  }

  return {
    title: result?.title || document.querySelector('title')?.textContent || parsedUrl.hostname,
    text: options.maxLength ? text.slice(0, options.maxLength) : text,
  }
}
