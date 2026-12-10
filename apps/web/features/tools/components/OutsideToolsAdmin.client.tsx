'use client'
// file: apps/web/features/tools/components/OutsideToolsAdmin.client.tsx
/**
 * The super admin's "Outside tools" screen, shown under Application Settings (`app/page.tsx` places it only
 * for a super admin; the API refuses everyone else regardless). Design and security model:
 * docs/05_Outside_Tools.md. The guide to send developers: packages/tool-sdk/README.md.
 *
 * Stages: (1) load the registered tools; (2) list them with their address, roles, permissions, status and
 * server access, and actions for each; (3) open the registration form for a new tool or a change; (4) after
 * a registration with server access, or a new secret, show the secret once (`ToolSecretNotice`); (5) ask with
 * `U6ConfirmationDialog` before removing a tool or replacing its secret; (6) show a tool's recent activity
 * (`ToolAuditList`).
 *
 * This component owns all the screen's state. Menu changes appear for other people when they next load KR
 * Homebase; the tool list in the menu is read once per page load.
 *
 * Tightened to the Density Contract (DESIGN.md, Nov 14, 2026, web patch 544): one-line header (the guide reference
 * moved into the title's tooltip), 8px card padding, register rows with 1px cell padding and 12px text, an uppercase
 * heading row, 20px row buttons. The Tool column shows the menu icon (the tool's own SVG icon when it has one).
 *
 * Nov 17, 2026 (web patch 564, migration 058): the Roles column adds a "local only" and a "developers only" tag for a
 * tool registered with those options (`ToolRegistrationForm`, Shown row).
 *
 * Nov 21, 2026 (web patch 577): the header links to the private GitHub repository, the source for the kit, guide and
 * changes, and shows the versioned archive stored in R2. GitHub decides who may open the repository; the download
 * button is also available from the developer-facing Feedback panel to people with `developer_tools`.
 *
 * Nov 23, 2026 (web patch 581, the requester): the header's **README First** opens the super admin's help on what each
 * permission hands over (`ToolReadmeFirstDialog`; the registration form opens it too), and each row has **Sandbox
 * secret**: after a confirmation, a sandbox secret for the tool sandbox's made-up sample data (30 days, recorded in the
 * tool's Activity), shown once with the sandbox's address.
 *
 * Nov 24, 2026 (web patch 590, the requester): a tool's buttons (Change, Activity, the secrets, Remove) moved to one
 * line of their own under its facts, so a row is no longer as tall as four stacked buttons and "Sandbox secret" no
 * longer spills out of its button. Each tool is its own `tbody` (`outside-tool`): the facts row (`outside-tool-row`)
 * and the buttons row (`outside-tool-actions-row`), with the rule under the buttons only.
 *
 * Dec 3, 2026 (web patch 642, the requester): a tool whose Show Tool box is unticked has a "not shown" tag.
 *
 * Dec 9, 2026 (web patch 696; B006, the requester: "make individual rows and sections clearly distinguishable without
 * increasing row padding or overall table height"): the tools alternate the ledger's two row colors (each tool's facts
 * and buttons together), a 3px Identifier Blue bar runs down each tool's left edge (the bar of User Settings sections,
 * `PREFERENCE_SECTION_BAR`, copied here because a feature does not import another's files), and the rule under each tool
 * is a hairline at half the line color. Nothing is padded more, so no row is taller.
 *
 * Dec 3, 2026 (web patch 641, the requester): **Open in sandbox** makes a sandbox secret and opens the tool sandbox's page
 * in a new tab with the tool's address, client id and secret filled in (`sandboxLink.ts`). The tab is opened by the press
 * itself, before the secret is made, so the browser does not block it. When it is blocked all the same, the secret is
 * shown as the Sandbox secret button shows it.
 *
 * Dec 3, 2026 (web patch 646, the requester): the Status cell also says whether KR Homebase would stop the tool because
 * of the calls it uses, and **Calls** shows why (`ToolCallWatchList`). It is read after the list, so the screen does not
 * wait for the tools to answer (stage 5 of docs/05_Outside_Tools.md, section 4a).
 *
 * Dec 4, 2026 (web patch 647, the requester; stage 6): the heading's **Plugin calls** switch chooses Watch only or Stop
 * plugins (choosing Stop asks first). A plugin KR Homebase shut down shows **stopped by KR Homebase** with the reason,
 * and turning it back on asks first, because a plugin that was not updated stops again at its next call.
 */

