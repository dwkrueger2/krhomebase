'use client'
// file: apps/web/features/gpt/components/GptModelGatewayPage.client.tsx
/**
 * Firm Settings → GPT Model Gateway (Settings plan, stage 7; page id `gpt-model-gateway`; super admin only — the API
 * refuses everyone else). Port of the old `GptModelGatewayWorkspace` with `GptModelsPanel`
 * (`docs/API/Settings_AsIs_Reference.md` section 6). State and calls live in `useGptGateway.client.ts`.
 *
 * What it draws, in the old order:
 *  - **Loading:** "Loading saved GPT model connections…" (`gpt-model-connections-loading`).
 *  - **Cannot be reached** (new): when the API has no GPT Worker binding or secret, or the Worker is not deployed,
 *    "GPT Model Gateway cannot be reached right now" with Try again (`gpt-model-gateway-unavailable`).
 *  - **No connections:** the old card variant: "MODEL CONNECTIONS", "Add Model Connection", its description, Add
 *    connection and the empty Connection / Provider model / State table, then any error line.
 *  - **Connections:** the panel: intro (eyebrow, title, description, Add connection, transport badge), the "Models in
 *    use" ledger, the selected connection's editor (Gemini, or OpenAI / Cloudflare), the usage report (both with the
 *    orange left bar), and the status line.
 *  - The Edit Model Connection dialog (exact old look) and the Delete Connection question (`U6ConfirmationDialog`).
 *
 * Changed from the old page: the transport badge says "Service binding / API and gpt-models-worker" (the old text
 * "Signed + encrypted / Server ↔ gpt-models-worker" no longer describes the transport); the empty-state id is
 * `gpt-model-connections-empty` (the old `p29-` prefix was a prototype number, which the web guide forbids); the
 * old `apiBaseUrl` prop is gone (calls go to the same host).
 *
 * Exact old look, a stated exception (the requester, Nov 14, 2026: 'make exception for the style of this feature and
 * bring it over exactly as it is implemented in the old project'); see DESIGN.md Feature variations. The values are in
 * `gptPanelStyles.ts`; the empty card repeats `GptModelConnectionsCard.module.css` (22px title, 7px table cells).
 *
 * @param props.initialData - Gateway data for the first draw (tests); the page reads it itself when left out.
 * @returns The workspace (`data-kr-id="gpt-model-gateway-workspace"`).
 */

import type { GptGatewayData } from '@krhomebase/contracts'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { useUnloadWarning } from '@/components/shell/useUnloadWarning.client'
import { GPT_UNAVAILABLE_SENTENCE } from '@/features/gpt/api.client'
import GptConnectionDialog from '@/features/gpt/components/GptConnectionDialog.client'
// The denser OpenAI / Cloudflare editor (the requester, Dec 1, 2026), laid out as the Gemini editor `_v2`. The original,
// `GptConnectionEditor.client.tsx` (the old look, ported exactly), is kept unchanged; to go back, import it here instead.
import GptConnectionEditor from '@/features/gpt/components/GptConnectionEditor_v2.client'
import type { GptEditorProps } from '@/features/gpt/components/GptEditorParts.client'
// The proposed denser Gemini editor (the requester, Nov 14, 2026). The original, `GptGeminiEditor.client.tsx` (the old
// look, ported exactly), is kept unchanged; to go back, import it here instead.
import GptGeminiEditor from '@/features/gpt/components/GptGeminiEditor_v2.client'
import GptModelsLedger from '@/features/gpt/components/GptModelsLedger.client'
import GptUsageReport from '@/features/gpt/components/GptUsageReport.client'
import { LAYOUT_STYLES, STYLES } from '@/features/gpt/components/gptPanelStyles'
import { useGptGateway, type GptGatewayState } from '@/features/gpt/useGptGateway.client'

/**
 * The empty card's table (old `.tableWrap`, `.table`, `.table th, .table td`, `.table th`, `.table tbody tr`,
 * `.table tbody tr:hover` and `.empty` of `GptModelConnectionsCard.module.css`), value for value.
 */
const EMPTY_TABLE = {
  viewport: 'overflow-x-auto',
  table: 'min-w-[560px] w-full border-collapse text-[11px]',
  th: 'p-[7px] border-b border-[var(--kr-theme-line,#d7dee5)] text-left text-[10px] uppercase tracking-[.05em] text-[var(--kr-theme-text-muted,#526172)]',
  row: 'cursor-pointer hover:bg-[color-mix(in_srgb,var(--kr-theme-orange,#e45e25)_8%,var(--kr-theme-card-surface,#fff))]',
  td: 'p-[7px] border-b border-[var(--kr-theme-line,#d7dee5)] text-left text-[12px] leading-[1.45] text-[var(--kr-theme-text-muted,#526172)]',
} as const

