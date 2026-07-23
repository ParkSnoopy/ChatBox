// @vitest-environment jsdom

import type { SessionThread } from '@shared/types'
import { beforeAll, describe, expect, it } from 'vitest'

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({
      matches: false,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  })
})

function makeRichThread(): SessionThread {
  return {
    id: 'rich-thread',
    name: 'Typography & LaTeX',
    createdAt: Date.now(),
    messages: [
      {
        id: 'rich-message',
        role: 'assistant',
        contentParts: [
          {
            type: 'text',
            text: [
              '## Clear hierarchy',
              '',
              'Inline math $E = mc^2$ and display math:',
              '',
              '$$',
              '\\int_0^1 x^2\\,dx = \\frac{1}{3}',
              '$$',
              '',
              '```ts',
              'const answer = 42',
              'console.log(answer)',
              '```',
            ].join('\n'),
          },
        ],
      },
    ],
  } as unknown as SessionThread
}

describe('styled HTML export', () => {
  it('renders KaTeX and static light code blocks into the portable document', async () => {
    const { formatChatAsHtml } = await import('./format-chat')
    const html = await formatChatAsHtml('Styled export', [makeRichThread()])

    expect(html).toContain('class="katex"')
    expect(html).toContain('class="katex-display"')
    expect(html).toContain('class="katex-mathml"')
    expect(html).toContain('class="katex-html"')
    expect(html).toContain('<math')
    expect(html).toContain('class="export-code-block"')
    expect(html).toContain('class="export-code-language">TS</div>')
    expect(html).not.toContain('<pre><div class="export-code-block"')
    expect(html).not.toContain('Publish Webpage')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<link rel="stylesheet"')
    expect(html).not.toContain('@font-face')
  })
})
