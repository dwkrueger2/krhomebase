'use client'
// file: apps/web/features/gpt/components/GptConnectionEditor_v2.client.tsx
/**
 * The denser OpenAI Direct and Cloudflare AI Gateway connection editor (`_v2`; the requester, Dec 1, 2026: "fix the
 * layout issues ... modeling the first", the Gemini editor `GptGeminiEditor_v2.client.tsx`). The original it replaced,
 * `GptConnectionEditor.client.tsx`, was removed on Dec 2, 2026 (web patch 613, the requester).
 *
 * Same props and behavior and every value of the original: "Selected connection", the title, the model, the connection
 * id with Copy, the credential status, Enabled; Approved API key reference, Credential type, Credential key or value
 * (never returned), Max output tokens, Temperature, Top P, Top K, the three rates, System instruction, Config 1 to 3
 * (named Cloudflare account ID and Gateway ID for a gateway connection), the future content storage switch; the five
 * actions; the readiness feedback. Marker `data-kr-element="gpt-model-editor"` and its `data-kr-*` attributes kept.
 *
 * Laid out as the Gemini editor (`GptDenseEditorParts`): the original header, then labels beside fields in a ruled
 * column, two pairs a row from 1024px; every help text an info tip (the original's help lines overflowed into the
 * next column); Temperature, Top P and Top K on one row, the rates on one row; 22px fields, 24px buttons.
 *
 * Added beside the original:
 *  - The model id can be changed in place with the pencil, as in the Gemini editor (the page's `updateModel`). An info
 *    tip beside the pencil says the id must be exactly the one Cloudflare (or OpenAI) lists (web patch 604).
 *  - **Thinking level** for a gateway model run by an outside provider (`openai/...`, `anthropic/...`): the GPT Worker
 *    sends it as `reasoning_effort` (repository patch 83). Temperature and Top P are not sent to those models, so
 *    their boxes are greyed for them, as Gemini 3.7 Flash's are.
 *  - The key box has hold-to-show and Upload .txt (the Gemini editor's).
 *  - The save button turns grey ("Settings saved") while nothing has changed since the last save, as the Gemini
 *    editor's does.
 *
 * Web patch 605 (the requester, Dec 1, 2026), a Cloudflare AI Gateway connection only:
 *  - **INFO** under "Enabled for application modules" opens `GptGatewayInfoDialog`: the GPT and Cloudflare docs, the
 *    route the connection uses now, and what each gateway field does (Credential type above all).
 *  - **Use a saved provider key.** The GPT Worker uses the Workers AI binding unless a key is saved for the connection
 *    (`callCloudflareGateway`). Off (the start when no key is saved), the key box, Upload .txt, Credential type,
 *    Cloudflare account ID and Save Credential are greyed, since the binding uses none of them. On, they can be filled
 *    and the key saved. While a key is saved the switch stays on and is locked.
 *
 * Web patch 606 (the requester, Dec 1, 2026): INFO is the word alone, white on dark orange; **Remove Saved Key** sits
 * beside the switch while a key is saved (the page asks first), and afterwards the connection uses the binding again;
 * Save Settings is greyed until the form differs from what was saved, and Discard Changes puts it back.
 *
 * Web patch 607: "Set as default" under Enabled (`GptDefaultSwitch`), and the GPT code line in the header.
 * Web patch 608: Close at the top right (`EditorCloseButton`).
 * Web patch 700: Report beside Close (`GptReportButton`): the model's 7-day failures, opening GPT Performance Reports.
 */

import { useState, type ReactNode } from 'react'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import { DENSE_LAYOUT_STYLES as LAYOUT_STYLES, DENSE_STYLES as STYLES, DenseEditorActions, EditorCloseButton, FieldLabel, InlineNumber, Rate, SecretField } from '@/features/gpt/components/GptDenseEditorParts.client'
import { GptDefaultSwitch, GptEditorIdLines, GptEnabledSwitch, GptReadinessPanel, type GptEditorProps } from '@/features/gpt/components/GptEditorParts.client'
import GptGatewayInfoDialog from '@/features/gpt/components/GptGatewayInfoDialog.client'
import GptInfoTip from '@/features/gpt/components/GptInfoTip.client'
import { LAYOUT_STYLES as HEADER_LAYOUT, STYLES as HEADER_STYLES } from '@/features/gpt/components/gptPanelStyles'
import { numericInput } from '@/features/gpt/gptGatewayRows'
import GptReportButton from '@/features/gpt/components/GptReportButton.client'

export interface GptConnectionEditorV2Props extends GptEditorProps {
  /** Which provider this editor configures (old M1 / M2 wrappers). */
  providerKind: 'openai' | 'cloudflare-ai-gateway'
}

