import { MantineProvider } from '@mantine/core'
import { escape as escapeHtml } from 'lodash'
import ReactDOMServer from 'react-dom/server'
import Markdown, { BlockCodeCollapsedStateProvider } from '@/components/Markdown'
import * as base64 from '@/packages/base64'
import storage from '@/storage'
import type { ExportChatOptions, Message, MessageToolCallPart, SessionThread } from '../../shared/types'
import { getMessageText } from '../../shared/utils/message'
import chatExportCss from '../static/chat-export.css?raw'
import pdfExportCss from '../static/css/pdf-export.css?raw'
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
  let html = '<div class="tool-call mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">\n'
  html += `<p class="tool-call-title font-semibold text-sm">${escapeHtml(summary.toolName)} <span class="tool-call-state text-xs text-slate-500">(state: ${escapeHtml(summary.state)})</span></p>\n`
  const argsText = stringifyDataForExport(summary.args)
  if (argsText) {
    html += '<p class="tool-call-label text-xs text-slate-500 mt-1 mb-1">Args</p>\n'
    html += `<pre class="bg-white border border-slate-200 rounded p-2 text-xs whitespace-pre-wrap overflow-x-auto">${escapeHtml(argsText)}</pre>\n`
  }
  const resultText = stringifyDataForExport(summary.result)
  if (resultText) {
    html += '<p class="tool-call-label text-xs text-slate-500 mt-2 mb-1">Result</p>\n'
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

function renderMarkdownForHtmlExport(markdown: string): string {
  const rendered = ReactDOMServer.renderToStaticMarkup(
    <MantineProvider withCssVariables={false} withGlobalClasses={false}>
      <BlockCodeCollapsedStateProvider defaultCollapsed={false}>
        <Markdown hiddenCodeCopyButton forceColorScheme="light" exportMode>
          {markdown}
        </Markdown>
      </BlockCodeCollapsedStateProvider>
    </MantineProvider>
  )
  return `<div class="markdown-body">${rendered}</div>`
}

export async function formatChatAsHtml(sessionName: string, threads: SessionThread[], options?: ExportChatOptions) {
  const opts = normalizeExportOptions(options)
  const visibleThreads = filterThreadMessages(threads, opts)
  const parts: string[] = []
  for (let i = 0; i < visibleThreads.length; i++) {
    const thread = visibleThreads[i]
    parts.push('<section class="thread">')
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
        parts.push('<details class="reasoning-block">')
        parts.push('<summary>Reasoning</summary>')
        parts.push(renderMarkdownForHtmlExport(reasoningText))
        parts.push('</details>')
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
          parts.push(renderMarkdownForHtmlExport(p.text))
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
            if (url) {
              parts.push(`<img src="${escapeHtml(url)}" class="message-image" alt="" />`)
            }
          }
        }
      }
      if (attachments.length > 0) {
        parts.push('<div class="attachments">')
        parts.push('<p class="attachments-title">Attachments:</p>')
        parts.push('<ul>')
        for (const name of attachments) {
          parts.push(`<li>${escapeHtml(name)}</li>`)
        }
        parts.push('</ul>')
        parts.push('</div>')
      }
      parts.push('</section>')
    }
    parts.push('</section>')
    if (i < visibleThreads.length - 1) {
      parts.push('<hr class="thread-separator" />')
    }
  }
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(sessionName)}</title>
  <style>${chatExportCss}</style>
</head>
<body>
  <main id="write" class="document">
    <header class="document-header">
      <h1 class="document-title">${escapeHtml(sessionName)}</h1>
    </header>
    ${parts.join('\n')}
    <footer class="document-footer">Chatbox</footer>
  </main>
</body>
</html>
`
}

/**
 * Self-contained HTML used by the renderer-side PDF pipeline. It deliberately
 * starts with the standalone HTML export so both formats retain identical
 * document structure and visual styling. The appended PDF layer only switches
 * LaTeX back to embedded KaTeX fonts and adapts the paper shell for pagination.
 */
export async function formatChatAsPdfHtml(sessionName: string, threads: SessionThread[], options?: ExportChatOptions) {
  const html = await formatChatAsHtml(sessionName, threads, options)
  const katexCss = getKatexCssForExport()
  return html
    .replace('<html>', '<html class="pdf-export">')
    .replace('</head>', `  <style>${katexCss}</style>\n  <style>${pdfExportCss}</style>\n</head>`)
    .replaceAll('<details class="reasoning-block">', '<details class="reasoning-block" open>')
}