import { useCallback, useEffect, useState } from 'react'
import type { ToolAuditEntry, ToolCallWatchData, ToolCreateBody, ToolRegistration, ToolUpdateBody } from '@krhomebase/contracts'
import { U6ConfirmationDialog } from '@/components/dialogs/U6ConfirmationDialog.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { createTool, deleteTool, fetchToolAudit, fetchToolCallWatch, listTools, makeSandboxSecret, rotateToolSecret, setToolCallCheck, updateTool } from '@/features/tools/api.client'
import ToolAuditList from '@/features/tools/components/ToolAuditList.client'
import ToolCallWatchList from '@/features/tools/components/ToolCallWatchList.client'
import ToolReadmeFirstDialog from '@/features/tools/components/ToolReadmeFirstDialog.client'
import ToolRegistrationForm from '@/features/tools/components/ToolRegistrationForm.client'
import ToolSecretNotice from '@/features/tools/components/ToolSecretNotice.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import ToolSvgIcon from '@/components/ui/ToolSvgIcon.client'
import ToolKitDownload from '@/features/tools/components/ToolKitDownload.client'
import { sandboxOpenAddress } from '@/features/tools/sandboxLink'
import { CALL_CHECK_MODE_WORDS, CALL_STATE_WORDS, stoppedWords } from '@/features/tools/toolCallWords'

/**
 * The private GitHub repository that publishes the tool kit (the requester, Nov 20, 2026). Its front page names the
 * current release; `scripts/Release-ToolSdk.ps1 -PublishTo` fills its local clone. Change it here if the repository
 * moves (for example to a GitHub organization).
 */
const TOOL_SDK_REPOSITORY_URL = 'https://github.com/dwkrueger2/krhomebase-sdk'

/** The list's columns; the row buttons sit on a second row under them (web patch 590). */
const TOOL_COLUMNS = ['Tool', 'Address', 'Roles', 'Permissions', 'Status', 'Server'] as const

/** A secret to show once. */
interface SecretToShow {
  label: string
  clientId: string
  clientSecret: string
  previousValidUntil: string | null
  /** Set for a sandbox secret (sample data only). */
  sandbox?: { address: string; expiresAt: string; secretId: string }
}

/** A change that waits for the super admin to confirm it. */
type PendingConfirm =
  | { kind: 'delete'; tool: ToolRegistration }
  | { kind: 'rotate'; tool: ToolRegistration }
  | { kind: 'sandbox'; tool: ToolRegistration }
  | { kind: 'open-sandbox'; tool: ToolRegistration }
  | { kind: 'turn-on'; tool: ToolRegistration; body: ToolUpdateBody }

