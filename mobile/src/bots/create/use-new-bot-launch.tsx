import { Alert } from 'react-native'
import { NewBotAgentRow } from './MobileNewBotPickers'
import type { BotAgent } from '../../../../src/shared/bot-types'
import { PickerModal } from '../../components/sheets/PickerModal'
import { isLocalOnlyMode } from '../../orcam/local-mode-config'
import { useBotModelChoices } from '../settings/use-bot-model-choices'
import { newBotLaunch, type NewBotPick } from './new-bot-launch'
import { useState } from 'react'
import { ListRow } from '../../components/list/ListGroup'
import { useMobileTranslation } from '../../i18n/use-mobile-translation'
import type { RpcClient } from '../../transport/rpc/rpc-client-contract'
export function useNewBotLaunch(
  client: RpcClient | null,
  visible: boolean,
  selectedAgent: BotAgent | null,
  loading: boolean,
  creating: boolean,
  picking: string | null,
  setAgent: (agent: BotAgent) => void,
  pick: (value: 'agent' | 'model' | 'effort' | null) => void
) {
  const t = useMobileTranslation()
  const [selection, setSelection] = useState<NewBotPick>()
  const agent = selectedAgent ?? 'codex'
  const model = selection?.agent === agent ? selection.model : undefined
  const local = isLocalOnlyMode()
  const catalog = useBotModelChoices(client, local && visible && !!selectedAgent, {
    agent,
    ...(model ? { launch: { model } } : {})
  })
  const setup = newBotLaunch(agent, selection, catalog)
  const defaultLabel = t('bots.settings.modelDefault', 'Default')
  const modelTitle = t('bots.settings.model', 'Model')
  const effortTitle = t('orcam.bot.effort', 'Reasoning effort')
  const efforts = (catalog?.effort?.option.kind.choices ?? []).filter(
    (row) =>
      row.value && row.value.toLowerCase() !== 'default' && row.label.toLowerCase() !== 'default'
  )
  const selectedEffort = setup.launch?.options?.effort
  const choosingModel = picking === 'model'

  return {
    setup,
    changeAgent: (next: BotAgent) => {
      if (next !== agent) {
        setSelection(undefined)
      }
      setAgent(next)
    },
    rows: [
      <NewBotAgentRow
        key="agent"
        agent={selectedAgent}
        loading={loading}
        busy={creating}
        onPick={() => pick('agent')}
      />,
      ...(local
        ? [
            <ListRow
              key="model"
              title={modelTitle}
              value={model ? (catalog?.model?.label ?? model) : defaultLabel}
              picker
              disabled={creating}
              onPress={() =>
                catalog?.models.length
                  ? pick('model')
                  : Alert.alert(
                      modelTitle,
                      agent === 'antigravity'
                        ? t(
                            'orcam.bot.loginFirst',
                            'Sign in to Google under Settings → Agents, then try again.'
                          )
                        : t('orcam.bot.noModels', 'No models available yet. Try again later.'),
                      [{ text: t('common.ok', 'OK') }]
                    )
              }
            />
          ]
        : []),
      ...(local && efforts.length
        ? [
            <ListRow
              key="effort"
              title={effortTitle}
              value={efforts.find((row) => row.value === selectedEffort)?.label ?? defaultLabel}
              picker
              disabled={creating}
              onPress={() => pick('effort')}
            />
          ]
        : [])
    ],
    modal: local && (
      <PickerModal
        visible={visible && (choosingModel || picking === 'effort')}
        title={choosingModel ? modelTitle : effortTitle}
        searchable={choosingModel}
        options={[
          { value: '', label: defaultLabel },
          ...(choosingModel
            ? (catalog?.models ?? []).map((row) => ({ value: row.id, label: row.label }))
            : efforts.map((row) => ({ value: row.value, label: row.label })))
        ]}
        selected={
          (choosingModel ? model : efforts.find((row) => row.value === selectedEffort)?.value) ?? ''
        }
        onSelect={(value) => {
          setSelection(
            choosingModel
              ? { agent, model: value || undefined }
              : { agent, model, effort: value || undefined }
          )
          pick(null)
        }}
        onClose={() => pick(null)}
      />
    )
  }
}
