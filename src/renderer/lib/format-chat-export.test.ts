import type { SessionThread } from '@shared/types'
import { describe, expect, it, vi } from 'vitest'

// The formatters import Markdown (which pulls in UI stores) for HTML rendering.
// Stub it so the pure text/markdown paths can be tested in isolation.
vi.mock('@/components/Markdown', () => ({
  default: ({ children, exportMode }: { children: string; exportMode?: boolean }) =>
    exportMode ? `MOCK_EXPORT_MARKDOWN:${children}` : children,
  BlockCodeCollapsedStateProvider: ({ children }: { children: unknown }) => children,
}))
vi.mock('@/storage', () => ({
  default: { getBlob: vi.fn(async () => null) },
}))
vi.mock('@mantine/core', () => ({
  MantineProvider: ({ children }: { children: unknown }) => children,
}))
// vitest doesn't run Vite's ?raw asset pipeline; stub the vendored KaTeX CSS.
vi.mock('../static/katex-export.css?raw', () => ({
  default: '@font-face{font-family:KaTeX_Main;src:url(data:font/woff2;base64,AAAA)}',
}))
vi.mock('../static/chat-export.css?raw', () => ({
  default:
    '.document{max-width:860px}.katex-display{overflow-x:auto}.katex .katex-mathml{position:static}.katex .katex-html{display:none}.export-code-block{border:1px solid}',
}))
vi.mock('../static/css/pdf-export.css?raw', () => ({
  default: '.pdf-export .document{box-shadow:none}.pdf-export p{break-inside:avoid}',
}))

import { formatChatAsHtml, formatChatAsMarkdown, formatChatAsPdfHtml, formatChatAsTxt } from '@/lib/format-chat'

function makeThread(): SessionThread {
  return {
    id: 't1',
    name: 'Thread 1',
    createdAt: Date.now(),
    messages: [
      {
        id: 'm0',
        role: 'system',
        contentParts: [{ type: 'text', text: 'You are a helpful assistant.' }],
      },
      {
        id: 'm1',
        role: 'user',
        contentParts: [{ type: 'text', text: 'What is 2+2?' }],
      },
      {
        id: 'm2',
        role: 'assistant',
        contentParts: [
          { type: 'reasoning', text: 'Let me think about this carefully.' },
          { type: 'text', text: '2+2 equals 4.' },
        ],
      },
    ],
  } as unknown as SessionThread
}

describe('export toggles', () => {
  it('excludes system prompt and reasoning by default (markdown)', () => {
    const out = formatChatAsMarkdown('Session', [makeThread()])
    expect(out).not.toContain('helpful assistant')
    expect(out).not.toContain('think about this')
    expect(out).toContain('2+2 equals 4.')
  })

  it('includes system prompt when enabled (markdown)', () => {
    const out = formatChatAsMarkdown('Session', [makeThread()], { includeSystemPrompt: true })
    expect(out).toContain('helpful assistant')
    expect(out).toContain('**system**')
  })

  it('includes reasoning when enabled (markdown)', () => {
    const out = formatChatAsMarkdown('Session', [makeThread()], { includeReasoning: true })
    expect(out).toContain('think about this')
    expect(out).toContain('> Reasoning:')
  })

  it('excludes system prompt and reasoning by default (txt)', () => {
    const out = formatChatAsTxt('Session', [makeThread()])
    expect(out).not.toContain('helpful assistant')
    expect(out).not.toContain('think about this')
  })

  it('includes both when enabled (txt)', () => {
    const out = formatChatAsTxt('Session', [makeThread()], { includeSystemPrompt: true, includeReasoning: true })
    expect(out).toContain('helpful assistant')
    expect(out).toContain('think about this')
    expect(out).toContain('SYSTEM')
  })

  it('excludes system/reasoning by default and includes on toggle (html)', async () => {
    const def = await formatChatAsHtml('Session', [makeThread()])
    expect(def).not.toContain('helpful assistant')
    expect(def).not.toContain('think about this')
    expect(def).toContain('class="document"')
    expect(def).toContain('class="markdown-body"')
    expect(def).toContain('MOCK_EXPORT_MARKDOWN:')
    expect(def).toContain('.katex-display{overflow-x:auto}')
    expect(def).toContain('.katex .katex-mathml{position:static}')
    expect(def).toContain('.katex .katex-html{display:none}')
    expect(def).not.toContain('data:font/woff2;base64')
    expect(def).not.toContain('cdn.tailwindcss.com')
    expect(def).not.toContain('cdn.jsdelivr.net')
    expect(def).not.toContain('<script')
    const on = await formatChatAsHtml('Session', [makeThread()], { includeSystemPrompt: true, includeReasoning: true })
    expect(on).toContain('helpful assistant')
    expect(on).toContain('think about this')
    expect(on).toContain('reasoning-block')
  })

  it('pdf html is self-contained and honors toggles', async () => {
    const def = await formatChatAsPdfHtml('Session', [makeThread()])
    expect(def).toContain('<!DOCTYPE html>')
    expect(def).toContain('@font-face')
    expect(def).toContain('data:font/woff2;base64')
    expect(def).toContain('class="pdf-export"')
    expect(def).toContain('class="document"')
    expect(def).toContain('class="markdown-body"')
    expect(def).toContain('MOCK_EXPORT_MARKDOWN:')
    expect(def).toContain('.document{max-width:860px}')
    expect(def).toContain('.pdf-export .document{box-shadow:none}')
    expect(def).not.toContain('cdn.jsdelivr')
    expect(def).not.toContain('cdn.tailwindcss')
    expect(def).not.toContain('helpful assistant')
    const on = await formatChatAsPdfHtml('Session', [makeThread()], {
      includeSystemPrompt: true,
      includeReasoning: true,
    })
    expect(on).toContain('helpful assistant')
    expect(on).toContain('think about this')
    expect(on).toContain('role-system')
    expect(on).toContain('class="reasoning-block"')
  })

  it('keeps informational message parts in both styled exports', async () => {
    const thread = makeThread()
    thread.messages[1].contentParts?.push({ type: 'info', text: 'Informational export content.' })

    await expect(formatChatAsHtml('Session', [thread])).resolves.toContain('Informational export content.')
    await expect(formatChatAsPdfHtml('Session', [thread])).resolves.toContain('Informational export content.')
  })
})
