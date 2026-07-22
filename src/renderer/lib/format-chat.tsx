import { MantineProvider } from '@mantine/core'
import { escape as escapeHtml } from 'lodash'
import ReactDOMServer from 'react-dom/server'
import Markdown, { BlockCodeCollapsedStateProvider } from '@/components/Markdown'
import * as base64 from '@/packages/base64'
import storage from '@/storage'
import type { ExportChatOptions, Message, MessageToolCallPart, SessionThread } from '../../shared/types'
import { getMessageText } from '../../shared/utils/message'
import { getKatexCssForExport } from './katex-export'

type NormalizedExportOptions = Required<ExportChatOptions>

const DEFAULT_EXPORT_OPTIONS: NormalizedExportOptions = {
  includeSystemPrompt: false,
  includeReasoning: false,
}

function normalizeExportOptions(options?: ExportChatOptions): NormalizedExportOptions {
  return {
    includeSystemPrompt: options?.includeSystemPrompt ?? DEFAULT_EXPORT_OPTIONS.includeSystemPrompt,
    includeReasoning: options?.includeReasoning ?? DEFAULT_EXPORT_OPTIONS.includeReasoning,
  }
}

/** Drop messages/parts the user opted out of before rendering any format. */
function filterThreadMessages(threads: SessionThread[], options: NormalizedExportOptions): SessionThread[] {
  return threads.map((thread) => ({
    ...thread,
    messages: thread.messages
      .filter((msg) => options.includeSystemPrompt || msg.role !== 'system')
      .map((msg) => {
        if (options.includeReasoning || !msg.contentParts?.length) {
          return msg
        }
        return { ...msg, contentParts: msg.contentParts.filter((part) => part.type !== 'reasoning') }
      }),
  }))
}

function getReasoningText(message: Message): string {
  if (!message.contentParts?.length) {
    return ''
  }
  return message.contentParts
    .filter((part) => part.type === 'reasoning')
    .map((part) => part.text)
    .join('\n')
    .trim()
}

type ToolCallSummary = {
  id: string
  toolName: string
  state: MessageToolCallPart['state']
  args?: unknown
  result?: unknown
}

function collectToolCallSummaries(message: Message): Map<string, ToolCallSummary> {
  const summaries = new Map<string, ToolCallSummary>()
  if (!message.contentParts?.length) {
    return summaries
  }
  for (const part of message.contentParts) {
    if (part.type !== 'tool-call') {
      continue
    }
    const existing = summaries.get(part.toolCallId) ?? {
      id: part.toolCallId,
      toolName: part.toolName,
      state: part.state,
    }
    existing.toolName = part.toolName
    existing.state = part.state
    if (part.args !== undefined) {
      existing.args = part.args
    }
    if (part.result !== undefined) {
      existing.result = part.result
    }
    summaries.set(part.toolCallId, existing)
  }
  return summaries
}

function tryParseJsonString(value: string): unknown {
  const trimmed = value.trim()
  if (!trimmed) {
    return value
  }
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      return JSON.parse(trimmed)
    } catch (_error) {
      return value
    }
  }
  return value
}

function stringifyDataForExport(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null
  }
  const normalized = typeof value === 'string' ? tryParseJsonString(value) : value
  if (typeof normalized === 'string') {
    return normalized
  }
  try {
    return JSON.stringify(normalized, null, 2)
  } catch (_error) {
    return String(normalized)
  }
}

function indentMultiline(text: string, indent: string): string {
  return text
    .split('\n')
    .map((line) => `${indent}${line}`)
    .join('\n')
}

function getAttachmentNames(message: Message): string[] {
  return message.files?.map((file) => file.name).filter(Boolean) ?? []
}

function renderToolCallMarkdown(summary: ToolCallSummary): string {
  let content = `Tool Call: ${summary.toolName} (state: ${summary.state})\n`
  const argsText = stringifyDataForExport(summary.args)
  if (argsText) {
    content += `Args:\n${indentMultiline(argsText, '  ')}\n`
  }
  const resultText = stringifyDataForExport(summary.result)
  if (resultText) {
    content += `Result:\n${indentMultiline(resultText, '  ')}\n`
  }
  return `${content}\n`
}