/** The Add connection button (old trigger variant of `GptModelConnectionsCard`). */
function AddConnectionButton({ state }: { state: GptGatewayState }) {
  return (
    <button className={`${STYLES.button} ${STYLES.primary}`} data-kr-action="open-gpt-model-connection-dialog" data-kr-element="gpt-model-connections-add-button" onClick={() => state.setDialog({ connection: null })} type="button">
      Add connection
    </button>
  )
}

/** The status line (old `.status`, 3px left bar; orange when it reports a failure). */
function StatusLine({ state, element = 'gpt-models-error' }: { state: GptGatewayState; element?: string }) {
  return (
    <p aria-live="polite" className={`${LAYOUT_STYLES.status} ${STYLES.status} ${state.status.error ? STYLES.statusError : ''}`} data-kr-element={element}>
      {state.status.text}
    </p>
  )
}

/** The selected connection's editor: Gemini, or the shared OpenAI / Cloudflare editor (old panel's choice). */
function SelectedEditor({ state }: { state: GptGatewayState }) {
  const { selected, settings, credential } = state
  if (!selected || !settings || !credential) return null
  const props: GptEditorProps = {
    model: selected, settings, credential, credentialStatus: state.credentialStatus, readiness: state.readiness, readinessStatus: state.readinessStatus, readinessProblem: state.readinessProblem, busy: state.busy, settingsSaved: state.settingsSaved,
    updateSetting: state.updateSetting, updateModel: state.updateModel, updateCredential: state.updateCredential,
    checkReadiness: () => void state.checkReadiness(), saveCredential: () => void state.saveCredential(), saveSettings: () => void state.saveSettings(), loadUsageReport: () => void state.loadUsageReport(), copyReadiness: () => void state.copyReadiness(), onDelete: () => state.setConfirmDelete(true),
    // Web patch 606: real change tracking, Discard Changes and Remove Saved Key.
    hasUnsavedWork: state.hasUnsavedWork, discardChanges: state.discardChanges, onRemoveKey: () => state.setConfirmRemoveKey(true),
    // Web patch 607: "Set as default".
    isDefault: state.isDefaultDraft, updateDefault: state.updateDefault,
    // Web patch 608: Close.
    onClose: state.closeEditor,
  }
  // Gemini model identifiers must use the Gemini editor even when an older row was saved with a provider label
  // instead of the normalized connection type.
  if (selected.provider === 'gemini' || selected.model === 'gemini-3.7-flash') return <GptGeminiEditor key={selected.id} {...props} />
  return <GptConnectionEditor key={selected.id} {...props} providerKind={selected.provider === 'openai' ? 'openai' : 'cloudflare-ai-gateway'} />
}

/**
 * The page when the gateway cannot be read (new). `unavailable`: no GPT Worker binding or secret in the API, or the
 * Worker is not deployed or cannot be reached; otherwise another refusal, whose sentence is `detail`.
 */
export function GptUnavailableNotice({ unavailable, detail, onRetry }: { unavailable: boolean; detail: string; onRetry: () => void }) {
  return (
    <section className={`${LAYOUT_STYLES.unavailable} ${STYLES.leftBar}`} data-kr-element="gpt-model-gateway-unavailable" data-kr-id="gpt-model-gateway-unavailable" role="alert">
      <p className={`${LAYOUT_STYLES.eyebrow} ${STYLES.eyebrow}`}>Super Admin · GPT Gateway</p>
      <h2 className={`${LAYOUT_STYLES.heading} ${STYLES.editorTitle}`}>{unavailable ? GPT_UNAVAILABLE_SENTENCE : 'The GPT Model Gateway could not be loaded.'}</h2>
      <p className={`${LAYOUT_STYLES.muted} ${STYLES.muted}`}>{unavailable ? 'The GPT models Worker is not deployed or not connected to the API yet. No connection, key or usage can be shown or changed until it is.' : detail}</p>
      <div className={LAYOUT_STYLES.actions}>
        <button className={`${STYLES.button} ${STYLES.ghost}`} onClick={onRetry} type="button">Try again</button>
      </div>
    </section>
  )
}

