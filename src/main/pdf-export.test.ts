import { describe, expect, it } from 'vitest'
import { getPdfPageSize } from './pdf-export'

describe('getPdfPageSize', () => {
  it('returns printToPDF dimensions in inches', () => {
    expect(getPdfPageSize(960)).toEqual({ width: 8.27, height: 10.833333333333334 })
  })

  it('keeps short documents readable and caps Chromium long pages', () => {
    expect(getPdfPageSize(100)).toEqual({ width: 8.27, height: 8.27 })
    expect(getPdfPageSize(20_000)).toEqual({ width: 8.27, height: 100 })
  })
})