/** The provider names on the orange line. */
const PROVIDER_LABELS = { openai: 'OpenAI Direct', 'cloudflare-ai-gateway': 'Cloudflare AI Gateway' } as const

/** The help texts, shown as info tips. The gateway's are the original's `GATEWAY_FIELDS` (web patch 602). */
const HELP = {
  approvedKey: 'Reference only; the credential value is encrypted before Worker storage.',
  credentialType: 'Examples: api-key, account-id, project-id, gateway-auth-token.',
  key: 'Never returned after save. Save it separately from model settings.',
  gatewayKey: 'Optional. Empty: the model runs through Workers AI (a @cf/... model, or a gateway model such as openai/... with keys stored in the gateway). Never returned after save.',
  maxOutput: 'Readiness uses 1024 tokens.',
  thinking: 'Sent to models run by an outside provider through the gateway (openai/..., anthropic/...) as reasoning effort. Minimal is sent as low.',
  notSentThirdParty: 'Not sent to models run by an outside provider through the gateway: they use their own values.',
  notSentGemini37: 'Not sent to Gemini 3.7 Flash; retained as a neutral setting for other providers.',
  topK: 'Used by Gemini; retained as a neutral setting for other providers.',
  accountId: 'Only needed with a saved key: the key then goes to the gateway address of this account.',
  gatewayId: 'Optional for a @cf/... model (blank calls Workers AI directly); needed for every other model.',
  config: 'Optional provider setting.',
  instruction: 'Optional provider-side instruction, sent before each request.',
  // Web patch 604 (the requester, Dec 1, 2026): the tip beside the model's pencil.
  gatewayModel: 'Must be exactly the model id Cloudflare lists, including its prefix: for example openai/gpt-6.2-sol or @cf/meta/llama-3.3-70b-instruct-fp8-fast (as named on its page in the Cloudflare model catalog, developers.cloudflare.com/ai/models).',
  openaiModel: 'Must be exactly the model id OpenAI lists, for example gpt-5 (as named in the OpenAI model list).',
  // Web patch 605: the saved-key switch and the greyed fields.
  ownKey: 'Off: the GPT Worker calls the model through its Workers AI binding and sends no key (Credential type, the key and the account ID are not used). On: enter a provider key and Save Credential; the Worker then sends every request to the gateway address with that key.',
  ownKeyLocked: 'A key is saved for this connection, so the GPT Worker sends every request to the gateway address with it. Remove Saved Key goes back to the Workers AI binding.',
  bindingNoKey: 'Not used: the Workers AI binding needs no key',
} as const

/**
 * A model run by an outside provider through the gateway (`openai/...`, `anthropic/...`); Workers AI models (`@cf/...`,
 * `workers-ai/@cf/...`) are not. The GPT Worker's `isThirdPartyModel` uses the same rule.
 */
function isThirdPartyGatewayModel(model: string): boolean {
  return !model.startsWith('@cf/') && !model.startsWith('workers-ai/')
}

/** One field pair of the grid: a label and its field, placed in reading order. */
interface FieldPair {
  id: string
  text: string
  info?: string
  field: ReactNode
}

/**
 * The denser OpenAI Direct and Cloudflare AI Gateway editor. The page owns every value and handler (`GptEditorProps`);
 * this component owns only the inline model-id edit (and `SecretField` its hold-to-show and file read).
 *
 * @param props - The selected connection, its settings and credential draft, the page's handlers and `providerKind`.
 * @returns `<section data-kr-id="gpt-model-editor-<model>">` with the orange left bar.
 */
