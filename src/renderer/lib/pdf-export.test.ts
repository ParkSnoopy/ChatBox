import html2pdf from 'html2pdf.js'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PDF_RENDER_OPTIONS, renderElementToPdf } from './pdf-export'

const { set, from, outputPdf } = vi.hoisted(() => ({
  set: vi.fn(),
  from: vi.fn(),
  outputPdf: vi.fn(),
}))

vi.mock('html2pdf.js', () => ({
  default: vi.fn(() => ({ set, from, outputPdf })),
}))

describe('renderElementToPdf', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    set.mockReturnValue({ from })
    from.mockReturnValue({ outputPdf })
  })

  it('renders an element as a paginated A4 PDF Blob', async () => {
    const element = {} as HTMLElement
    const pdf = new Blob(['%PDF-1.3'], { type: 'application/pdf' })
    outputPdf.mockResolvedValue(pdf)

    await expect(renderElementToPdf(element)).resolves.toBe(pdf)
    expect(html2pdf).toHaveBeenCalledOnce()
    expect(set).toHaveBeenCalledWith(PDF_RENDER_OPTIONS)
    expect(from).toHaveBeenCalledWith(element)
    expect(outputPdf).toHaveBeenCalledWith('blob')
    expect(PDF_RENDER_OPTIONS.margin).toEqual([12, 12, 12, 12])
    expect(PDF_RENDER_OPTIONS.jsPDF).toMatchObject({ format: 'a4', orientation: 'portrait', unit: 'mm' })
    expect(PDF_RENDER_OPTIONS.pagebreak.mode).toContain('avoid-all')
    expect(PDF_RENDER_OPTIONS.pagebreak.avoid).toEqual(
      expect.arrayContaining(['p', 'li', 'pre', 'blockquote', 'table', 'tr', '.katex-display'])
    )
  })

  it('rejects invalid renderer output', async () => {
    outputPdf.mockResolvedValue('not a blob')
    await expect(renderElementToPdf({} as HTMLElement)).rejects.toThrow('PDF renderer returned invalid data')
  })
})
