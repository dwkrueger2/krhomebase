'use client'
// file: apps/web/features/gpt/components/GptEditorParts.client.tsx
/**
 * Pieces both GPT connection editors draw (the Gemini editor and the shared OpenAI / Cloudflare editor), moved out of
 * the old `M0_GeminiEditSettingsCard` and `GptSelectedConnectionCard`, which repeated them: the editor props, the
 * connection id line with Copy, the credential status line, the Enabled switch, and the readiness status, spinner and
 * result well. (The field and action row of the two old editors went with them, web patch 613.)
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

import type { GptCredentialStatus, GptModelSettings, GptReadinessData } from '@krhomebase/contracts'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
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
