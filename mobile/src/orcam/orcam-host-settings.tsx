import { useCallback, useEffect, useRef, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { ListRow } from '../components/list/ListGroup'
import { MobileSwitch } from '../components/controls/MobileSwitch'
import { PickerModal } from '../components/sheets/PickerModal'
import { TextInputModal } from '../components/sheets/TextInputModal'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useHostClient } from '../transport/connection/host-client-hooks'
import { ORCAM_LOCAL_HOST_ID } from './local-mode-config'
import { isRecord, readOrcamHostSettings, writeOrcamHostSettings } from './orcam-rpc'
import { useOrcamPreference, setOrcamPreference, type OrcamPreferences } from './orcam-preferences'

export function useOrcamHostSettings() {
  const t = useMobileTranslation()
  const { client, state } = useHostClient(ORCAM_LOCAL_HOST_ID)
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const writes = useRef(Promise.resolve())
  const generation = useRef(0)
  const [revision, setRevision] = useState(0)

  const reload = useCallback((keepError = false) => {
    if (!keepError) {
      setError(null)
    }
    setRevision((value) => value + 1)
  }, [])

  useEffect(() => {
    if (!client || state !== 'connected') {
      return
    }
    let live = true
    setLoading(true)
    const token = generation.current
    writes.current
      .then(() => readOrcamHostSettings(client))
      .then((next) => {
        if (live && generation.current === token) {
          setSettings(next)
        }
      })
      .catch((reason: unknown) => {
        if (live) {
          setError(reason instanceof Error ? reason.message : String(reason))
        }
      })
      .finally(() => {
        if (live) {
          setLoading(false)
        }
      })
    return () => {
      live = false
    }
  }, [client, state, revision])

  // Settings events can move host values; revisit when the screen regains focus.
  useFocusEffect(
    useCallback(() => {
      reload()
      return undefined
    }, [reload])
  )

  const update = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!client || state !== 'connected') {
        setError(t('orcam.engine.offline', 'Local engine is offline'))
        return false
      }
      generation.current++
      setSettings((current) => Object.assign({}, current, patch))
      setError(null)
      try {
        const operation = writes.current.then(() => writeOrcamHostSettings(client, patch))
        writes.current = operation.then(
          () => undefined,
          () => undefined
        )
        const accepted = await operation
        if (!accepted) {
          void writes.current.then(() => {
            reload(true)
          })
          setError(t('orcam.engine.rejected', 'The local engine rejected this setting'))
          return false
        }
        return true
      } catch (reason) {
        void writes.current.then(() => {
          reload(true)
        })
        setError(reason instanceof Error ? reason.message : String(reason))
        return false
      }
    },
    [client, reload, state, t]
  )

  return {
    client,
    connected: state === 'connected',
    settings,
    loading,
    error: error?.replace(/desktop app/gi, 'Orca-M') ?? null,
    reload,
    update
  }
}

function readSetting(settings: Record<string, unknown> | null, key: string): unknown {
  return settings && isRecord(settings) ? settings[key] : undefined
}

export function HostSwitchRow({
  host,
  settingKey,
  title,
  subtitle,
  fallback,
  readOnly = false
}: {
  host: ReturnType<typeof useOrcamHostSettings>
  settingKey: string
  title: string
  subtitle?: string
  fallback: boolean
  readOnly?: boolean
}) {
  const raw = readSetting(host.settings, settingKey)
  const value = typeof raw === 'boolean' ? raw : fallback
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      accessory={
        <MobileSwitch
          accessibilityLabel={title}
          value={value}
          disabled={!host.connected || readOnly}
          onValueChange={(next) => {
            void host.update({ [settingKey]: next })
          }}
        />
      }
    />
  )
}