/** The confirmation words for each kind of change. */
const CONFIRM_WORDS: Record<PendingConfirm['kind'], { title: (label: string) => string; description: string; confirmLabel: string }> = {
  delete: {
    title: (label) => `Remove ${label}?`,
    description: 'The tool leaves the menu for everyone and its access tokens end now. Its activity record is kept.',
    confirmLabel: 'Remove tool',
  },
  rotate: {
    title: (label) => `New client secret for ${label}?`,
    description: 'A new secret is made and shown once. Choose how long the current secret keeps working.',
    confirmLabel: 'Make new secret',
  },
  sandbox: {
    title: (label) => `Sandbox secret for ${label}?`,
    description:
      "It opens the tool sandbox's made-up sample data only, never firm data, with this tool's permissions and permitted users as they are now. It works for 30 days, is shown once and is recorded in the tool's Activity.",
    confirmLabel: 'Make sandbox secret',
  },
  'open-sandbox': {
    title: (label) => `Open ${label} in the sandbox?`,
    description:
      "The tool sandbox opens in a new tab with the tool's values filled in; press Open tool there. It shows made-up sample data only, never firm data. A new sandbox secret is made for this (30 days) and recorded in the tool's Activity.",
    confirmLabel: 'Open in sandbox',
  },
  'turn-on': {
    title: (label) => `Turn ${label} back on?`,
    description: 'KR Homebase shut this plugin down because the KR Homebase calls it uses changed. Turn it back on once the plugin is updated: if it was not, its next call stops it again.',
    confirmLabel: 'Turn it on',
  },
}

const LAYOUT_STYLES = {
  screen: 'mx-[8px] my-[6px] lg:mx-auto max-w-[1100px] gap-[6px] flex flex-col',
  head: 'gap-[6px] px-[8px] py-[4px] flex items-center justify-between',
  headTitle: 'gap-[10px] flex items-baseline',
  scroller: 'p-[8px] overflow-x-auto',
  cell: 'px-[6px] py-[1px]',
  headCell: 'px-[6px] py-[3px]',
  toolCell: 'gap-[6px] flex items-center',
  actions: 'gap-[3px] flex flex-wrap',
  actionsCell: 'px-[6px] pt-[1px] pb-[3px]',
  overlap: 'mt-[6px] gap-[6px] flex items-center',
  tag: 'ml-[4px] inline-block',
  headActions: 'gap-[6px] flex items-center',
  switchLabel: 'gap-[4px] flex items-center',
} as const

const STYLES = {
  card: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  title: 'm-0 text-[14px] leading-tight font-semibold text-(color:--kr-theme-text)',
  text: 'm-0 text-[12px] leading-tight text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] leading-tight text-(color:--kr-theme-danger)',
  table: 'w-full border-collapse text-[12px] leading-tight',
  th: 'text-left text-[10.5px] font-semibold uppercase tracking-[0.045em] text-(color:--kr-theme-text-muted) bg-(--kr-theme-table-heading-light) border-b border-(--kr-theme-line)',
  td: 'align-top',
  actionsTd: 'border-b border-(--kr-theme-line)/50',
  // B006 (web patch 696): the ledger's row colors, one per tool, alternating.
  toolOdd: 'bg-(--kr-theme-table-row-background-1)',
  toolEven: 'bg-(--kr-theme-table-row-background-2)',
  // The User Settings section bar (PREFERENCE_SECTION_BAR), on the first cell of both of a tool's rows.
  toolBar: 'border-l-[3px] border-l-(--kr-theme-accent2)',
  nowrap: 'whitespace-nowrap',
  toolIcon: 'size-[18px] shrink-0 text-(color:--kr-theme-text)',
  mono: 'font-mono text-[11px]',
  badgeOn: 'px-[5px] rounded-[2px] bg-(--kr-theme-success)/15 text-[11px] text-(color:--kr-theme-success) font-semibold',
  badgeStop: 'px-[5px] rounded-[2px] bg-(--kr-theme-danger)/15 text-[11px] text-(color:--kr-theme-danger) font-semibold',
  badgeOff: 'px-[5px] rounded-[2px] bg-(--kr-theme-muted-surface) text-[11px] text-(color:--kr-theme-text-muted) font-semibold',
  headButton: 'h-[24px] px-[8px] rounded-[2px] border cursor-pointer text-[12px] font-semibold leading-tight disabled:cursor-wait disabled:opacity-65',
  button: 'h-[20px] px-[6px] rounded-[2px] border cursor-pointer whitespace-nowrap text-[11px] font-semibold leading-tight disabled:cursor-wait disabled:opacity-65',
  plain: 'border-(--kr-theme-line) bg-transparent text-(color:--kr-theme-text)',
  primary: 'border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-(color:--kr-theme-text-inverse)',
  danger: 'border-(--kr-theme-danger) bg-transparent text-(color:--kr-theme-danger)',
  field: 'px-[6px] py-[4px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  switchText: 'text-[12px] leading-tight font-semibold text-(color:--kr-theme-text-muted)',
  switchField: 'h-[24px] px-[4px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] text-(color:--kr-theme-text) disabled:cursor-wait disabled:opacity-65',
  kitLink: 'text-[12px] leading-tight text-(color:--kr-theme-text-muted) underline hover:text-(color:--kr-theme-orange)',
} as const

