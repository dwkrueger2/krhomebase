'use client'
// file: apps/web/features/gpt/components/GptGeminiEditor_v2.client.tsx
/**
 * The Gemini Direct connection editor (`_v2`; the requester, Nov 14, 2026: "more vertically dense but still aesthetic").
 * The original it replaced, `GptGeminiEditor.client.tsx`, was removed on Dec 2, 2026 (web patch 613, the requester).
 *
 * Same props, same behavior, every element and `data-kr-*` marker of the original: "Selected connection · Gemini
 * Direct", the title, "Gemini Model:" with the pencil, the connection id with Copy, the credential status, Enabled,
 * Thinking level, Max output tokens, the Google Cloud project name (config2) and ID (config1), Key Name, the Gemini API
 * key (hold to show, Upload .txt and its note), the three rates, the disabled System instruction, Advanced /
 * administrator settings (endpoint URL, AI Studio link), the five actions and the readiness feedback.
 *
 * Kept at the requester's direction: the 4px Signal Orange left bar and the orange "Selected connection" line. (The
 * Impeccable craft floor lists both an eyebrow and a colored left border as defaults to refuse; `DESIGN.md` marks the
 * eyebrow as intended and this feature's look as a stated exception, and the AGENTS files and `DESIGN.md` outrank
 * Impeccable, so they stay.)
 *
 * What makes it denser (the Density Contract in `DESIGN.md`; Operate mode, density 0.7):
 *  - The header is the original's (the requester, Nov 14, 2026, after seeing the two-line header): orange line, 20px
 *    title, then the Gemini Model, connection id and credential status lines, Enabled at the right. It uses the
 *    original's pieces (`GptEditorIdLines`, `GptEnabledSwitch`) and styles (`gptPanelStyles.ts`); the rest is denser.
 *  - Labels sit beside their fields in a ruled label column, two field pairs to a row from 1024px (one below).
 *  - The key's note and the info texts are tooltips (`GptInfoTip`) instead of lines of their own.
 *  - The three rates share one row; System instruction is one line (it is disabled: "not implemented at this time").
 *  - Fields 22px, buttons 24px, 8px card padding, 3px label-to-field gap, 6px between groups.
 *
 * Dec 1, 2026 (web patch 603): its style maps, `FieldLabel`, `Rate`, the key box and the action row moved, unchanged,
 * to `GptDenseEditorParts.client.tsx`, which the OpenAI / Cloudflare editor `_v2` draws with too.
 *
 * Web patch 607: "Set as default" under Enabled (`GptDefaultSwitch`), and the GPT code line in the header.
 * Web patch 608: Close at the top right (`EditorCloseButton`).
 * Web patch 700: Report beside Close (`GptReportButton`): the model's 7-day failures, opening GPT Performance Reports.
 */

