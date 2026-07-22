import { Box, Button, Dialog, DialogActions, DialogContent, DialogContentText } from '@mui/material'
import React from 'react'
import { useTranslation } from 'react-i18next'
import Markdown from '@/components/Markdown'
import platform from '@/platform'
import { settingsStore } from '@/stores/settingsStore'
import * as remote from '../packages/remote'

const { useEffect, useState } = React

export default function RemoteDialogWindow() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [dialogConfig, setDialogConfig] = useState<remote.DialogConfig | null>(null)

  const checkRemoteDialog = async () => {
    const config = await platform.getConfig()
    const settings = settingsStore.getState().getSettings()
    const version = await platform.getVersion()
    if (version === '0.0.1') {
      return // 本地开发环境不显示远程弹窗
    }
    try {
      const dialog = await remote.getDialogConfig({
        uuid: config.uuid,
        language: settings.language,
        version: version,
      })
      setDialogConfig(dialog)
      if (dialog) {
        setOpen(true)
      }
    } catch {}
  }
  useEffect(() => {
    void checkRemoteDialog()
    const intervalId = setInterval(checkRemoteDialog, 1000 * 60 * 60 * 24) // 对于常年不关机的用户，也要每天检查一次
    return () => clearInterval(intervalId)
  }, [])

  const onClose = (_event?: unknown, reason?: 'backdropClick' | 'escapeKeyDown') => {
    if (reason === 'backdropClick') {
      return
    }
    setOpen(false)
  }

  return (
    <Dialog open={open} onClose={onClose}>
      <DialogContent>
        <DialogContentText>
          <Markdown>{dialogConfig?.markdown || ''}</Markdown>
          <Box>
            {dialogConfig?.buttons.map((button) => (
              <Button key={`${button.label}:${button.url}`} onClick={() => platform.openLink(button.url)}>
                {button.label}
              </Button>
            ))}
          </Box>
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onClose()}>{t('Cancel')}</Button>
      </DialogActions>
    </Dialog>
  )
}
