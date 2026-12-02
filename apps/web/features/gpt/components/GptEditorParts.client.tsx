'use client'
// file: apps/web/features/gpt/components/GptEditorParts.client.tsx
/**
 * Pieces both GPT connection editors draw (the Gemini editor and the shared OpenAI / Cloudflare editor), moved out of
 * the old `M0_GeminiEditSettingsCard` and `GptSelectedConnectionCard`, which repeated them: the editor props, a
 * field (the old `.field` label: label text, then the field, then any help, flowing inline), the connection id line
 * with Copy, the credential status line, the Enabled switch, the action row, and the readiness status, spinner and
 * result well.
 *
 * Exact old look, a stated exception (the requester, Nov 14, 2026: 'make exception for the style of this feature and
 * bring it over exactly as it is implemented in the old project'); see DESIGN.md Feature variations.
 *
 * Changed from the old editors: the readiness status line with Copy shows in both editors (the old shared card did
 * not show it); the copy button is the shared `KRCopyButton`.
 *
 * Dec 2, 2026 (web patch 611, the requester): the result well shows the sentence sent and the model's reply, both in
 * quotes, with a button that copies the reply as JSON. Web patch 612: a failed check shows the same well, for every
 * provider: what was sent, the kind of problem, what to do, the provider's words and the code, with the same button.
 */

import type { ReactNode } from 'react'
import type { GptCredentialStatus, GptModelSettings, GptReadinessData } from '@krhomebase/contracts'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import GptInfoTip from '@/features/gpt/components/GptInfoTip.client'
import { LAYOUT_STYLES, STYLES } from '@/features/gpt/components/gptPanelStyles'
import { diagnosisLabel, diagnosisLines, type GptProblem } from '@/features/gpt/gptDiagnosis'
import { credentialStatusText, readinessJson, readinessQuote, type GptCredentialDraft, type GptEditorBusy, type GptModelRow } from '@/features/gpt/gptGatewayRows'

/** What the page gives an editor (old `GptSelectedConnectionCardProps`). The page owns every value and handler. */
export interface GptEditorProps {
  model: GptModelRow
  settings: GptModelSettings
  credential: GptCredentialDraft
  credentialStatus: GptCredentialStatus | null
  readiness: GptReadinessData | null
  /** Why the last check failed, when the API explained it (web patch 612). */
  readinessProblem?: GptProblem | null
  /** Safe readiness status text shown beneath the action row. */
  readinessStatus: string
  busy: GptEditorBusy
  /** True when the current non-secret settings match the last successful save. */
  settingsSaved: boolean
  updateSetting: <K extends keyof GptModelSettings>(key: K, value: GptModelSettings[K]) => void
  updateModel: (model: string) => void
  updateCredential: <K extends keyof GptCredentialDraft>(key: K, value: GptCredentialDraft[K]) => void
  checkReadiness: () => void
  saveCredential: () => void
  saveSettings: () => void
  loadUsageReport: () => void
  /** Copies the safe readiness status and response details. */
  copyReadiness: () => void
  onDelete: () => void
  /** Web patch 606: true while the form differs from what was saved or a key is typed (enables Discard Changes). */
  hasUnsavedWork?: boolean
  /** Web patch 606: puts the form back to its saved values and clears a typed key. */
  discardChanges?: () => void
  /** Web patch 606: asks, then removes the connection's saved key (the dense editors show it while a key is saved). */
  onRemoveKey?: () => void
  /** Web patch 607: the "Set as default" box as the form holds it (saved with Save Settings). */
  isDefault?: boolean
  /** Web patch 607: ticks or clears "Set as default". */
  updateDefault?: (value: boolean) => void
  /** Web patch 608: closes the editor (the page asks first when there is unsaved work). */
  onClose?: () => void
}

/**
 * One field of an editor grid (old `<label className={styles.field}>`): the label text (with a space and the help
 * badge when `info` is given), then the field, then optional help text. The old `.field` is a block, so the three flow
 * inline and the field wraps under its label when the column is too narrow for both.
 */