import { useState } from 'react'
import { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import { DENSE_LAYOUT_STYLES as LAYOUT_STYLES, DENSE_STYLES as STYLES, DenseEditorActions, EditorCloseButton, FieldLabel, Rate, SecretField } from '@/features/gpt/components/GptDenseEditorParts.client'
import { GptDefaultSwitch, GptEditorIdLines, GptEnabledSwitch, GptReadinessPanel, type GptEditorProps } from '@/features/gpt/components/GptEditorParts.client'
import { LAYOUT_STYLES as HEADER_LAYOUT, STYLES as HEADER_STYLES } from '@/features/gpt/components/gptPanelStyles'
import { numericInput } from '@/features/gpt/gptGatewayRows'
import GptReportButton from '@/features/gpt/components/GptReportButton.client'

const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'
const KEY_NOTE = 'Key text is read in the browser and sent only through the encrypted save path.'

/**
 * The denser Gemini Direct editor. The page owns every value and handler (`GptEditorProps`); this component owns only
 * the inline model-id edit, the hold-to-show key and the file upload, as the original does.
 *
 * @param props - The selected connection, its settings and credential draft, and the page's handlers.
 * @returns `<section data-kr-id="gpt-model-editor-<model>">` with the orange left bar.
 */
export default function GptGeminiEditorV2(props: GptEditorProps) {
  const { model, settings, credential, credentialStatus, updateCredential, updateModel, updateSetting, busy } = props
  const [editingModel, setEditingModel] = useState(false)
  const [modelDraft, setModelDraft] = useState(model.model)

  function commitModel(): void {
    const nextModel = modelDraft.trim()
    if (nextModel) updateModel(nextModel)
    else setModelDraft(model.model)
    setEditingModel(false)
  }

  const endpoint = settings.endpointUrl || GEMINI_ENDPOINT
  return (
    <section
      aria-label={`Configure ${model.displayName}`}
      className={`${LAYOUT_STYLES.section} ${STYLES.section}`}
      data-kr-component="GptGeminiEditorV2"
      data-kr-element="gpt-model-editor"
      data-kr-gpt-connection-id={model.krGptConnectionId}
      data-kr-gpt-provider="gemini"
      data-kr-id={`gpt-model-editor-${model.model}`}
      data-kr-record-id={model.id}
    >
      {/* Editor header, as the original (the requester, Nov 14, 2026: "move the top 3 lines identifying the model to
          how it looked in the original"): orange line, title, Gemini Model with the pencil, connection id with Copy,
          credential status, and the Enabled switch at the right. Drawn with the original's own pieces and styles. */}
      <div className={HEADER_LAYOUT.sectionHeader}>
        <div>
          <p className={`${HEADER_LAYOUT.eyebrow} ${HEADER_STYLES.eyebrow}`}>Selected connection · Gemini Direct</p>
          <h3 className={`${HEADER_LAYOUT.heading} ${HEADER_STYLES.editorTitle}`}>{model.displayName}</h3>
          <div className={HEADER_LAYOUT.modelLine}>
            <span className={`${HEADER_LAYOUT.muted} ${HEADER_STYLES.muted}`}>Gemini Model: </span>
            {editingModel ? (
              <input
                aria-label="Gemini model identifier"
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
              aria-label={editingModel ? 'Finish editing Gemini model identifier' : 'Edit Gemini model identifier'}
              className={HEADER_STYLES.iconButton}
              onClick={() => { if (editingModel) commitModel(); else { setModelDraft(model.model); setEditingModel(true) } }}
              title={editingModel ? 'Finish editing model identifier' : 'Edit model identifier'}
              type="button"
            >
              <KRHomebaseIcons.Pencil className="h-[13px] w-[13px]" />
            </button>
          </div>
          <GptEditorIdLines credentialStatus={credentialStatus} model={model} />
        </div>
        {/* Enabled, and "Set as default" under it (web patch 607). */}
        <div className={LAYOUT_STYLES.headerSide}>
          {/* Web patch 608: Close, at the top right. */}
          {props.onClose ? <EditorCloseButton onClose={props.onClose} /> : null}
          {/* Web patch 700: Report, this model's 7-day failures, opening GPT Performance Reports. */}
          <GptReportButton gptCode={model.gptCode} />
          <GptEnabledSwitch settings={settings} updateSetting={updateSetting} />
          {props.updateDefault ? <GptDefaultSwitch isDefault={props.isDefault === true} updateDefault={props.updateDefault} /> : null}
        </div>
      </div>

      {/* Settings: label beside field, two pairs a row from 1024px */}
      <div className={LAYOUT_STYLES.fieldGrid} data-kr-element="gpt-editor-fields">
        <FieldLabel htmlFor="gpt-v2-thinking" info="Gemini 3.7 Flash uses low, medium, or high. Minimal is presented as an application option and is sent as low for this model." text="Thinking level" />
        <select className={STYLES.input} data-kr-element="gpt-thinking-level-row" id="gpt-v2-thinking" onChange={(event) => updateSetting('thinkingLevel', event.target.value as 'low' | 'medium' | 'high')} value={settings.thinkingLevel || 'medium'}>
          <option value="low">Low</option>
          <option value="medium">Medium (default)</option>
          <option value="high">High</option>
        </select>
        <FieldLabel className={LAYOUT_STYLES.secondLabel} htmlFor="gpt-v2-max-output" info="The current Gemini 3.7 Flash model maximum is 65,536 output tokens as of August 31, 2026. Readiness remains fixed at 1,024." text="Max output tokens" />
        <input className={`${STYLES.input} ${STYLES.number}`} data-kr-element="gpt-max-output-row" id="gpt-v2-max-output" max={65536} min={1} onChange={(event) => updateSetting('maxOutputTokens', Number(event.target.value) || 1)} type="number" value={numericInput(settings.maxOutputTokens || 65536)} />

        <FieldLabel htmlFor="gpt-v2-project-name" text="Google Cloud project name" />
        <input className={STYLES.input} data-kr-element="gpt-project-name-row" id="gpt-v2-project-name" onChange={(event) => updateCredential('config2', event.target.value)} placeholder="krhomebase" value={credential.config2 || 'krhomebase'} />
        <FieldLabel className={LAYOUT_STYLES.secondLabel} htmlFor="gpt-v2-project-id" text="Google Cloud project ID" />
        <input className={STYLES.input} data-kr-element="gpt-project-id-row" id="gpt-v2-project-id" onChange={(event) => updateCredential('config1', event.target.value)} placeholder="Project ID" value={credential.config1} />

        <FieldLabel htmlFor="gpt-v2-key-name" text="Key Name" />
        <input className={STYLES.input} data-kr-element="gpt-key-name-row" id="gpt-v2-key-name" onChange={(event) => updateCredential('keyName', event.target.value)} placeholder="krhomebase-gemini-key" value={credential.keyName} />
        <FieldLabel className={LAYOUT_STYLES.secondLabel} htmlFor="gpt-v2-api-key" info={KEY_NOTE} text="Gemini API key" />
        <SecretField element="gpt-api-key-row" hasKey={Boolean(credentialStatus?.hasKey)} id="gpt-v2-api-key" label="Gemini API key" note={KEY_NOTE} onChange={(value) => updateCredential('key', value)} value={credential.key} />

        {/* Rates in dollars per one million tokens, on one line */}
        <FieldLabel text="Rates" />
        <span className={`${LAYOUT_STYLES.ratesRow} ${LAYOUT_STYLES.pairWide}`} data-kr-element="gpt-rates-row">
          <Rate id="input-rate" label="Input" onChange={(value) => updateSetting('inputRatePerMillion', value)} value={settings.inputRatePerMillion} />
          <Rate id="cached-input-rate" label="Cached input" onChange={(value) => updateSetting('cachedRatePerMillion', value)} value={settings.cachedRatePerMillion} />
          <Rate id="output-rate" label="Output" onChange={(value) => updateSetting('outputRatePerMillion', value)} value={settings.outputRatePerMillion} />
        </span>

        {/* System instruction: disabled, so one line is enough */}
        <FieldLabel htmlFor="gpt-v2-system-instruction" info="Sending instructions not implemented at this time." text="System instruction" />
        <input
          className={`${STYLES.input} ${LAYOUT_STYLES.pairWide}`}
          data-kr-element="gpt-system-instruction-row"
          disabled
          id="gpt-v2-system-instruction"
          placeholder="Sending instructions not implemented at this time."
          title="Sending instructions not implemented at this time."
          value={settings.systemInstruction}
        />
      </div>

      {/* Advanced / administrator settings: endpoint URL and the AI Studio key page */}
      <details className={`${LAYOUT_STYLES.advanced} ${STYLES.advanced}`}>
        <summary className={STYLES.summary}>Advanced / administrator settings</summary>
        <div className={LAYOUT_STYLES.advancedBody}>
          <FieldLabel htmlFor="gpt-v2-endpoint" text="Gemini endpoint URL" />
          <input className={STYLES.input} id="gpt-v2-endpoint" onChange={(event) => updateSetting('endpointUrl', event.target.value)} value={endpoint} />
          <FieldLabel text="Google AI Studio API keys" />
          <a className={STYLES.link} href="https://aistudio.google.com/api-keys?project=gen-lang-client-0110909039" rel="noreferrer" target="_blank">open key management</a>
        </div>
      </details>

      {/* Actions: the original's five buttons and words, 24px tall */}
      <DenseEditorActions {...props} variant="gemini" />

      {/* Readiness feedback: the original's status line, spinner and orange result well */}
      <GptReadinessPanel busy={busy} copyReadiness={props.copyReadiness} model={model} readiness={props.readiness} readinessProblem={props.readinessProblem} readinessStatus={props.readinessStatus} />
    </section>
  )
}
