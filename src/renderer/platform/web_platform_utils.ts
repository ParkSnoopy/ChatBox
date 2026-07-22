import { isTextFilePath } from '@shared/file-extensions'
import { Readability } from '@mozilla/readability'
import { v4 as uuidv4 } from 'uuid'
import platform from '@/platform'

export async function parseTextFileLocally(file: File): Promise<{ text: string; isSupported: boolean }> {
  if (!isTextFilePath(file.name)) {
    // 只在桌面端有 attachment.path，网页版本只有 attachment.name
    return { text: '', isSupported: false }
  }
  const text = await file.text()
  return { text, isSupported: true }
}

export async function parseUrlContentFree(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Failed to fetch ${url}: HTTP ${response.status}`)
  const documentString = await response.text()
  const document = new DOMParser().parseFromString(documentString, 'text/html')
  const result = new Readability(document).parse()
  const text = result?.textContent?.trim()
  if (!text) throw new Error(`No readable content found at ${url}`)
  const key = `parseUrl-` + uuidv4()
  await platform.setStoreBlob(key, text)
  return { key, title: result?.title || new URL(url).hostname }
}
