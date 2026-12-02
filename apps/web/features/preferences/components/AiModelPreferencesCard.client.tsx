'use client'
// file: apps/web/features/preferences/components/AiModelPreferencesCard.client.tsx
/**
 * User Settings → Preferences → AI model (web patch 609; the requester, Dec 1, 2026: "The user choice can override the
 * default model in the user settings"). The person chooses which of the firm's AI models their requests use (the
 * billing note is the first), or the firm default. Saved at once as the preference `aiModelCode` (key `ai`; null means
 * the firm default).
 *
 * The list is the API's `GET /v1/gpt/models` (codes and names only). The API decides which model a request uses
 * (`chooseGptModel` in the contracts, shared with this card): a chosen model that was removed, or that the GPT Worker
 * cannot call, falls back to the firm default, and the card says so.
 *
 * Web patch 612 (the requester, Dec 2, 2026): the list is `AiModelPicker`, which draws each model's code as a small
 * fixed-width chip; the line under it draws the code the same way.
 *
 * State: the card holds the model list and the change in flight; the provider owns the saved value.
 */

import { useEffect, useState } from 'react'
import { chooseGptModel, type GptModelChoicesData } from '@krhomebase/contracts'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { fetchGptModels, gptErrorSentence } from '@/features/gpt/api.client'
import { L } from '@/lib/KRUtilities'
import { usePreferences } from '../PreferencesProvider.client'
import AiModelPicker, { withCodeChips, type AiModelOption } from './AiModelPicker.client'

const STYLES = {
  label: 'text-[12px] font-[600] text-(color:--kr-theme-text)',
  hint: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
} as const

const LAYOUT_STYLES = {
  body: 'gap-[4px] grid',
  row: 'gap-x-[6px] flex flex-wrap items-center',
} as const

/** The value of "Firm default" in the list. */
const FIRM_DEFAULT = ''

/** The hint under the list: which model is used now, and why. */
export function aiModelHint(models: GptModelChoicesData | null, code: string | null): string {
  if (!models) return ''
  const chosen = chooseGptModel(models.models, code)
  if (!chosen.model) return 'No AI model is set up yet. A super admin chooses the firm default on the GPT Model Gateway.'
  if (code && chosen.source === 'firm-default') return `Your chosen model is no longer offered, so the firm default is used: ${chosen.model.gptCode} ${chosen.model.name}.`
  return `Used now: ${chosen.model.gptCode} ${chosen.model.name}.`
}

/** The AI model card. */
export default function AiModelPreferencesCard() {
  const { data, save } = usePreferences()
  const saved = data.preferences.aiModelCode
  const [models, setModels] = useState<GptModelChoicesData | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // The firm's models, read once.
  useEffect(() => {
    let cancelled = false
    fetchGptModels()
      .then((found) => {
        if (!cancelled) setModels(found)
      })
      .catch((caught: unknown) => {
        L(`[AI_MODEL_PREFS:61] models not read error=${caught instanceof Error ? caught.message : 'unknown'}`)
        if (!cancelled) setLoadError(gptErrorSentence(caught, 'The AI models could not be read.'))
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function change(value: string): Promise<void> {
    const next = value === FIRM_DEFAULT ? null : value
    if (next === saved) return
    setSaving(true)
    setError(null)
    try {
      await save({ aiModelCode: next })
    } catch (caught) {
      L(`[AI_MODEL_PREFS:78] save failed error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setError('Your AI model was not saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  const firmDefault = models?.models.find((model) => model.isDefault)
  const savedMissing = saved !== null && models !== null && !models.models.some((model) => model.gptCode === saved)
  const codes = [...(models?.models ?? []).map((model) => model.gptCode), ...(savedMissing ? [saved!] : [])]
  const options: AiModelOption[] = [
    { value: FIRM_DEFAULT, text: firmDefault ? `Firm default (${firmDefault.gptCode} ${firmDefault.name})` : 'Firm default' },
    ...(models?.models ?? []).map((model) => ({ value: model.gptCode, text: `${model.gptCode} ${model.name}${model.ready ? '' : ' (not checked yet)'}${model.usable ? '' : ' (cannot be used)'}`, disabled: !model.usable })),
    ...(savedMissing ? [{ value: saved!, text: `${saved} (no longer offered)` }] : []),
  ]

  return (
    <KRModuleCard className={PREFERENCE_SECTION_BAR} krId="user-ai-model-preferences" note="The AI model your requests use, such as the billing note." title="AI model">
      {/* AI model: the person's own, or the firm default (web patch 609) */}
      <div className={LAYOUT_STYLES.body}>
        <div className={LAYOUT_STYLES.row} data-kr-element="ai-model-row">
          <label className={STYLES.label} htmlFor="user-ai-model">
            Model
          </label>
          <AiModelPicker codes={codes} disabled={!models || saving} id="user-ai-model" onChange={(value) => void change(value)} options={options} value={saved ?? FIRM_DEFAULT} />
          {saving ? <RainbowBusySpinner busy hideWhenIdle={false} label="Saving..." size={14} /> : null}
        </div>
        {error || loadError ? (
          <p className={STYLES.error} role="alert">
            {error ?? loadError}
          </p>
        ) : (
          <p className={STYLES.hint}>{models ? withCodeChips(aiModelHint(models, saved), codes) : 'Reading the firm\'s AI models...'}</p>
        )}
      </div>
    </KRModuleCard>
  )
}