export function GptField({ label, info, help, children, className = '', element }: { label: string; info?: string; help?: ReactNode; children: ReactNode; className?: string; element?: string }) {
  return (
    <label className={`${LAYOUT_STYLES.field} ${className}`} data-kr-element={element}>
      <span className={STYLES.fieldLabel}>
        {label}
        {info ? <>{' '}<GptInfoTip label={info} panel /></> : null}
      </span>
      {children}
      {help ? <small className={STYLES.help}>{help}</small> : null}
    </label>
  )
}

/** The connection id line with Copy, and the credential status line (both editors' header). */
export function GptEditorIdLines({ model, credentialStatus }: Pick<GptEditorProps, 'model' | 'credentialStatus'>) {
  return (
    <>
      {/* Web patch 607: the seven-character code (migration GPT004), the short name to use for this connection. */}
      {model.gptCode ? (
        <div className={`${LAYOUT_STYLES.lineRow} ${STYLES.idLine}`} data-kr-element="gpt-code-display">
          <span>GPT code:</span>
          <code className={STYLES.code}>{model.gptCode}</code>
          <KRCopyButton label="GPT code" title="Copy the GPT code" value={model.gptCode} />
          {model.isDefault ? <span data-kr-element="gpt-code-default-note">· firm default</span> : null}
        </div>
      ) : null}
      {model.krGptConnectionId ? (
        <div className={`${LAYOUT_STYLES.lineRow} ${STYLES.idLine}`} data-kr-element="kr-gpt-connection-id-display">
          <span>kr-gpt-connection-id:</span>
          <code className={STYLES.code}>{model.krGptConnectionId}</code>
          <KRCopyButton label="kr-gpt-connection-id" title="Copy kr-gpt-connection-id" value={model.krGptConnectionId} />
        </div>
      ) : null}
      <p className={`${LAYOUT_STYLES.muted} ${STYLES.muted}`} data-kr-element="gpt-credential-status">Credential status: {credentialStatusText(credentialStatus)}</p>
    </>
  )
}

/** The "Enabled for application modules" switch (kept in the screen only, as before). */
export function GptEnabledSwitch({ settings, updateSetting }: Pick<GptEditorProps, 'settings' | 'updateSetting'>) {
  return (
    <label className={STYLES.switchField}>
      <input checked={settings.enabled} className={STYLES.check} onChange={(event) => updateSetting('enabled', event.target.checked)} type="checkbox" />
      <span>Enabled for application modules</span>
    </label>
  )
}

/**
 * "Set as default" (web patch 607, the requester, Dec 1, 2026), drawn under "Enabled for application modules". Part of
 * the form: Save Settings saves it, and moving the default from another connection asks first (the page).
 */
export function GptDefaultSwitch({ isDefault, updateDefault }: { isDefault: boolean; updateDefault: (value: boolean) => void }) {
  return (
    <label className={STYLES.switchField} data-kr-element="gpt-set-default" title="The firm default model: used where no other model is chosen. Saved with Save Settings.">
      <input checked={isDefault} className={STYLES.check} onChange={(event) => updateDefault(event.target.checked)} type="checkbox" />
      <span>Set as default</span>
    </label>
  )
}

/** The action row. `gemini` uses the Gemini editor's words (Update Settings, Settings saved, Update API Credential). */
export function GptEditorActions(props: GptEditorProps & { variant: 'gemini' | 'shared' }) {
  const { busy, variant, settingsSaved, credential } = props
  const gemini = variant === 'gemini'
  const settingsLabel = gemini ? (busy === 'save' ? 'Updating...' : settingsSaved ? 'Settings saved' : 'Update Settings') : busy === 'save' ? 'Saving...' : 'Save Settings'
  const credentialLabel = gemini ? (busy === 'credential' ? 'Updating Credential...' : 'Update API Credential') : busy === 'credential' ? 'Saving Credential...' : 'Save Credential'
  return (
    <div className={LAYOUT_STYLES.actions} data-kr-element={gemini ? 'gemini-model-actions' : 'gpt-model-actions'}>
      <button className={`${STYLES.button} ${STYLES.primary}`} disabled={busy !== null} onClick={props.checkReadiness} type="button">{busy === 'readiness' ? 'Checking...' : 'Check GPT Readiness'}</button>
      <button
        className={`${STYLES.button} ${gemini && settingsSaved ? STYLES.saved : STYLES.secondary}`}
        disabled={busy !== null || (gemini && settingsSaved)}
        onClick={props.saveSettings}
        title={gemini ? 'Save non-secret Gemini settings such as key name, project metadata, token limit, endpoint, and usage rates.' : undefined}
        type="button"
      >
        {settingsLabel}
      </button>
      <button
        className={`${STYLES.button} ${STYLES.secondary}`}
        disabled={busy !== null || !credential.key}
        onClick={props.saveCredential}
        title={gemini ? 'Encrypt and save the Gemini API credential separately from model settings.' : 'Encrypt and save the credential separately from model settings.'}
        type="button"
      >
        {credentialLabel}
      </button>
      <button className={`${STYLES.button} ${STYLES.ghost}`} disabled={busy !== null} onClick={props.loadUsageReport} type="button">{busy === 'report' ? 'Refreshing...' : 'Refresh Usage Report'}</button>
      <button className={`${STYLES.button} ${STYLES.ghost}`} data-kr-action="delete-gpt-connection" disabled={busy !== null} onClick={props.onDelete} type="button">{busy === 'delete' ? 'Deleting...' : 'Delete Connection'}</button>
    </div>
  )
}

