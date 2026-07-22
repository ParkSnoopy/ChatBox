import { beforeEach, describe, expect, it, vi } from 'vitest'

const parseUrlMock = vi.fn()
const getStoreBlobMock = vi.fn()
const webSearchExecutorMock = vi.fn()

vi.mock('@/packages/local-parser', () => ({
  parseUrl: (...args: unknown[]) => parseUrlMock(...args),
}))

vi.mock('@/platform', () => ({
  default: {
    getStoreBlob: (...args: unknown[]) => getStoreBlobMock(...args),
  },
}))

vi.mock('@/packages/web-search', () => ({
  webSearchExecutor: (...args: unknown[]) => webSearchExecutorMock(...args),
}))

import { parseLinkTool } from '@/packages/model-calls/toolsets/web-search'

type ParseLinkInput = { url: string; maxLength?: number }
type ParseLinkResult = {
  url: string
  title: string
  content: string
  originalLength: number
  truncated: boolean
}
type ParseLinkToolLike = {
  execute: (input: ParseLinkInput, context: { abortSignal?: AbortSignal }) => Promise<ParseLinkResult>
}

async function execParseLink(input: ParseLinkInput, abortSignal?: AbortSignal) {
  return await (parseLinkTool as unknown as ParseLinkToolLike).execute(input, { abortSignal })
}

describe('parseLinkTool', () => {
  beforeEach(() => {
    parseUrlMock.mockReset()
    getStoreBlobMock.mockReset()
  })

  it('parses URLs locally and returns stored readable content', async () => {
    parseUrlMock.mockResolvedValue({ key: 'parsed-page', title: 'Example' })
    getStoreBlobMock.mockResolvedValue('Readable page content')

    await expect(execParseLink({ url: 'https://example.com' })).resolves.toEqual({
      url: 'https://example.com',
      title: 'Example',
      content: 'Readable page content',
      originalLength: 21,
      truncated: false,
    })
    expect(parseUrlMock).toHaveBeenCalledWith('https://example.com')
    expect(getStoreBlobMock).toHaveBeenCalledWith('parsed-page')
  })

  it('truncates content to maxLength', async () => {
    parseUrlMock.mockResolvedValue({ key: 'parsed-page', title: 'Example' })
    getStoreBlobMock.mockResolvedValue('a'.repeat(1_000))

    const result = await execParseLink({ url: 'https://example.com', maxLength: 500 })

    expect(result.content).toHaveLength(500)
    expect(result.originalLength).toBe(1_000)
    expect(result.truncated).toBe(true)
  })

  it('fails when the parser stores no readable content', async () => {
    parseUrlMock.mockResolvedValue({ key: 'empty-page', title: 'Example' })
    getStoreBlobMock.mockResolvedValue('   ')

    await expect(execParseLink({ url: 'https://example.com' })).rejects.toThrow(
      'No readable content found at https://example.com'
    )
  })

  it('stops before parsing when already aborted', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(execParseLink({ url: 'https://example.com' }, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    })
    expect(parseUrlMock).not.toHaveBeenCalled()
  })
})
