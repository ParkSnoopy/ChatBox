import { describe, expect, it, vi } from 'vitest'
import { registerCloseApplicationLifecycle } from './window-lifecycle'

describe('registerCloseApplicationLifecycle', () => {
  it('quits the application when its last window closes', () => {
    let onAllWindowsClosed: (() => void) | undefined
    const application = {
      on: vi.fn((event: string, listener: () => void) => {
        if (event === 'window-all-closed') {
          onAllWindowsClosed = listener
        }
      }),
      quit: vi.fn(),
    }

    registerCloseApplicationLifecycle(application)
    onAllWindowsClosed?.()

    expect(application.on).toHaveBeenCalledWith('window-all-closed', expect.any(Function))
    expect(application.quit).toHaveBeenCalledOnce()
  })
})