export default function GptConnectionEditorV2(props: GptConnectionEditorV2Props) {
  const { model, settings, credential, credentialStatus, providerKind, updateCredential, updateModel, updateSetting } = props
  const [editingModel, setEditingModel] = useState(false)
  const [modelDraft, setModelDraft] = useState(model.model)
  const [infoOpen, setInfoOpen] = useState(false)
  const [ownKeyChosen, setOwnKeyChosen] = useState(false)
  const isGateway = providerKind === 'cloudflare-ai-gateway'
  const hasKey = Boolean(credentialStatus?.hasKey)
  // The gateway route follows a saved key (the GPT Worker's `callCloudflareGateway`); the key fields are greyed while
  // the binding is in use and no key is being entered.
  const ownKey = hasKey || ownKeyChosen
  const keyFieldsOff = isGateway && !ownKey
  const isGemini37Flash = model.model === 'gemini-3.7-flash'
  const thirdParty = isGateway && isThirdPartyGatewayModel(model.model)
  const samplingOff = isGemini37Flash || thirdParty
  const samplingInfo = isGemini37Flash ? HELP.notSentGemini37 : thirdParty ? HELP.notSentThirdParty : undefined

  function commitModel(): void {
    const nextModel = modelDraft.trim()
    if (nextModel) updateModel(nextModel)
    else setModelDraft(model.model)
    setEditingModel(false)
  }

  // Field pairs in reading order; the grid places two a row from 1024px, the second with a little room before it.
  const pairs: FieldPair[] = []
  if (thirdParty) {
    pairs.push({
      id: 'gpt-v2c-thinking',
      text: 'Thinking level',
      info: HELP.thinking,
      field: (
        <select className={STYLES.input} data-kr-element="gpt-thinking-level-row" id="gpt-v2c-thinking" onChange={(event) => updateSetting('thinkingLevel', event.target.value as 'low' | 'medium' | 'high')} value={settings.thinkingLevel === 'minimal' ? 'low' : settings.thinkingLevel || 'medium'}>
          <option value="low">Low</option>
          <option value="medium">Medium (default)</option>
          <option value="high">High</option>
        </select>
      ),
    })
  }
  pairs.push({
    id: 'gpt-v2c-max-output',
    text: 'Max output tokens',
    info: HELP.maxOutput,
    field: <input className={`${STYLES.input} ${STYLES.number}`} data-kr-element="gpt-max-output-row" id="gpt-v2c-max-output" max={8192} min={1} onChange={(event) => updateSetting('maxOutputTokens', Number(event.target.value) || 1)} type="number" value={numericInput(settings.maxOutputTokens)} />,
  })
  // A gateway connection names its gateway first (the value most connections need), then the account.
  const config1: FieldPair = {
    id: 'gpt-v2c-config1',
    text: isGateway ? 'Cloudflare account ID' : 'Config 1',
    info: isGateway ? HELP.accountId : HELP.config,
    field: <input className={STYLES.input} data-kr-element="gpt-config1-row" disabled={keyFieldsOff} id="gpt-v2c-config1" onChange={(event) => updateCredential('config1', event.target.value)} placeholder={isGateway ? 'Only needed with a saved key' : 'Optional provider setting'} value={credential.config1} />,
  }
  const config2: FieldPair = {
    id: 'gpt-v2c-config2',
    text: isGateway ? 'Gateway ID' : 'Config 2',
    info: isGateway ? HELP.gatewayId : HELP.config,
    field: <input className={STYLES.input} data-kr-element="gpt-config2-row" id="gpt-v2c-config2" onChange={(event) => updateCredential('config2', event.target.value)} placeholder={isGateway ? 'The AI Gateway name, for example krhomebase' : 'Optional provider setting'} value={credential.config2} />,
  }
  const approvedKey: FieldPair = {
    id: 'gpt-v2c-approved-key',
    text: 'Approved API key reference',
    info: HELP.approvedKey,
    field: <input className={STYLES.input} data-kr-element="gpt-approved-key-row" id="gpt-v2c-approved-key" onChange={(event) => updateSetting('approvedApiKey', event.target.value)} placeholder="gemini-primary" value={settings.approvedApiKey} />,
  }
  const ownKeySwitch: FieldPair = {
    id: 'gpt-v2c-own-key',
    text: 'Use a saved provider key',
    info: hasKey ? HELP.ownKeyLocked : HELP.ownKey,
    field: (
      <span className={LAYOUT_STYLES.ownKeyRow}>
        <label className={LAYOUT_STYLES.checkRow} data-kr-element="gpt-own-key-row">
          <input checked={ownKey} className={STYLES.check} disabled={hasKey} id="gpt-v2c-own-key" onChange={(event) => setOwnKeyChosen(event.target.checked)} type="checkbox" />
          <span className={STYLES.checkText}>{hasKey ? 'On: a key is saved' : ownKey ? 'On: save a key to use the gateway address' : 'Off: the Workers AI binding, no key'}</span>
        </label>
        {hasKey && props.onRemoveKey ? (
          <button className={STYLES.removeKeyButton} data-kr-action="gpt-remove-saved-key" disabled={props.busy !== null} onClick={props.onRemoveKey} title="Remove the saved key; the connection then uses the Workers AI binding." type="button">
            {props.busy === 'remove-key' ? 'Removing...' : 'Remove Saved Key'}
          </button>
        ) : null}
      </span>
    ),
  }
  if (isGateway) pairs.push(config2, approvedKey, ownKeySwitch, config1)
  else pairs.push(config1, config2)
  pairs.push(
    {
      id: 'gpt-v2c-key-name',
      text: 'Credential type',
      info: HELP.credentialType,
      field: <input className={STYLES.input} data-kr-element="gpt-key-name-row" disabled={keyFieldsOff} id="gpt-v2c-key-name" onChange={(event) => updateCredential('keyName', event.target.value)} placeholder="api-key" value={credential.keyName} />,
    },
    {
      id: 'gpt-v2c-key',
      text: 'Credential key or value',
      info: isGateway ? HELP.gatewayKey : HELP.key,
      field: <SecretField disabled={keyFieldsOff} disabledPlaceholder={HELP.bindingNoKey} element="gpt-api-key-row" hasKey={hasKey} id="gpt-v2c-key" label="credential key" note={isGateway ? HELP.gatewayKey : HELP.key} onChange={(value) => updateCredential('key', value)} value={keyFieldsOff ? '' : credential.key} />,
    },
    ...(isGateway ? [] : [approvedKey]),
    {
      id: 'gpt-v2c-config3',
      text: 'Config 3',
      info: HELP.config,
      field: <input className={STYLES.input} data-kr-element="gpt-config3-row" id="gpt-v2c-config3" onChange={(event) => updateCredential('config3', event.target.value)} placeholder="Optional provider setting" value={credential.config3} />,
    },
  )

  return (
    <section
      aria-label={`Configure ${model.displayName}`}
      className={`${LAYOUT_STYLES.section} ${STYLES.section}`}
      data-kr-component="GptConnectionEditorV2"
      data-kr-element="gpt-model-editor"
      data-kr-gpt-connection-id={model.krGptConnectionId}
      data-kr-gpt-provider={providerKind}
      data-kr-id={`gpt-model-editor-${model.model}`}
      data-kr-record-id={model.id}
    >
      {/* Editor header, as the Gemini editor's: orange line with the provider, title, model with the pencil,
          connection id with Copy, credential status, and the Enabled switch at the right. */}
      <div className={HEADER_LAYOUT.sectionHeader}>
        <div>
          <p className={`${HEADER_LAYOUT.eyebrow} ${HEADER_STYLES.eyebrow}`}>Selected connection · {PROVIDER_LABELS[providerKind]}</p>
          <h3 className={`${HEADER_LAYOUT.heading} ${HEADER_STYLES.editorTitle}`}>{model.displayName}</h3>
          <div className={HEADER_LAYOUT.modelLine}>
            <span className={`${HEADER_LAYOUT.muted} ${HEADER_STYLES.muted}`}>Model: </span>
            {editingModel ? (
              <input
                aria-label="Model identifier"
                autoFocus
                className={HEADER_STYLES.inlineModelInput}
                onBlur={commitModel}
                onChange={(event) => setModelDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitModel()
                  if (event.key === 'Escape') {
                    setModelDraft(model.model)
                    setEditingModel(false)
                  }
                }}
                value={modelDraft}
              />
            ) : (
              <code>{model.model}</code>
            )}
            <button
              aria-label={editingModel ? 'Finish editing model identifier' : 'Edit model identifier'}
              className={HEADER_STYLES.iconButton}
              onClick={() => { if (editingModel) commitModel(); else { setModelDraft(model.model); setEditingModel(true) } }}
              title={editingModel ? 'Finish editing model identifier' : 'Edit model identifier'}
              type="button"
            >
              <KRHomebaseIcons.Pencil className="h-[13px] w-[13px]" />
            </button>
            <GptInfoTip label={isGateway ? HELP.gatewayModel : HELP.openaiModel} panel />
          </div>
          <GptEditorIdLines credentialStatus={credentialStatus} model={model} />
        </div>
        {/* Enabled at the right; for a gateway connection the INFO button under it (web patch 605). */}
        <div className={LAYOUT_STYLES.headerSide}>
          {/* Web patch 608: Close, at the top right. */}
          {props.onClose ? <EditorCloseButton onClose={props.onClose} /> : null}
          {/* Web patch 700: Report, this model's 7-day failures, opening GPT Performance Reports. */}
          <GptReportButton gptCode={model.gptCode} />
          <GptEnabledSwitch settings={settings} updateSetting={updateSetting} />
          {props.updateDefault ? <GptDefaultSwitch isDefault={props.isDefault === true} updateDefault={props.updateDefault} /> : null}
          {isGateway ? (
            <button
              aria-haspopup="dialog"
              className={`${LAYOUT_STYLES.infoButton} ${STYLES.infoButton}`}
              data-kr-action="gpt-gateway-info"
              onClick={() => setInfoOpen(true)}
              title="What each field of a Cloudflare AI Gateway connection does, and the docs"
              type="button"
            >
              INFO
            </button>
          ) : null}
        </div>
      </div>

      {/* Settings: label beside field, two pairs a row from 1024px */}
      <div className={LAYOUT_STYLES.fieldGrid} data-kr-element="gpt-editor-fields">
        {pairs.map((pair, index) => (
          <FieldPairCells index={index} key={pair.id} pair={pair} wide={index === pairs.length - 1 && index % 2 === 0} />
        ))}

        {/* Sampling: Temperature, Top P and Top K on one line */}
        <FieldLabel info={samplingInfo} text="Sampling" />
        <span className={`${LAYOUT_STYLES.ratesRow} ${LAYOUT_STYLES.pairWide}`} data-kr-element="gpt-sampling-row">
          <InlineNumber disabled={samplingOff} id="gpt-v2c-temperature" label="Temperature" max={2} min={0} onChange={(value) => updateSetting('temperature', value)} step={0.1} value={settings.temperature} />
          <InlineNumber disabled={samplingOff} id="gpt-v2c-top-p" label="Top P" max={1} min={0} onChange={(value) => updateSetting('topP', value)} step={0.05} value={settings.topP} />
          <InlineNumber disabled={isGemini37Flash} id="gpt-v2c-top-k" info={HELP.topK} label="Top K" max={100} min={0} onChange={(value) => updateSetting('topK', value)} step={1} value={settings.topK} />
        </span>

        {/* Rates in dollars per one million tokens, on one line */}
        <FieldLabel text="Rates" />
        <span className={`${LAYOUT_STYLES.ratesRow} ${LAYOUT_STYLES.pairWide}`} data-kr-element="gpt-rates-row">
          <Rate id="gpt-v2c-input-rate" label="Input" onChange={(value) => updateSetting('inputRatePerMillion', value)} value={settings.inputRatePerMillion} />
          <Rate id="gpt-v2c-cached-rate" label="Cached input" onChange={(value) => updateSetting('cachedRatePerMillion', value)} value={settings.cachedRatePerMillion} />
          <Rate id="gpt-v2c-output-rate" label="Output" onChange={(value) => updateSetting('outputRatePerMillion', value)} value={settings.outputRatePerMillion} />
        </span>

        {/* System instruction: two lines, the box can be pulled taller */}
        <FieldLabel htmlFor="gpt-v2c-system-instruction" info={HELP.instruction} text="System instruction" />
        <textarea
          className={`${STYLES.input} ${STYLES.textarea} ${LAYOUT_STYLES.pairWide}`}
          data-kr-element="gpt-system-instruction-row"
          id="gpt-v2c-system-instruction"
          onChange={(event) => updateSetting('systemInstruction', event.target.value)}
          placeholder="Optional provider-side instruction"
          rows={2}
          value={settings.systemInstruction}
        />

        {/* Future content storage: off unless the usage schema allows it */}
        <FieldLabel text="Content storage" />
        <label className={`${LAYOUT_STYLES.checkRow} ${LAYOUT_STYLES.pairWide}`} data-kr-element="gpt-content-storage-row">
          <input checked={settings.storePromptAndResponse} className={STYLES.check} onChange={(event) => updateSetting('storePromptAndResponse', event.target.checked)} type="checkbox" />
          <span className={STYLES.checkText}>Allow future prompt/response content storage (not enabled by the usage schema)</span>
        </label>
      </div>

      {/* Actions, then readiness feedback */}
      <DenseEditorActions {...props} credentialDisabled={keyFieldsOff} variant="shared" />
      <GptReadinessPanel busy={props.busy} copyReadiness={props.copyReadiness} model={model} readiness={props.readiness} readinessProblem={props.readinessProblem} readinessStatus={props.readinessStatus} />
      {isGateway ? <GptGatewayInfoDialog hasKey={hasKey} model={model.model} onClose={() => setInfoOpen(false)} open={infoOpen} /> : null}
    </section>
  )
}

/**
 * A label and its field as two grid cells; every second pair's label gets the room after the first pair's field. A
 * last pair left alone on its row (`wide`) takes the rest of the row, so the full-width rows after it start on a row
 * of their own.
 */
function FieldPairCells({ pair, index, wide }: { pair: FieldPair; index: number; wide: boolean }) {
  return (
    <>
      <FieldLabel className={index % 2 === 1 ? LAYOUT_STYLES.secondLabel : ''} htmlFor={pair.id} info={pair.info} text={pair.text} />
      <span className={`${LAYOUT_STYLES.pairField} ${wide ? LAYOUT_STYLES.pairWide : ''}`}>{pair.field}</span>
    </>
  )
}