/** Readiness feedback: the status line with Copy, then the spinner while checking, or the result well afterwards. */
export function GptReadinessPanel({ busy, model, readiness, readinessProblem = null, readinessStatus, copyReadiness }: Pick<GptEditorProps, 'busy' | 'model' | 'readiness' | 'readinessProblem' | 'readinessStatus' | 'copyReadiness'>) {
  return (
    <>
      {readinessStatus ? (
        <div aria-live="polite" className={`${LAYOUT_STYLES.readinessStatus} ${STYLES.readinessStatus}`} data-kr-element="gpt-readiness-status">
          <span className={STYLES.readinessText}>{readinessStatus}</span>
          <button className={STYLES.copyButton} onClick={copyReadiness} type="button">Copy</button>
        </div>
      ) : null}
      {/* Readiness feedback: show progress in the same result well that later receives the response. */}
      {busy === 'readiness' ? (
        <div aria-live="polite" className={`${LAYOUT_STYLES.result} ${LAYOUT_STYLES.resultSpinner} ${STYLES.result}`} data-kr-element="gpt-readiness-spinner">
          <RainbowBusySpinner busy hideWhenIdle={false} label={`Checking ${model.displayName} readiness...`} size={18} />
        </div>
      ) : readiness ? (
        <div aria-live="polite" className={`${LAYOUT_STYLES.result} ${STYLES.result}`} data-kr-element="gpt-readiness-result">
          <span className={STYLES.resultSent} data-kr-element="gpt-readiness-sent">Sent: {readinessQuote(readiness.sent)}</span>
          <span className={LAYOUT_STYLES.resultReply} data-kr-element="gpt-readiness-reply">
            <strong className={STYLES.resultStrong}>Readiness Response: {readinessQuote(readiness.text)}</strong>
            <KRCopyButton label="readiness response" title="Copy JSON response" value={readinessJson(readiness)} />
          </span>
          <span className={STYLES.resultLine}>
            {readiness.provider} · {readiness.model} · {readiness.latencyMs ?? '—'} ms · {readiness.usage.totalTokens ?? 0} total tokens · ${Number(readiness.cost.total || 0).toFixed(6)}
          </span>
        </div>
      ) : readinessProblem ? (
        // A failed check: the same well, so every provider reports the same way
        <div aria-live="polite" className={`${LAYOUT_STYLES.result} ${STYLES.result}`} data-kr-element="gpt-readiness-problem">
          {readinessProblem.sent ? <span className={STYLES.resultSent}>Sent: {readinessQuote(readinessProblem.sent)}</span> : null}
          <span className={LAYOUT_STYLES.resultReply}>
            <strong className={STYLES.resultStrong}>Readiness Response: none. {diagnosisLabel(readinessProblem.kind)}</strong>
            <KRCopyButton label="readiness failure" title="Copy JSON response" value={readinessJson(readinessProblem)} />
          </span>
          {diagnosisLines(readinessProblem).map((line, index, lines) => (
            <span className={index === lines.length - 1 ? STYLES.resultLine : STYLES.resultSent} key={line}>{line}</span>
          ))}
        </div>
      ) : null}
    </>
  )
}
