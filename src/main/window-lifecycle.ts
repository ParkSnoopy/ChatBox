type WindowLifecycleApplication = {
  on(event: 'window-all-closed', listener: () => void): unknown
  quit(): void
}

export function registerCloseApplicationLifecycle(application: WindowLifecycleApplication): void {
  application.on('window-all-closed', () => application.quit())
}