export function GptModelGatewayPage({ initialData }: { initialData?: GptGatewayData }) {
  const state = useGptGateway(initialData)
  const { gateway, loadState } = state
  // Web patch 606: unsaved work (a changed form or a typed key) makes the Settings tabs, Back and Log out ask first.
  useReportUnsavedChanges('gpt-model-gateway', state.hasUnsavedWork)
  // Web patch 607: closing or reloading the browser tab with unsaved work shows the browser's own warning.
  useUnloadWarning('gpt-model-gateway', state.hasUnsavedWork, () => [window])

  let body
  if (loadState === 'loading') {
    body = (
      <section aria-label="GPT model connections loading" className={`${LAYOUT_STYLES.shell} ${STYLES.shell}`} data-kr-component="GptModelsPanel" data-kr-id="gpt-model-connections-loading">
        <p className={`${LAYOUT_STYLES.status} ${STYLES.status}`}>Loading saved GPT model connections...</p>
      </section>
    )
  } else if (loadState === 'unavailable' || loadState === 'error' || !gateway) {
    // The gateway could not be read: no Worker, no binding, no network, or a refusal. Nothing else is drawn.
    body = <GptUnavailableNotice detail={state.status.text} onRetry={() => void state.load()} unavailable={loadState === 'unavailable'} />
  } else if (gateway.connections.length === 0) {
    // No saved connections: the old card variant of GptModelConnectionsCard.
    body = (
      <div className={LAYOUT_STYLES.emptyState} data-kr-element="gpt-model-connections-empty-state" data-kr-id="gpt-model-connections-empty">
        <section className={`${LAYOUT_STYLES.shell} ${STYLES.shell}`} data-kr-component="GptModelConnectionsCard" data-kr-element="gpt-model-connections-card">
          <header className={LAYOUT_STYLES.intro}>
            <div>
              <p className={`${LAYOUT_STYLES.eyebrow} ${STYLES.eyebrow}`}>MODEL CONNECTIONS</p>
              <h2 className={`${LAYOUT_STYLES.heading} ${STYLES.cardTitle}`}>Add Model Connection</h2>
              <p className={`${LAYOUT_STYLES.muted} ${STYLES.cardDescription}`}>Save the connection company and exact provider model identifier. New rows remain unconfigured until a successful test response is obtained.</p>
            </div>
            {/* Header actions (old `.headerActions`): Add connection */}
            <div className={LAYOUT_STYLES.cardActions}>
              <AddConnectionButton state={state} />
            </div>
          </header>
          {/* The old card's table: Connection, Provider model, State (empty here by definition) */}
          <div className={EMPTY_TABLE.viewport}>
            <table className={EMPTY_TABLE.table}>
              <thead>
                <tr>
                  <th className={EMPTY_TABLE.th}>Connection</th>
                  <th className={EMPTY_TABLE.th}>Provider model</th>
                  <th className={EMPTY_TABLE.th}>State</th>
                </tr>
              </thead>
              <tbody data-kr-element="rows-container">
                <tr className={EMPTY_TABLE.row}>
                  <td className={EMPTY_TABLE.td} colSpan={3}>No model connections saved yet.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        {state.status.error ? <StatusLine element="gpt-model-connections-error" state={state} /> : null}
      </div>
    )
  } else {
    body = (
      <section aria-label="GPT model connections" className={`${LAYOUT_STYLES.shell} ${STYLES.shell}`} data-kr-component="GptModelsPanel" data-kr-element="gpt-models-panel" data-kr-id="gpt-models-panel">
        {/* Intro: title and description, Add connection, transport badge */}
        <div className={LAYOUT_STYLES.intro} data-kr-element="gpt-models-intro">
          <div>
            <p className={`${LAYOUT_STYLES.eyebrow} ${STYLES.eyebrow}`}>Super Admin · GPT Gateway</p>
            <h2 className={`${LAYOUT_STYLES.heading} ${STYLES.title}`}>Model connections</h2>
            <p className={`${LAYOUT_STYLES.muted} ${STYLES.muted}`}>Select a provider connection, adjust its provider-neutral controls, save the approved application settings, or send the readiness prompt through the secure Worker boundary.</p>
          </div>
          <div className={LAYOUT_STYLES.introActions}>
            <AddConnectionButton state={state} />
            <div className={`${LAYOUT_STYLES.transportBadge} ${STYLES.transportBadge}`} data-kr-element="gpt-models-transport-badge">
              <span className={STYLES.transportSmall}>Transport</span>
              <strong className={STYLES.transportStrong}>Service binding</strong>
              <small className={STYLES.transportSmall}>API and gpt-models-worker</small>
            </div>
          </div>
        </div>

        {/* Models in use, then the selected connection's editor and the usage report (orange left bars) */}
        <GptModelsLedger
          onEdit={(row) => state.setDialog({ connection: gateway.connections.find((item) => item.id === row.id) ?? null })}
          onRowSelect={state.selectRow}
          rows={state.rows}
          selectedRowId={state.selected?.id ?? null}
        />
        <SelectedEditor state={state} />
        <GptUsageReport report={gateway.usage} />
        {/* Web patch 608 (the requester): the status line (`gpt-models-status`) is gone; only a failure is shown. */}
        {state.status.error ? <StatusLine element="gpt-models-error" state={state} /> : null}
      </section>
    )
  }

  return (
    <section aria-label="GPT Model Gateway workspace" className={LAYOUT_STYLES.workspace} data-kr-id="gpt-model-gateway-workspace">
      {body}
      {/* Edit Model Connection dialog: mounted only while open, so each opening starts from its connection */}
      {state.dialog ? (
        <GptConnectionDialog
          editConnection={state.dialog.connection}
          key={state.dialog.connection?.id ?? 'new'}
          onClose={() => state.setDialog(null)}
          onDeleted={state.connectionDeleted}
          onSaved={state.connectionSaved}
        />
      ) : null}
      <U6ConfirmationDialog
        busy={state.busy === 'delete'}
        confirmLabel="Delete Connection"
        description={state.selected ? `Delete the ${state.selected.displayName} connection?` : ''}
        onCancel={() => state.setConfirmDelete(false)}
        onConfirm={() => void state.deleteSelected()}
        open={state.confirmDelete}
        title="Delete this connection?"
      />
      {/* Web patch 606: another model was chosen while the open one has unsaved work; it is not opened until this is answered. */}
      <U6ConfirmationDialog
        busy={state.busy === 'save' || state.busy === 'credential'}
        busyLabel="Saving..."
        cancelLabel="Stay"
        confirmLabel="Save Changes"
        description={state.selected && state.pendingRow ? `${state.selected.displayName} has changes that are not saved. Save them or discard them before opening ${state.pendingRow.displayName}.` : ''}
        onCancel={state.stayOnPending}
        onConfirm={() => void state.savePending()}
        onSecondary={state.discardPending}
        open={state.pendingRow !== null}
        secondaryLabel="Discard Changes"
        title="Save changes first?"
      />
      {/* Web patch 607: Save Settings would move the firm default from another connection to this one. */}
      <U6ConfirmationDialog
        busy={state.busy === 'save'}
        busyLabel="Saving..."
        cancelLabel="Cancel save"
        confirmLabel="Yes"
        description={state.selected && state.defaultPrompt ? `${state.defaultPrompt.previous.displayName} is the default model now. Change the default from ${state.defaultPrompt.previous.displayName} to ${state.selected.displayName} and save?` : ''}
        onCancel={state.cancelDefaultChange}
        onConfirm={() => void state.confirmDefaultChange(true)}
        onSecondary={() => void state.confirmDefaultChange(false)}
        open={state.defaultPrompt !== null}
        secondaryLabel="Save without Changing Default"
        title="Change the default model?"
      />
      {/* Web patch 608: Close with unsaved work asks first (the Unsaved Changes Standard). */}
      <U6ConfirmationDialog
        cancelLabel="Stay"
        confirmLabel="Leave"
        description={state.selected ? `${state.selected.displayName} has changes that are not saved. Close the editor and discard them?` : ''}
        onCancel={() => state.setConfirmClose(false)}
        onConfirm={state.leaveAndClose}
        open={state.confirmClose}
        title="Leave without saving?"
      />
      {/* Web patch 606: Remove Saved Key asks first. */}
      <U6ConfirmationDialog
        busy={state.busy === 'remove-key'}
        busyLabel="Removing..."
        confirmLabel="Remove Saved Key"
        description={state.selected ? `Remove the key saved for ${state.selected.displayName}? The GPT Worker then calls the model through the Workers AI binding, with no key of ours. The key cannot be shown again; to use it later, enter and save it again.` : ''}
        onCancel={() => state.setConfirmRemoveKey(false)}
        onConfirm={() => void state.removeSavedKey()}
        open={state.confirmRemoveKey}
        title="Remove the saved key?"
      />
    </section>
  )
}

export default GptModelGatewayPage
