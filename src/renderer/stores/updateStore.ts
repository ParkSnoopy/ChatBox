import { create } from 'zustand'
import platform from '@/platform'

export type UpdateStatus = 'idle' | 'checking' | 'up-to-date' | 'available' | 'error'

interface UpdateState {
  status: UpdateStatus
  commitHash: string | null
  error: string | null
}

export const useUpdateStore = create<UpdateState>(() => ({
  status: 'idle',
  commitHash: null,
  error: null,
}))

let initialized = false

/**
 * Initialize update event listeners (desktop only).
 * Idempotent — safe to call multiple times (e.g., during hot reload).
 */
export function initUpdateListeners() {
  if (initialized) return
  initialized = true

  if (platform.onUpdaterChecking) {
    platform.onUpdaterChecking(() => {
      useUpdateStore.setState({ status: 'checking', error: null })
    })
  }

  if (platform.onUpdaterAvailable) {
    platform.onUpdaterAvailable((data) => {
      useUpdateStore.setState({
        status: 'available',
        commitHash: data.commitHash,
      })
    })
  }

  if (platform.onUpdaterNotAvailable) {
    platform.onUpdaterNotAvailable(() => {
      const { status } = useUpdateStore.getState()
      if (status === 'checking') {
        useUpdateStore.setState({ status: 'up-to-date' })
        setTimeout(() => {
          if (useUpdateStore.getState().status === 'up-to-date') {
            useUpdateStore.setState({ status: 'idle' })
          }
        }, 3_000)
      } else if (status !== 'idle') {
        useUpdateStore.setState({ status: 'idle' })
      }
    })
  }

  if (platform.onUpdaterError) {
    platform.onUpdaterError((data) => {
      useUpdateStore.setState({ status: 'error', error: data.message })
    })
  }
}
