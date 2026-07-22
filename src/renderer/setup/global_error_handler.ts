import { getLogger } from '../lib/utils'

const log = getLogger('GlobalErrorHandler')

// Global error handler for unhandled errors (local logging only)
window.addEventListener('error', (event) => {
  log.error('Global error caught:', event.error)
})

// Global handler for unhandled promise rejections
window.addEventListener('unhandledrejection', (event) => {
  log.error('Unhandled promise rejection:', event.reason)
})

log.info('Global error handlers initialized')