function renderToolCallTxt(summary: ToolCallSummary): string {
  let content = `    Tool Call: ${summary.toolName} (state: ${summary.state})\n`
  const argsText = stringifyDataForExport(summary.args)
  if (argsText) {
    content += `      Args:\n${indentMultiline(argsText, '        ')}\n`
  }
  const resultText = stringifyDataForExport(summary.result)
  if (resultText) {
    content += `      Result:\n${indentMultiline(resultText, '        ')}\n`
  }
  return `${content}\n`
}

function renderToolCallHtml(summary: ToolCallSummary): string {
  let html = '<div class="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">\n'
  html += `<p class="font-semibold text-sm">${escapeHtml(summary.toolName)} <span class="text-xs text-slate-500">(state: ${escapeHtml(summary.state)})</span></p>\n`
  const argsText = stringifyDataForExport(summary.args)
  if (argsText) {
    html += '<p class="text-xs text-slate-500 mt-1 mb-1">Args</p>\n'
    html += `<pre class="bg-white border border-slate-200 rounded p-2 text-xs whitespace-pre-wrap overflow-x-auto">${escapeHtml(argsText)}</pre>\n`
  }
  const resultText = stringifyDataForExport(summary.result)
  if (resultText) {
    html += '<p class="text-xs text-slate-500 mt-2 mb-1">Result</p>\n'
    html += `<pre class="bg-white border border-slate-200 rounded p-2 text-xs whitespace-pre-wrap overflow-x-auto">${escapeHtml(resultText)}</pre>\n`
  }
  html += '</div>\n'
  return html
}

