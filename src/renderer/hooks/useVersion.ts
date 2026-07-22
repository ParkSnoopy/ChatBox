import { useEffect, useState } from 'react'
import platform from '../platform'

export default function useVersion() {
  const [version, setVersion] = useState('')

  useEffect(() => {
    platform
      .getVersion()
      .then(setVersion)
      .catch((error) => console.error('Failed to get app version:', error))
  }, [])

  return {
    version,
    versionLoaded: !!version,
    isExceeded: false,
    isExceededResolved: true,
  }
}