export function HostChoiceRow({
  host,
  settingKey,
  title,
  subtitle,
  options,
  fallback
}: {
  host: ReturnType<typeof useOrcamHostSettings>
  settingKey: string
  title: string
  subtitle?: string
  /** Picker options with raw wire values. */
  options: readonly { value: string; label: string }[]
  fallback: string
}) {
  const [open, setOpen] = useState(false)
  const raw = readSetting(host.settings, settingKey)
  const value = typeof raw === 'string' ? raw : fallback
  const current = options.find((option) => option.value === value)?.label ?? value
  return (
    <>
      <ListRow
        title={title}
        subtitle={subtitle}
        value={current}
        picker
        disabled={!host.connected}
        onPress={() => setOpen(true)}
      />
      <PickerModal
        visible={open}
        title={title}
        options={options.map((option) => ({ value: option.value, label: option.label }))}
        selected={value}
        onSelect={(next) => {
          setOpen(false)
          void host.update({ [settingKey]: next })
        }}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

export function HostTextRow({
  host,
  settingKey,
  title,
  subtitle,
  placeholder,
  fallback,
  allowEmpty = true
}: {
  host: ReturnType<typeof useOrcamHostSettings>
  settingKey: string
  title: string
  subtitle?: string
  placeholder?: string
  fallback?: string
  allowEmpty?: boolean
}) {
  const t = useMobileTranslation()
  const [open, setOpen] = useState(false)
  const raw = readSetting(host.settings, settingKey)
  const value = typeof raw === 'string' ? raw : (fallback ?? '')
  return (
    <>
      <ListRow
        title={title}
        subtitle={subtitle}
        value={value || placeholder || t('common.none', 'Not set')}
        onPress={() => setOpen(true)}
        disabled={!host.connected}
      />
      <TextInputModal
        visible={open}
        title={title}
        subtitle={subtitle}
        defaultValue={value}
        placeholder={placeholder}
        allowEmpty={allowEmpty}
        onCancel={() => setOpen(false)}
        onSubmit={(next) => {
          setOpen(false)
          void host.update({ [settingKey]: next })
        }}
      />
    </>
  )
}

export function HostNumberRow({
  host,
  settingKey,
  title,
  subtitle,
  fallback,
  minimum = 0
}: {
  host: ReturnType<typeof useOrcamHostSettings>
  settingKey: string
  title: string
  subtitle?: string
  minimum?: number
  fallback: number
}) {
  const t = useMobileTranslation()
  const [invalid, setInvalid] = useState(false)
  const [open, setOpen] = useState(false)
  const raw = readSetting(host.settings, settingKey)
  const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : fallback
  return (
    <>
      <ListRow
        title={title}
        subtitle={subtitle}
        value={String(value)}
        onPress={() => {
          setInvalid(false)
          setOpen(true)
        }}
        disabled={!host.connected}
      />
      <TextInputModal
        visible={open}
        title={title}
        subtitle={subtitle}
        defaultValue={String(value)}
        keyboardType="number-pad"
        error={
          invalid
            ? t('orcam.invalidInteger', 'Enter a whole number of at least {{minimum}}.', {
                minimum
              })
            : null
        }
        onCancel={() => setOpen(false)}
        onSubmit={(next) => {
          const parsed = Number(next.trim())
          if (!/^\d+$/.test(next.trim()) || !Number.isSafeInteger(parsed) || parsed < minimum) {
            setInvalid(true)
            return
          }
          setOpen(false)
          void host.update({ [settingKey]: parsed })
        }}
      />
    </>
  )
}

export function PreferenceSwitchRow({
  prefKey,
  title,
  subtitle,
  disabled = false
}: {
  prefKey: keyof OrcamPreferences
  title: string
  subtitle?: string
  disabled?: boolean
}) {
  const value = useOrcamPreference(prefKey)
  const booleanValue = typeof value === 'boolean' ? value : false
  return (
    <ListRow
      title={title}
      subtitle={subtitle}
      accessory={
        <MobileSwitch
          accessibilityLabel={title}
          value={booleanValue}
          disabled={disabled || typeof value !== 'boolean'}
          onValueChange={(next) => setOrcamPreference(prefKey, next as never)}
        />
      }
    />
  )
}

export function PreferenceChoiceRow<K extends keyof OrcamPreferences>({
  prefKey,
  title,
  subtitle,
  options
}: {
  prefKey: K
  title: string
  subtitle?: string
  options: readonly { value: OrcamPreferences[K]; label: string }[]
}) {
  const [open, setOpen] = useState(false)
  const value = useOrcamPreference(prefKey)
  const current = options.find((option) => option.value === value)?.label ?? String(value)
  return (
    <>
      <ListRow
        title={title}
        subtitle={subtitle}
        value={current}
        picker
        onPress={() => setOpen(true)}
      />
      <PickerModal
        visible={open}
        title={title}
        options={options.map((option) => ({
          value: String(option.value),
          label: option.label
        }))}
        selected={String(value)}
        onSelect={(next) => {
          setOpen(false)
          const matched = options.find((option) => String(option.value) === next)
          if (matched) {
            setOrcamPreference(prefKey, matched.value)
          }
        }}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

export function PreferenceTextRow<K extends keyof OrcamPreferences>({
  prefKey,
  title,
  subtitle,
  placeholder,
  allowEmpty = true
}: {
  prefKey: K
  title: string
  subtitle?: string
  placeholder?: string
  allowEmpty?: boolean
}) {
  const [open, setOpen] = useState(false)
  const t = useMobileTranslation()
  const value = String(useOrcamPreference(prefKey) ?? '')
  return (
    <>
      <ListRow
        title={title}
        subtitle={subtitle}
        value={value || placeholder || t('common.none', 'Not set')}
        onPress={() => setOpen(true)}
      />
      <TextInputModal
        visible={open}
        title={title}
        subtitle={subtitle}
        defaultValue={value}
        placeholder={placeholder}
        allowEmpty={allowEmpty}
        onCancel={() => setOpen(false)}
        onSubmit={(next) => {
          setOpen(false)
          setOrcamPreference(prefKey, next as never)
        }}
      />
    </>
  )
}