export function formatChatAsMarkdown(sessionName: string, threads: SessionThread[], options?: ExportChatOptions) {
  const opts = normalizeExportOptions(options)
  const visibleThreads = filterThreadMessages(threads, opts)
  let content = `# ${sessionName}\n\n`
  for (let i = 0; i < visibleThreads.length; i++) {
    const thread = visibleThreads[i]
    content += `## ${i + 1}. ${thread.name}\n\n`
    for (const msg of thread.messages) {
      const attachments = getAttachmentNames(msg)
      const toolCallSummaries = collectToolCallSummaries(msg)
      const renderedToolCalls = new Set<string>()
      const reasoningText = opts.includeReasoning ? getReasoningText(msg) : ''
      const textBuffer: string[] = []
      const flushTextBuffer = () => {
        if (textBuffer.length === 0) {
          return
        }
        const rawText = textBuffer.join('\n')
        const sanitized = rawText.replaceAll(/```\w*/g, '')
        content += '```\n' + sanitized + '\n```\n\n'
        textBuffer.length = 0
      }
      content += `**${msg.role}**: \n\n`
      if (reasoningText) {
        content += '> Reasoning:\n'
        for (const line of reasoningText.split('\n')) {
          content += `> ${line}\n`
        }
        content += '\n'
      }
      if (msg.contentParts?.length) {
        for (const part of msg.contentParts) {
          if (part.type === 'tool-call') {
            if (renderedToolCalls.has(part.toolCallId)) {
              continue
            }
            const summary = toolCallSummaries.get(part.toolCallId)
            if (!summary) {
              continue
            }
            flushTextBuffer()
            content += renderToolCallMarkdown(summary)
            renderedToolCalls.add(part.toolCallId)
            continue
          }
          if (part.type === 'text') {
            textBuffer.push(part.text)
            continue
          }
          if (part.type === 'image') {
            textBuffer.push('[image]')
            continue
          }
          if (part.type === 'info') {
            textBuffer.push(part.text)
          }
        }
        flushTextBuffer()
      } else {
        content += '```\n' + getMessageText(msg).replaceAll(/```\w*/g, '') + '\n```\n\n'
      }
      if (attachments.length > 0) {
        content += 'Attachments:\n'
        for (const name of attachments) {
          content += `- ${name}\n`
        }
        content += '\n'
      }
    }
    content += '\n\n'
  }
  content += '--------------------\n\n'
  content += '\nChatbox\n'
  return content
}

export function formatChatAsTxt(sessionName: string, threads: SessionThread[], options?: ExportChatOptions) {
  const opts = normalizeExportOptions(options)
  const visibleThreads = filterThreadMessages(threads, opts)
  let content = `==================================== [[${sessionName}]] ====================================`
  for (let i = 0; i < visibleThreads.length; i++) {
    const thread = visibleThreads[i]
    content += `\n\n------------------------------ [${i + 1}. ${thread.name}] ------------------------------\n\n`
    for (const msg of thread.messages) {
      const attachments = getAttachmentNames(msg)
      const toolCallSummaries = collectToolCallSummaries(msg)
      const renderedToolCalls = new Set<string>()
      const reasoningText = opts.includeReasoning ? getReasoningText(msg) : ''
      const textBuffer: string[] = []
      const flushTextBuffer = () => {
        if (textBuffer.length === 0) {
          return
        }
        content += `${textBuffer.join('\n')}\n\n`
        textBuffer.length = 0
      }
      content += `▶ ${msg.role.toUpperCase()}: \n\n`
      if (reasoningText) {
        content += '  Reasoning:\n'
        content += `${indentMultiline(reasoningText, '    ')}\n\n`
      }
      if (msg.contentParts?.length) {
        for (const part of msg.contentParts) {
          if (part.type === 'tool-call') {
            if (renderedToolCalls.has(part.toolCallId)) {
              continue
            }
            const summary = toolCallSummaries.get(part.toolCallId)
            if (!summary) {
              continue
            }
            flushTextBuffer()
            content += renderToolCallTxt(summary)
            renderedToolCalls.add(part.toolCallId)
            continue
          }
          if (part.type === 'text') {
            textBuffer.push(part.text)
            continue
          }
          if (part.type === 'image') {
            textBuffer.push('[image]')
            continue
          }
          if (part.type === 'info') {
            textBuffer.push(part.text)
          }
        }
        flushTextBuffer()
      } else {
        content += `${getMessageText(msg)}\n\n`
      }
      content += '\n'
      if (attachments.length > 0) {
        content += '  Attachments:\n'
        for (const name of attachments) {
          content += `    - ${name}\n`
        }
        content += '\n'
      }
    }
    content += '\n\n\n\n'
  }
  content += `========================================================================\n\n`
  content += 'Chatbox'
  return content
}

export async function formatChatAsHtml(sessionName: string, threads: SessionThread[], options?: ExportChatOptions) {
  const opts = normalizeExportOptions(options)
  const visibleThreads = filterThreadMessages(threads, opts)
  let content = '<div class="prose-sm">\n'
  for (let i = 0; i < visibleThreads.length; i++) {
    const thread = visibleThreads[i]
    content += `<h2>${i + 1}. ${thread.name}</h2>\n`
    for (const msg of thread.messages) {
      const attachments = getAttachmentNames(msg)
      const toolCallSummaries = collectToolCallSummaries(msg)
      const renderedToolCalls = new Set<string>()
      const reasoningText = opts.includeReasoning ? getReasoningText(msg) : ''
      content += '<div class="mb-4">\n'
      if (msg.role !== 'assistant') {
        content += `<p class="text-green-500 text-lg"><b>${msg.role.toUpperCase()}: </b></p>\n`
      } else {
        content += `<p class="text-blue-500 text-lg"><b>${msg.role.toUpperCase()}: </b></p>\n`
      }
      if (reasoningText) {
        content += '<details class="reasoning-block">\n'
        content += '<summary>Reasoning</summary>\n'
        content += ReactDOMServer.renderToStaticMarkup(
          <MantineProvider>
            <BlockCodeCollapsedStateProvider defaultCollapsed={false}>
              <Markdown hiddenCodeCopyButton forceColorScheme="dark">
                {reasoningText}
              </Markdown>
            </BlockCodeCollapsedStateProvider>
          </MantineProvider>
        )
        content += '</details>\n'
      }
      for (const p of msg.contentParts) {
        if (p.type === 'tool-call') {
          if (renderedToolCalls.has(p.toolCallId)) {
            continue
          }
          const summary = toolCallSummaries.get(p.toolCallId)
          if (!summary) {
            continue
          }
          content += renderToolCallHtml(summary)
          renderedToolCalls.add(p.toolCallId)
          continue
        }
        if (p.type === 'text') {
          content += ReactDOMServer.renderToStaticMarkup(
            <MantineProvider>
              <BlockCodeCollapsedStateProvider defaultCollapsed={false}>
                {/* 导出页面没有 theme，代码块应该总是使用 dark 否则 color scheme 看不清 */}
                <Markdown hiddenCodeCopyButton forceColorScheme="dark">
                  {p.text}
                </Markdown>
              </BlockCodeCollapsedStateProvider>
            </MantineProvider>
          )
        } else if (p.type === 'image') {
          if (p.storageKey) {
            let url = ''
            const b64 = await storage.getBlob(p.storageKey)
            if (b64) {
              let { type, data } = base64.parseImage(b64)
              if (type === '') {
                type = 'image/png'
                data = b64
              }
              url = `data:${type};base64,${data}`
            } else if ('url' in p) {
              url = p.url as string
            }
            content += `<img src="${url}" class="my-2" />\n`
          }
        }
      }
      if (attachments.length > 0) {
        content += '<div class="mt-2">\n'
        content += '<p class="font-semibold text-sm mb-1">Attachments:</p>\n'
        content += '<ul class="list-disc pl-6 text-sm text-slate-600">\n'
        for (const name of attachments) {
          content += `<li>${escapeHtml(name)}</li>\n`
        }
        content += '</ul>\n'
        content += '</div>\n'
      }
      content += '</div>\n'
    }
    content += '<hr />\n'
  }
  content += '</div>\n'
  return `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>${sessionName}</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://cdn.tailwindcss.com?plugins=typography"></script>
    <script>
        tailwind.config = {
        }
    </script>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.8/dist/katex.min.css">

</head>
<body class='bg-slate-100'>
    <div class='mx-auto max-w-5xl shadow-md prose bg-white px-2 py-4'>
        <h1 class='my-4 h-8'>${sessionName}</h1>
        <hr />
        ${content}
        <hr />
        <p>Chatbox</p>
    </div>
</body>
</html>
`
}

/**
 * Self-contained, print-optimized HTML used for PDF export. Unlike the regular
 * HTML export it relies on inline CSS (no CDN) so it renders identically inside
 * a hidden Electron print window, a browser print dialog, or a saved file —
 * preserving markdown, code highlighting and KaTeX-rendered LaTeX as a single
 * continuous long page.
 */
export async function formatChatAsPdfHtml(sessionName: string, threads: SessionThread[], options?: ExportChatOptions) {
  const opts = normalizeExportOptions(options)
  const visibleThreads = filterThreadMessages(threads, opts)

  const parts: string[] = []
  for (let i = 0; i < visibleThreads.length; i++) {
    const thread = visibleThreads[i]
    parts.push(`<h2 class="thread-title">${escapeHtml(`${i + 1}. ${thread.name}`)}</h2>`)
    for (const msg of thread.messages) {
      const attachments = getAttachmentNames(msg)
      const toolCallSummaries = collectToolCallSummaries(msg)
      const renderedToolCalls = new Set<string>()
      const reasoningText = opts.includeReasoning ? getReasoningText(msg) : ''
      const roleClass =
        msg.role === 'assistant' ? 'role-assistant' : msg.role === 'system' ? 'role-system' : 'role-user'
      parts.push('<section class="message">')
      parts.push(`<p class="role ${roleClass}">${escapeHtml(msg.role.toUpperCase())}</p>`)
      if (reasoningText) {
        parts.push('<div class="reasoning">')
        parts.push('<p class="reasoning-label">Reasoning</p>')
        parts.push(
          ReactDOMServer.renderToStaticMarkup(
            <MantineProvider>
              <BlockCodeCollapsedStateProvider defaultCollapsed={false}>
                <Markdown hiddenCodeCopyButton forceColorScheme="dark">
                  {reasoningText}
                </Markdown>
              </BlockCodeCollapsedStateProvider>
            </MantineProvider>
          )
        )
        parts.push('</div>')
      }
      for (const p of msg.contentParts ?? []) {
        if (p.type === 'tool-call') {
          if (renderedToolCalls.has(p.toolCallId)) {
            continue
          }
          const summary = toolCallSummaries.get(p.toolCallId)
          if (!summary) {
            continue
          }
          parts.push(renderToolCallHtml(summary))
          renderedToolCalls.add(p.toolCallId)
          continue
        }
        if (p.type === 'text' || p.type === 'info') {
          parts.push(
            ReactDOMServer.renderToStaticMarkup(
              <MantineProvider>
                <BlockCodeCollapsedStateProvider defaultCollapsed={false}>
                  <Markdown hiddenCodeCopyButton forceColorScheme="dark">
                    {p.text}
                  </Markdown>
                </BlockCodeCollapsedStateProvider>
              </MantineProvider>
            )
          )
        } else if (p.type === 'image' && p.storageKey) {
          let url = ''
          const b64 = await storage.getBlob(p.storageKey)
          if (b64) {
            let { type, data } = base64.parseImage(b64)
            if (type === '') {
              type = 'image/png'
              data = b64
            }
            url = `data:${type};base64,${data}`
          } else if ('url' in p) {
            url = p.url as string
          }
          if (url) {
            parts.push(`<img src="${url}" class="msg-image" />`)
          }
        }
      }
      if (attachments.length > 0) {
        parts.push('<div class="attachments"><p class="attachments-title">Attachments:</p><ul>')
        for (const name of attachments) {
          parts.push(`<li>${escapeHtml(name)}</li>`)
        }
        parts.push('</ul></div>')
      }
      parts.push('</section>')
    }
    if (i < visibleThreads.length - 1) {
      parts.push('<hr class="thread-sep" />')
    }
  }

  const katexCss = getKatexCssForExport()
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(sessionName)}</title>
<style>${katexCss}</style>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 32px 40px;
    background: #ffffff;
    color: #1f2328;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif;
    font-size: 14px;
    line-height: 1.65;
  }
  h1.doc-title { font-size: 22px; margin: 0 0 4px 0; }
  .doc-meta { color: #6b7280; font-size: 12px; margin: 0 0 20px 0; }
  .thread-title { font-size: 17px; margin: 26px 0 10px 0; padding-bottom: 4px; border-bottom: 1px solid #e5e7eb; }
  .message { margin: 0 0 18px 0; }
  .role { font-weight: 700; font-size: 13px; margin: 0 0 4px 0; letter-spacing: 0.02em; }
  .role-user { color: #15803d; }
  .role-assistant { color: #1d4ed8; }
  .role-system { color: #6d28d9; }
  .reasoning {
    border-left: 3px solid #d1d5db; background: #f9fafb; border-radius: 6px;
    padding: 8px 12px; margin: 6px 0; color: #4b5563;
  }
  .reasoning-label { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #9ca3af; margin: 0 0 4px 0; }
  .msg-image { max-width: 100%; border-radius: 8px; margin: 8px 0; }
  pre, code { font-family: ui-monospace, SFMono-Regular, 'SF Mono', Menlo, Consolas, monospace; }
  pre { white-space: pre-wrap; word-break: break-word; border-radius: 8px; }
  img { max-width: 100%; }
  table { border-collapse: collapse; }
  th, td { border: 1px solid #e5e7eb; padding: 4px 10px; }
  .attachments { margin-top: 6px; font-size: 13px; color: #4b5563; }
  .attachments-title { font-weight: 600; margin: 0 0 2px 0; }
  .attachments ul { margin: 0; padding-left: 22px; }
  .thread-sep { border: none; border-top: 1px solid #e5e7eb; margin: 24px 0; }
  .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #e5e7eb; color: #9ca3af; font-size: 12px; }
  /* Keep a message from splitting mid-paragraph where the engine honors it,
     but never force a break — content flows as one long continuous page. */
  .message { break-inside: auto; }
  pre, blockquote, table { break-inside: avoid; }
  @page { margin: 12mm; }
</style>
</head>
<body>
  <h1 class="doc-title">${escapeHtml(sessionName)}</h1>
  <p class="doc-meta">Exported ${escapeHtml(new Date().toLocaleString())}</p>
  ${parts.join('\n')}
  <div class="footer">Chatbox</div>
</body>
</html>`
}