/** The badge colors for what was found about a tool's calls. */
const callBadge = (state: ToolCallWatchData['tools'][number]['state']) => (state === 'ok' ? STYLES.badgeOn : state === 'would_stop' ? STYLES.badgeStop : STYLES.badgeOff)

/**
 * Renders the outside-tools screen.
 *
 * @returns A `<section data-kr-id="OutsideToolsAdmin">`.
 */
export default function OutsideToolsAdmin() {
  const [tools, setTools] = useState<ToolRegistration[] | null>(null)
  const [loadError, setLoadError] = useState('')
  // The form: closed (undefined), new tool (null) or the tool being changed.
  const [editing, setEditing] = useState<ToolRegistration | null | undefined>(undefined)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [secret, setSecret] = useState<SecretToShow | null>(null)
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [confirmError, setConfirmError] = useState('')
  const [overlapHours, setOverlapHours] = useState(24)
  const [audit, setAudit] = useState<{ label: string; entries: ToolAuditEntry[] } | null>(null)
  const [readmeOpen, setReadmeOpen] = useState(false)
  // Whether KR Homebase would stop each tool, and the tool whose panel is open.
  const [watch, setWatch] = useState<ToolCallWatchData | null>(null)
  const [watchToolId, setWatchToolId] = useState('')
  // The switch (stage 6): Stop plugins waits for this dialog; a failed change shows its message.
  const [stopAsk, setStopAsk] = useState(false)
  const [switchBusy, setSwitchBusy] = useState(false)
  const [switchError, setSwitchError] = useState('')

  // Stage 1: load the list.
  const reload = useCallback(async () => {
    const result = await listTools()
    if (result.ok) {
      setTools(result.data.tools)
      setLoadError('')
    } else {
      setLoadError(result.message)
    }
    // The tools are asked for their lists here, which can take seconds; a failure only leaves the badges out.
    const calls = await fetchToolCallWatch()
    setWatch(calls.ok ? calls.data : null)
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  /** Stage 3: saves the form, then shows the secret when one was made. */
  async function handleSave(body: ToolCreateBody | ToolUpdateBody): Promise<void> {
    setSaving(true)
    setFormError('')
    // A plugin KR Homebase shut down is turned back on only after the super admin confirms.
    if (editing?.stoppedAt && editing.status === 'disabled' && (body as ToolUpdateBody).status === 'active') {
      setSaving(false)
      setConfirmError('')
      setConfirm({ kind: 'turn-on', tool: editing, body: body as ToolUpdateBody })
      return
    }
    if (editing) {
      const result = await updateTool(editing.id, body as ToolUpdateBody)
      setSaving(false)
      if (!result.ok) return setFormError(result.message)
    } else {
      const result = await createTool(body as ToolCreateBody)
      setSaving(false)
      if (!result.ok) return setFormError(result.message)
      if (result.data.clientSecret) {
        setSecret({ label: result.data.tool.label, clientId: result.data.tool.clientId, clientSecret: result.data.clientSecret, previousValidUntil: null })
      }
    }
    setEditing(undefined)
    await reload()
  }

  /** Stage 5: runs the confirmed removal or secret replacement. */
  async function handleConfirm(): Promise<void> {
    if (!confirm) return
    setConfirmBusy(true)
    setConfirmError('')
    if (confirm.kind === 'delete') {
      const result = await deleteTool(confirm.tool.id)
      setConfirmBusy(false)
      if (!result.ok) return setConfirmError(result.message)
      // A removed tool can no longer be changed: close its registration form if it is open.
      if (editing?.id === confirm.tool.id) setEditing(undefined)
    } else if (confirm.kind === 'turn-on') {
      const result = await updateTool(confirm.tool.id, confirm.body)
      setConfirmBusy(false)
      if (!result.ok) return setConfirmError(result.message)
      setEditing(undefined)
      await reload()
    } else if (confirm.kind === 'sandbox' || confirm.kind === 'open-sandbox') {
      // Opened here, while the press still counts, so the browser allows it; the address follows with the secret.
      const tab = confirm.kind === 'open-sandbox' ? window.open('about:blank', '_blank') : null
      if (tab) tab.opener = null
      const result = await makeSandboxSecret(confirm.tool.id)
      setConfirmBusy(false)
      if (!result.ok) {
        tab?.close()
        return setConfirmError(result.message)
      }
      const data = result.data
      if (tab) {
        tab.location.replace(sandboxOpenAddress({ sandboxAddress: data.sandboxAddress, toolAddress: confirm.tool.entryUrl, clientId: data.clientId, sandboxSecret: data.sandboxSecret }))
      } else {
        // Shown to copy when it was asked for, or when the browser blocked the new tab.
        setSecret({ label: confirm.tool.label, clientId: data.clientId, clientSecret: data.sandboxSecret, previousValidUntil: null, sandbox: { address: data.sandboxAddress, expiresAt: data.expiresAt, secretId: data.secretId } })
      }
    } else {
      const result = await rotateToolSecret(confirm.tool.id, overlapHours)
      setConfirmBusy(false)
      if (!result.ok) return setConfirmError(result.message)
      setSecret({ label: confirm.tool.label, clientId: confirm.tool.clientId, clientSecret: result.data.clientSecret, previousValidUntil: result.data.previousSecretValidUntil })
    }
    setConfirm(null)
    await reload()
  }

  /** Stage 6: loads and shows a tool's recent activity. */
  async function showAudit(tool: ToolRegistration): Promise<void> {
    const result = await fetchToolAudit(tool.id)
    if (result.ok) setAudit({ label: tool.label, entries: result.data.entries })
    else setLoadError(result.message)
  }

  /** Saves the switch. Watch only is saved at once; Stop plugins asks first (`stopAsk`). */
  async function saveSwitch(mode: 'watch' | 'stop'): Promise<void> {
    setSwitchBusy(true)
    setSwitchError('')
    const result = await setToolCallCheck(mode)
    setSwitchBusy(false)
    if (!result.ok) return setSwitchError(result.message)
    setStopAsk(false)
    await reload()
  }

  const watchOf = (toolId: string) => watch?.tools.find((item) => item.toolId === toolId)
  const watchedTool = tools?.find((tool) => tool.id === watchToolId)
  const watchedItem = watchOf(watchToolId)

  return (
    <section className={LAYOUT_STYLES.screen} data-kr-id="OutsideToolsAdmin">
      {/* Screen heading: what this is, where developers get the kit, and the registration action */}
      <div className={`${LAYOUT_STYLES.head} ${STYLES.card}`} data-kr-element="outside-tools-header">
        <div className={LAYOUT_STYLES.headTitle}>
          <h2 className={STYLES.title} title="The private GitHub repository contains the kit, developer guide and changes; access is granted to developer GitHub accounts there.">
            Plugins
          </h2>
          {/* Private repository source and current versioned archive from R2. */}
          <a
            href={TOOL_SDK_REPOSITORY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={STYLES.kitLink}
            title="The private GitHub repository contains the kit, developer guide and changes. Give developers access through GitHub."
            data-kr-element="outside-tools-kit-link"
          >
            Private kit repository on GitHub
          </a>
          <ToolKitDownload />
        </div>
        <div className={LAYOUT_STYLES.headActions}>
          {/* The switch of stage 6: watch only, or stop plugins whose calls changed */}
          {watch && (
            <label className={LAYOUT_STYLES.switchLabel} title={CALL_CHECK_MODE_WORDS[watch.mode].title}>
              <span className={STYLES.switchText}>Plugin calls</span>
              <select
                className={STYLES.switchField}
                value={watch.mode}
                disabled={switchBusy}
                data-kr-element="outside-tools-call-check"
                onChange={(event) => {
                  if (event.target.value === 'stop') {
                    setSwitchError('')
                    setStopAsk(true)
                  } else void saveSwitch('watch')
                }}
              >
                <option value="watch">{CALL_CHECK_MODE_WORDS.watch.label}</option>
                <option value="stop" disabled={!watch.checkReady}>{CALL_CHECK_MODE_WORDS.stop.label}{watch.checkReady ? '' : ' (needs migration 115)'}</option>
              </select>
            </label>
          )}
          <button type="button" className={`${STYLES.headButton} ${STYLES.plain}`} onClick={() => setReadmeOpen(true)} data-kr-element="outside-tools-readme-first" title="What each permission and setting hands over, and what to check before approving a tool">
            README First
          </button>
          <button type="button" className={`${STYLES.headButton} ${STYLES.primary}`} onClick={() => { setFormError(''); setEditing(null) }} disabled={editing !== undefined}>
            Register plugin
          </button>
        </div>
      </div>

      {loadError && <p className={STYLES.error} role="alert">{loadError}</p>}
      {switchError && !stopAsk && <p className={STYLES.error} role="alert">{switchError}</p>}
      {secret && <ToolSecretNotice {...secret} onDone={() => setSecret(null)} />}
      {editing !== undefined && (
        <ToolRegistrationForm key={editing?.id ?? 'new'} tool={editing} busy={saving} error={formError} onSave={(body) => void handleSave(body)} onCancel={() => setEditing(undefined)} onShowReadme={() => setReadmeOpen(true)} />
      )}
      {audit && <ToolAuditList label={audit.label} entries={audit.entries} onClose={() => setAudit(null)} />}
      {watch && watchedTool && watchedItem && <ToolCallWatchList label={watchedTool.label} item={watchedItem} recording={watch.recording} onClose={() => setWatchToolId('')} />}
      <ToolReadmeFirstDialog open={readmeOpen} onClose={() => setReadmeOpen(false)} />

      {/* Registered tools: hidden while the registration form is open, so a tool cannot be removed or changed from the
          list while it is being edited (the requester, Nov 15, 2026) */}
      {editing === undefined && (
      <div className={`${STYLES.card} ${LAYOUT_STYLES.scroller}`} data-kr-id={'registered-outside-tool-list'}>
        {tools === null ? (
          loadError ? null : <RainbowBusySpinner busy hideWhenIdle={false} label="Loading tools..." size={18} />
        ) : tools.length === 0 ? (
          <p className={STYLES.text}>No plugins are registered.</p>
        ) : (
          <table className={STYLES.table}>
            <thead>
              <tr>
                {TOOL_COLUMNS.map((name) => (
                  <th key={name} className={`${LAYOUT_STYLES.headCell} ${STYLES.th}`}>{name}</th>
                ))}
              </tr>
            </thead>
            {/* One tbody per tool: its facts on the first row, its buttons on the second (web patch 590) */}
            {tools.map((tool, toolAt) => (
              <tbody key={tool.id} className={toolAt % 2 === 0 ? STYLES.toolOdd : STYLES.toolEven} data-kr-element="outside-tool">
                <tr data-kr-element="outside-tool-row">
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.toolBar}`}>
                    {/* Tool: its menu icon (own SVG, else built-in), label and client id */}
                    <div className={LAYOUT_STYLES.toolCell}>
                      {tool.iconSvg ? (
                        <ToolSvgIcon svg={tool.iconSvg} className={STYLES.toolIcon} fallback={<KRHomebaseIcon name={tool.icon} className={STYLES.toolIcon} />} />
                      ) : (
                        <KRHomebaseIcon name={tool.icon} className={STYLES.toolIcon} />
                      )}
                      <div>
                        <div className="font-semibold">{tool.label}</div>
                        <div className={STYLES.mono}>{tool.clientId}</div>
                      </div>
                    </div>
                  </td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.mono}`}>{tool.origin}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`} title="Anyone holding any one of these roles sees the tool">
                    {tool.allowedRoles.join(', ')}
                    {!tool.showInMenu && <span className={`${LAYOUT_STYLES.tag} ${STYLES.badgeOff}`} title="Show Tool is unticked: the tool is in nobody's menu (it is not switched off)" data-kr-element="tool-tag-not-shown">not shown</span>}
                    {tool.localOnly && <span className={`${LAYOUT_STYLES.tag} ${STYLES.badgeOff}`} title="Shown only under pnpm dev" data-kr-element="tool-tag-local-only">local only</span>}
                    {tool.developersOnly && <span className={`${LAYOUT_STYLES.tag} ${STYLES.badgeOff}`} title="Shown only to people who hold developer_tools read" data-kr-element="tool-tag-developers-only">developers only</span>}
                    {tool.sandboxOnly && <span className={`${LAYOUT_STYLES.tag} ${STYLES.badgeOff}`} title="Uses the tool sandbox only: KR Homebase treats it as not there (its Sandbox secret still works)" data-kr-element="tool-tag-sandbox-only">sandbox only</span>}
                  </td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                    {/* Each permission stays whole on its line ("tool-registration:read" never breaks at its hyphen) */}
                    {tool.scopes.length
                      ? tool.scopes.map((scope, index) => <span key={scope} className={STYLES.nowrap}>{scope}{index < tool.scopes.length - 1 ? ', ' : ''}</span>)
                      : 'none'}
                  </td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                    <span className={tool.status === 'active' ? STYLES.badgeOn : STYLES.badgeOff}>{tool.status}</span>
                    {/* Shut down by KR Homebase (stage 6): why, in the tooltip */}
                    {tool.stoppedAt && tool.status === 'disabled' && (
                      <span className={`${LAYOUT_STYLES.tag} ${STYLES.nowrap} ${STYLES.badgeStop}`} title={`Stopped ${new Date(tool.stoppedAt).toLocaleString()}: ${stoppedWords(tool.stoppedBecause)}`} data-kr-element="tool-tag-stopped">
                        stopped by KR Homebase
                      </span>
                    )}
                    {/* Calls: whether KR Homebase would stop the tool (it stops none) */}
                    {watchOf(tool.id) && (
                      <span className={`${LAYOUT_STYLES.tag} ${STYLES.nowrap} ${callBadge(watchOf(tool.id)!.state)}`} title={CALL_STATE_WORDS[watchOf(tool.id)!.state].title} data-kr-element="tool-tag-calls">
                        {CALL_STATE_WORDS[watchOf(tool.id)!.state].badge}
                      </span>
                    )}
                  </td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{tool.serverAccessEnabled ? (tool.hasSecret ? 'on' : 'on, no secret') : 'off'}</td>
                </tr>
                <tr data-kr-element="outside-tool-actions-row">
                  <td colSpan={TOOL_COLUMNS.length} className={`${LAYOUT_STYLES.actionsCell} ${STYLES.actionsTd} ${STYLES.toolBar}`}>
                    {/* Row actions: one line under the tool's facts, so the buttons no longer stack and widen the row */}
                    <div className={LAYOUT_STYLES.actions}>
                      <button type="button" className={`${STYLES.button} ${STYLES.plain}`} onClick={() => { setFormError(''); setEditing(tool) }}>Change</button>
                      <button type="button" className={`${STYLES.button} ${STYLES.plain}`} onClick={() => void showAudit(tool)}>Activity</button>
                      {watchOf(tool.id) && <button type="button" className={`${STYLES.button} ${STYLES.plain}`} onClick={() => setWatchToolId(tool.id)} title="The KR Homebase calls this plugin uses: would KR Homebase stop it, and why?" data-kr-element="outside-tool-calls">Calls</button>}
                      {tool.serverAccessEnabled && (
                        <button type="button" className={`${STYLES.button} ${STYLES.plain}`} onClick={() => { setConfirmError(''); setOverlapHours(24); setConfirm({ kind: 'rotate', tool }) }}>
                          {tool.hasSecret ? 'New secret' : 'Make secret'}
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${STYLES.button} ${STYLES.plain}`}
                        onClick={() => { setConfirmError(''); setConfirm({ kind: 'open-sandbox', tool }) }}
                        title="Opens this tool in the tool sandbox (made-up sample data only) with its values filled in. The tool must trust the sandbox's address."
                        data-kr-element="outside-tool-open-in-sandbox"
                      >
                        Open in sandbox
                      </button>
                      <button
                        type="button"
                        className={`${STYLES.button} ${STYLES.plain}`}
                        onClick={() => { setConfirmError(''); setConfirm({ kind: 'sandbox', tool }) }}
                        title="A secret for the tool sandbox: made-up sample data only, for the developer's testing"
                        data-kr-element="outside-tool-sandbox-secret"
                      >
                        Sandbox secret
                      </button>
                      <button type="button" className={`${STYLES.button} ${STYLES.danger}`} onClick={() => { setConfirmError(''); setConfirm({ kind: 'delete', tool }) }}>Remove</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            ))}
          </table>
        )}
      </div>
      )}

      {/* Confirmation for Stop plugins: from now on KR Homebase shuts plugins down */}
      <U6ConfirmationDialog
        open={stopAsk}
        title="Stop plugins whose calls changed?"
        description={`${CALL_CHECK_MODE_WORDS.stop.title} ${watch ? `Plugins marked "would stop" now: ${watch.tools.filter((item) => item.state === 'would_stop').length}.` : ''} Back to Watch only takes effect within half a minute.`}
        confirmLabel="Stop plugins"
        busy={switchBusy}
        error={switchError}
        onCancel={() => setStopAsk(false)}
        onConfirm={() => void saveSwitch('stop')}
      />

      {/* Confirmation for removing a tool, replacing its secret or turning a stopped tool back on */}
      <U6ConfirmationDialog
        open={confirm !== null}
        title={confirm ? CONFIRM_WORDS[confirm.kind].title(confirm.tool.label) : ''}
        description={confirm ? CONFIRM_WORDS[confirm.kind].description : ''}
        confirmLabel={confirm ? CONFIRM_WORDS[confirm.kind].confirmLabel : ''}
        busy={confirmBusy}
        error={confirmError}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void handleConfirm()}
      >
        {confirm?.kind === 'turn-on' && <p className={STYLES.text}>Why it was stopped: {stoppedWords(confirm.tool.stoppedBecause)}</p>}
        {confirm?.kind === 'rotate' && confirm.tool.hasSecret && (
          <label className={LAYOUT_STYLES.overlap}>
            <span>Current secret keeps working for</span>
            <select className={STYLES.field} value={overlapHours} onChange={(e) => setOverlapHours(Number(e.target.value))}>
              <option value={0}>0 hours (ends now, with its tokens)</option>
              <option value={24}>24 hours</option>
              <option value={72}>72 hours</option>
            </select>
          </label>
        )}
      </U6ConfirmationDialog>
    </section>
  )
}
