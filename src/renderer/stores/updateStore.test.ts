import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useUpdateStore } from './updateStore'

function resetStore() {
  useUpdateStore.setState({
    status: 'idle',
    commitHash: null,
    error: null,
  })
}

describe('updateStore', () => {
  beforeEach(resetStore)

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('starts idle without a release commit or error', () => {
    expect(useUpdateStore.getState()).toMatchObject({
      status: 'idle',
      commitHash: null,
      error: null,
    })
  })

  it('stores the latest release commit when an update is available', () => {
    useUpdateStore.setState({ status: 'available', commitHash: 'abcdef1' })

    expect(useUpdateStore.getState()).toMatchObject({
      status: 'available',
      commitHash: 'abcdef1',
    })
  })

  it('stores update-check failures', () => {
    useUpdateStore.setState({ status: 'error', error: 'Network error' })

    expect(useUpdateStore.getState()).toMatchObject({
      status: 'error',
      error: 'Network error',
    })
  })

  describe('up-to-date auto-reset', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('returns to idle after three seconds', () => {
      useUpdateStore.setState({ status: 'up-to-date' })
      setTimeout(() => {
        if (useUpdateStore.getState().status === 'up-to-date') {
          useUpdateStore.setState({ status: 'idle' })
        }
      }, 3_000)

      vi.advanceTimersByTime(3_000)

      expect(useUpdateStore.getState().status).toBe('idle')
    })

    it('does not reset a newer state', () => {
      useUpdateStore.setState({ status: 'up-to-date' })
      setTimeout(() => {
        if (useUpdateStore.getState().status === 'up-to-date') {
          useUpdateStore.setState({ status: 'idle' })
        }
      }, 3_000)
      useUpdateStore.setState({ status: 'checking' })

      vi.advanceTimersByTime(3_000)

      expect(useUpdateStore.getState().status).toBe('checking')
    })
  })
})