import html2pdf from 'html2pdf.js'

const PDF_FRAME_WIDTH_PIXELS = 794

export const PDF_RENDER_OPTIONS = {
  margin: [12, 12, 12, 12] as [number, number, number, number],
  image: { type: 'jpeg' as const, quality: 0.98 },
  enableLinks: true,
  html2canvas: {
    backgroundColor: '#ffffff',
    logging: false,
    scale: 2,
    useCORS: true,
  },
  jsPDF: {
    unit: 'mm',
    format: 'a4',
    orientation: 'portrait' as const,
    compress: true,
  },
  pagebreak: {
    mode: ['avoid-all', 'css', 'legacy'],
    avoid: [
      'p',
      'li',
      'pre',
      'blockquote',
      'table',
      'tr',
      '.export-code-block',
      '.tool-call',
      '.reasoning-block',
      '.message-image',
      '.katex-display',
    ],
  },
}

function waitForFrame(frame: HTMLIFrameElement): Promise<void> {
  return new Promise((resolve, reject) => {
    frame.addEventListener('load', () => resolve(), { once: true })
    frame.addEventListener('error', () => reject(new Error('Failed to load PDF document')), { once: true })
  })
}

async function waitForDocumentAssets(document: Document): Promise<void> {
  await document.fonts?.ready
  await Promise.all(
    Array.from(document.images, (image) => {
      if (image.complete) {
        return Promise.resolve()
      }
      return new Promise<void>((resolve) => {
        image.addEventListener('load', () => resolve(), { once: true })
        image.addEventListener('error', () => resolve(), { once: true })
      })
    })
  )
}

export async function renderElementToPdf(element: HTMLElement): Promise<Blob> {
  const output = await html2pdf().set(PDF_RENDER_OPTIONS).from(element).outputPdf('blob')
  if (!(output instanceof Blob)) {
    throw new Error('PDF renderer returned invalid data')
  }
  return output
}

export async function renderHtmlToPdf(printHtml: string): Promise<Blob> {
  const frame = document.createElement('iframe')
  frame.setAttribute('sandbox', 'allow-same-origin')
  frame.setAttribute('aria-hidden', 'true')
  frame.style.cssText = [
    'position: fixed',
    'left: -100000px',
    'top: 0',
    `width: ${PDF_FRAME_WIDTH_PIXELS}px`,
    'height: 1px',
    'border: 0',
    'visibility: hidden',
  ].join(';')

  const loaded = waitForFrame(frame)
  frame.srcdoc = printHtml
  document.body.appendChild(frame)

  try {
    await loaded
    const frameDocument = frame.contentDocument
    if (!frameDocument) {
      throw new Error('PDF document is unavailable')
    }
    await waitForDocumentAssets(frameDocument)

    return await renderElementToPdf(frameDocument.body)
  } finally {
    frame.remove()
  }
}
