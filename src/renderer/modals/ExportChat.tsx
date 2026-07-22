import NiceModal, { useModal } from '@ebay/nice-modal-react'
import { Button, Stack, Switch, Text } from '@mantine/core'
import type { ExportChatFormat, ExportChatScope } from '@shared/types'
import { useAtomValue } from 'jotai'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AdaptiveSelect } from '@/components/AdaptiveSelect'
import { AdaptiveModal } from '@/components/common/AdaptiveModal'
import { currentSessionIdAtom } from '@/stores/atoms'
import { exportSessionChat } from '@/stores/sessionActions'

const ExportChat = NiceModal.create(() => {
  const modal = useModal()
  const { t } = useTranslation()
  const [scope, setScope] = useState<ExportChatScope>('all_threads')
  const [format, setFormat] = useState<ExportChatFormat>('HTML')
  const [includeSystemPrompt, setIncludeSystemPrompt] = useState(false)
  const [includeReasoning, setIncludeReasoning] = useState(false)
  const [exporting, setExporting] = useState(false)

  const currentSessionId = useAtomValue(currentSessionIdAtom)
  const onCancel = () => {
    modal.resolve()
    modal.hide()
  }
  const onExport = async () => {
    if (!currentSessionId) {
      return
    }
    setExporting(true)
    try {
      await exportSessionChat(currentSessionId, scope, format, { includeSystemPrompt, includeReasoning })
      modal.resolve()
      modal.hide()
    } finally {
      setExporting(false)
    }
  }

  return (
    <AdaptiveModal
      opened={modal.visible}
      onClose={() => {
        modal.resolve()
        modal.hide()
      }}
      centered
      title={t('Export Chat')}
    >
      <Stack gap="md" p="sm">
        <div className="rounded-md border border-solid border-chatbox-border-warning bg-chatbox-background-warning-secondary px-sm py-xs">
          <Text size="sm" c="chatbox-warning" className="leading-snug">
            {t('Exports are for viewing only. Use Settings → Backup if you need a backup you can restore.')}
          </Text>
        </div>
        <AdaptiveSelect
          label={t('Scope')}
          classNames={{ dropdown: 'pointer-events-auto' }}
          data={['all_threads', 'current_thread'].map((scope) => ({
            label: t((scope.charAt(0).toUpperCase() + scope.slice(1).toLowerCase()).split('_').join(' ')),
            value: scope,
          }))}
          value={scope}
          onChange={(e) => e && setScope(e as ExportChatScope)}
        />

        <AdaptiveSelect
          label={t('Format')}
          classNames={{ dropdown: 'pointer-events-auto' }}
          data={['Markdown', 'TXT', 'HTML', 'PDF']}
          value={format}
          onChange={(e) => e && setFormat(e as ExportChatFormat)}
        />

        <Switch
          label={t('Include system prompt')}
          checked={includeSystemPrompt}
          onChange={(e) => setIncludeSystemPrompt(e.currentTarget.checked)}
        />
        <Switch
          label={t('Include reasoning blocks')}
          checked={includeReasoning}
          onChange={(e) => setIncludeReasoning(e.currentTarget.checked)}
        />
      </Stack>

      <AdaptiveModal.Actions>
        <AdaptiveModal.CloseButton onClick={onCancel} />

        <Button loading={exporting} onClick={() => void onExport()}>
          {t('Export')}
        </Button>
      </AdaptiveModal.Actions>
    </AdaptiveModal>
  )
})

export default ExportChat
