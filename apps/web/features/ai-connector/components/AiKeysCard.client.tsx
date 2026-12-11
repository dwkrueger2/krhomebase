'use client'
// file: apps/web/features/ai-connector/components/AiKeysCard.client.tsx
/**
 * User Settings → Preferences → AI keys (web patch 701, API patch 135; plan `docs/24_AI_Connector_Plan.md`; the
 * requester, Dec 10, 2026: "Every staff member should make the keys", "I want them to choose the label ... an info mark
 * that asks them to keep this label really pretty short").
 *
 * A person makes a key for their Claude or ChatGPT: a label (drawn on every entry the key makes, "AI · Dan's GPT") and
 * how long it lasts. The key is shown once, with the steps to connect it; KR Homebase keeps only its hash. The list
 * shows each key's state, entries and last use, with **Entries** (the wipe report, then the wipe in
 * `U6ConfirmationDialog`: entries a person changed are kept) and **Revoke**. A super admin may list everyone's keys.
 * A key works only while its owner is signed in to KR Homebase.
 *
 * **Download Claude skill** (the requester, Dec 11, 2026): while the new key is shown, the browser builds a Claude skill
 * ZIP holding the key, the instructions and a small script (contracts `aiPersonalSkillZip`), for Claude in the browser
 * or the Desktop app. The key goes only into that file; nothing is sent.
 *
 * **How to use, limits and markers** (the requester, Dec 11, 2026: "I don't like how the AI keys doesn't really give any
 * instructions"; "If Key is revoked the user gets 1 Week to delete entries in bulk, otherwise they can chose to delete
 * entries in the last 30 days"): `AiKeysWalkthrough` shows the steps above the form (open until the person has an active key), Make
 * key says why it waits (no label yet, or every open key used), and **Entries** follows the key's wipe window from the
 * API (`wipeOpen`, `wipeClosesAt`): older entries are removed one at a time in the WorkStream. The two confirmations
 * carry their own markers, `u6-confirmation-dialog-RevokeAIKey` and `u6-confirmation-dialog-DeleteAIEntries`.
 *
 * **The suggested label** (the requester, Dec 11, 2026): the Label box starts with the API's `suggestedLabel`, the first
 * name, "API Key" and the next number ("Dan API Key_3"), so Make key is ready at once; typing replaces it.
 *
 * State: the list, the key just made (until the person closes it), and the open confirmation.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { AI_KEY_DAYS, AI_KEY_DEFAULT_DAYS, AI_KEY_LABEL_MAX, AI_KEY_LABEL_MIN, AI_KEY_WIPE_AFTER_END_DAYS, AI_KEY_WIPE_DAYS, aiBadgeWords, aiPersonalSkillFileName, aiPersonalSkillZip, type AiKey, type AiKeyCreatedData, type AiKeysData, type AiKeyWipeData } from '@krhomebase/contracts'
import U6ConfirmationDialog from '@/components/dialogs/U6ConfirmationDialog.client'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import { L } from '@/lib/KRUtilities'
import { AiKeysWalkthrough } from './AiKeysWalkthrough.client'
import { AiConnectorApiError, createAiKey, fetchAiKeys, revokeAiKey, wipeAiKeyEntries } from '../api.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[12.5px] font-[600] text-(color:--kr-theme-text)',
  input: 'px-[3px] py-[2px] h-[22px] w-[180px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12.5px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:opacity-60',
  select: 'px-[2px] py-[2px] h-[22px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12.5px] text-(color:--kr-theme-text) disabled:opacity-60',
  info: 'inline-flex h-[16px] w-[16px] cursor-help items-center justify-center text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-text)',
  make: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-[0.56]',
  quiet: 'min-h-[22px] px-[6px] py-[1px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-semibold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-[0.56]',
  danger: 'min-h-[22px] px-[6px] py-[1px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-danger) bg-transparent text-[12px] font-semibold text-(color:--kr-theme-danger) disabled:cursor-not-allowed disabled:opacity-[0.56]',
  hint: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
  notice: 'rounded-[3px] border border-(--kr-theme-orange) bg-(--kr-theme-muted-surface) text-[12px] text-(color:--kr-theme-text)',
  noticeTitle: 'm-0 text-[12.5px] font-[800] text-(color:--kr-theme-text)',
  token: 'px-[3px] py-[2px] h-[22px] min-w-0 flex-1 rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) font-mono text-[12px] text-(color:--kr-theme-text)',
  step: 'm-0 text-[12px] leading-tight text-(color:--kr-theme-text)',
  code: 'font-mono text-[11.5px]',
  table: 'w-full border-collapse text-[12px] leading-tight text-(color:--kr-theme-text)',
  th: 'border-b border-(--kr-theme-line) text-left text-[10.5px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  thNumber: 'border-b border-(--kr-theme-line) text-center text-[10.5px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  td: 'border-b border-(--kr-theme-line)',
  tdNumber: 'border-b border-(--kr-theme-line) text-right tabular-nums',
  badge: 'rounded-[3px] border border-(--kr-theme-accent2) text-[11px] font-[700] text-(color:--kr-theme-accent2)',
  stateActive: 'font-[700] text-(color:--kr-theme-success)',
  stateOther: 'font-[700] text-(color:--kr-theme-text-muted)',
  list: 'm-0 max-h-[180px] overflow-auto text-[12px] leading-tight',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  body: 'gap-[6px] grid',
  row: 'gap-x-[3px] gap-y-[3px] flex flex-wrap items-center',
  group: 'gap-x-[6px] gap-y-[3px] flex flex-wrap items-center',
  notice: 'p-[6px] gap-[4px] grid',
  tokenRow: 'gap-x-[3px] flex items-center',
  steps: 'm-0 pl-[16px] gap-[2px] grid',
  cell: 'px-[3px] py-[1px]',
  actions: 'gap-x-[3px] flex justify-end',
  badge: 'px-[3px] py-[0px]',
  list: 'pl-[16px] mt-[4px]',
} as const

/** "Dec 10, 2026", or a dash. */
function dateWords(iso: string | null): string {
  if (!iso) return '—'
  const at = new Date(iso)
  return Number.isNaN(at.getTime()) ? '—' : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/** The state as words. */
function stateWords(key: AiKey): string {
  if (key.state === 'active') return 'Active'
  if (key.state === 'expired') return 'Ended'
  return key.revokedReason === 'runaway' ? 'Stopped (too many refused calls)' : 'Revoked'
}

/** A label the API will take: 2 to 24 characters on one line, without < or > (contracts `AiKeyLabel`). */
export function aiKeyLabelProblem(label: string): string | null {
  const text = label.trim()
  if (text.length < AI_KEY_LABEL_MIN) return `Type a label of ${AI_KEY_LABEL_MIN} to ${AI_KEY_LABEL_MAX} characters to make a key.`
  if (text.length > AI_KEY_LABEL_MAX) return `Keep the label to ${AI_KEY_LABEL_MAX} characters.`
  if (/[\r\n\t<>]/.test(text)) return 'The label may not hold < or >.'
  return null
}

/** Why Entries cannot remove a key's entries together, or null when it can (the key's wipe window from the API). */
export function wipeClosedWords(key: AiKey): string | null {
  if (key.entryCount === 0) return 'This key has made no entries.'
  if (!key.wipeOpen) return `This key stopped more than ${AI_KEY_WIPE_AFTER_END_DAYS} days ago. Remove its entries one at a time in the WorkStream.`
  return null
}

/** What Entries reaches: the last 30 days, and for a stopped key until when. */
export function wipeReachWords(key: AiKey): string {
  const until = key.wipeClosesAt ? ` Open until ${dateWords(key.wipeClosesAt)} (${AI_KEY_WIPE_AFTER_END_DAYS} days after the key stopped).` : ''
  return `Entries made in the last ${AI_KEY_WIPE_DAYS} days that nobody changed.${until}`
}

/** A failure as a sentence. */
function sentence(caught: unknown, fallback: string): string {
  return caught instanceof AiConnectorApiError ? caught.message : fallback
}

/** The wipe dialog's list: removed and kept entries. */
function WipeReport({ report }: { report: AiKeyWipeData }) {
  return (
    <div data-kr-element="ai-key-wipe-report">
      <p className={STYLES.step}>
        {report.removed.length} {report.removed.length === 1 ? 'entry' : 'entries'} will be removed. {report.kept.length} kept because a person changed {report.kept.length === 1 ? 'it' : 'them'}.
      </p>
      <ul className={`${LAYOUT_STYLES.list} ${STYLES.list}`}>
        {report.removed.map((entry) => (
          <li key={entry.wsid}>
            Remove {entry.wsid} · {entry.clientNumber ?? '—'} · {entry.title}
          </li>
        ))}
        {report.kept.map((entry) => (
          <li key={entry.wsid}>
            Keep {entry.wsid} · {entry.title} ({entry.keptBecause.join(', ')})
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Saves the personal Claude skill for the key just made (built here; the key goes nowhere else). */
function downloadClaudeSkill(created: AiKeyCreatedData, origin: string): void {
  const zip = aiPersonalSkillZip({ origin, token: created.token, label: created.key.label })
  const address = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }))
  const link = document.createElement('a')
  link.href = address
  link.download = aiPersonalSkillFileName(created.key.label)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(address), 1000)
  L(`[AI_KEYS:121] personal skill downloaded key=${created.key.id}`)
}

/** The key just made: shown once, with the steps to connect it and the Claude skill to download. */
function NewKeyNotice({ created, origin, onClose }: { created: AiKeyCreatedData; origin: string; onClose: () => void }) {
  return (
    <div className={`${LAYOUT_STYLES.notice} ${STYLES.notice}`} data-kr-element="ai-key-new" role="status">
      <p className={STYLES.noticeTitle}>Your key for {created.key.label}. Copy it now: it is shown only this once.</p>
      <div className={LAYOUT_STYLES.tokenRow}>
        <input aria-label="The new AI key" className={STYLES.token} readOnly value={created.token} onFocus={(event) => event.currentTarget.select()} />
        <KRCopyButton label="Copy key" value={created.token} />
      </div>
      <ol className={LAYOUT_STYLES.steps}>
        <li className={STYLES.step}>
          <b>Claude (browser or Desktop app):</b> press <b>Download Claude skill</b>. In Claude, Settings → Capabilities: allow code execution to reach{' '}
          <span className={STYLES.code}>{origin.replace(/^https?:\/\//, '')}</span>, then upload the ZIP under Skills. The file holds your key: keep it to yourself.
        </li>
        <li className={STYLES.step}>
          <b>Claude Code:</b> <span className={STYLES.code}>claude mcp add --transport http krhomebase {origin}/mcp --header &quot;Authorization: Bearer &lt;your key&gt;&quot;</span>
        </li>
        <li className={STYLES.step}>
          <b>ChatGPT:</b> in a custom GPT, add an Action from <span className={STYLES.code}>{origin}/openapi.json</span>, with API key authentication (Bearer) and this key.
        </li>
        <li className={STYLES.step}>
          The setup page and the skill are at <span className={STYLES.code}>{origin}/connector</span>. The key works only while you are signed in to KR Homebase.
        </li>
      </ol>
      <div className={LAYOUT_STYLES.actions}>
        <button className={STYLES.quiet} data-kr-action="ai-key-download-skill" onClick={() => downloadClaudeSkill(created, origin)} title="A Claude skill with this key in it, for Claude in the browser or the Desktop app" type="button">
          Download Claude skill
        </button>
        <button className={STYLES.quiet} data-kr-action="ai-key-new-close" onClick={onClose} type="button">
          I saved it
        </button>
      </div>
    </div>
  )
}

/** See the file comment. */
export default function AiKeysCard() {
  const [data, setData] = useState<AiKeysData | null>(null)
  const [everyone, setEveryone] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  // True once the person typed in the Label box: the suggested label no longer replaces what they wrote.
  const [labelEdited, setLabelEdited] = useState(false)
  const [days, setDays] = useState<number>(AI_KEY_DEFAULT_DAYS)
  const [making, setMaking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<AiKeyCreatedData | null>(null)
  const [revoking, setRevoking] = useState<AiKey | null>(null)
  const [wiping, setWiping] = useState<{ key: AiKey; report: AiKeyWipeData | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | undefined>(undefined)
  const [helpOpen, setHelpOpen] = useState<boolean | null>(null)
  const loadSeq = useRef(0)

  // A label typed and not made yet, or a key not yet copied, is work that leaving would lose. The suggested label alone
  // is not: it is filled in by the card.
  useReportUnsavedChanges('ai-keys', (labelEdited && label.trim() !== (data?.suggestedLabel ?? '') && label.trim().length > 0) || created !== null)

  // The Label box starts with the suggested label ("Dan API Key_3"; the requester, Dec 11, 2026), and takes the next
  // one after each key made, until the person types their own.
  useEffect(() => {
    if (!labelEdited && data?.suggestedLabel) setLabel(data.suggestedLabel)
  }, [data?.suggestedLabel, labelEdited])

  const load = useCallback(async (all: boolean) => {
    // Only the latest read is drawn: ticking Everyone's keys twice quickly must not leave the first answer on screen.
    const seq = ++loadSeq.current
    try {
      const read = await fetchAiKeys(all)
      if (seq !== loadSeq.current) return
      setData(read)
      setLoadError(null)
    } catch (caught) {
      if (seq !== loadSeq.current) return
      L(`[AI_KEYS:153] list not read error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setLoadError(sentence(caught, 'Your AI keys could not be read.'))
    }
  }, [])

  useEffect(() => {
    void load(everyone)
  }, [load, everyone])

  async function make(): Promise<void> {
    setMaking(true)
    setError(null)
    try {
      const made = await createAiKey({ label: label.trim(), days: days as 30 | 90 | 180 })
      setCreated(made)
      setLabel('')
      setLabelEdited(false)
      await load(everyone)
    } catch (caught) {
      L(`[AI_KEYS:171] make failed error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setError(sentence(caught, 'The key was not made. Try again.'))
    } finally {
      setMaking(false)
    }
  }

  async function confirmRevoke(): Promise<void> {
    if (!revoking) return
    setBusy(true)
    setDialogError(undefined)
    try {
      await revokeAiKey(revoking.id)
      // The key just shown no longer works once revoked: its notice (and its skill download) goes too.
      if (created?.key.id === revoking.id) setCreated(null)
      setRevoking(null)
      await load(everyone)
    } catch (caught) {
      setDialogError(sentence(caught, 'The key was not revoked. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  async function openWipe(key: AiKey): Promise<void> {
    setWiping({ key, report: null })
    setDialogError(undefined)
    try {
      const report = await wipeAiKeyEntries(key.id, false)
      setWiping({ key, report })
    } catch (caught) {
      setDialogError(sentence(caught, 'The entries could not be read.'))
    }
  }

  async function confirmWipe(): Promise<void> {
    if (!wiping) return
    // The report could not be read (its error shows): the button reads Close and closes.
    if (!wiping.report || !wiping.report.removed.length) {
      setWiping(null)
      setDialogError(undefined)
      return
    }
    setBusy(true)
    setDialogError(undefined)
    try {
      const done = await wipeAiKeyEntries(wiping.key.id, true)
      setWiping({ key: wiping.key, report: done })
      await load(everyone)
      setWiping(null)
    } catch (caught) {
      setDialogError(sentence(caught, 'The entries were not removed. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  const labelProblem = aiKeyLabelProblem(label)
  const origin = data?.connectorOrigin ?? 'https://ai.krhomebase.com'
  // Open keys are counted only on the person's own list (Everyone's keys holds other people's).
  const openKeys = !everyone && data ? data.keys.filter((key) => key.state === 'active').length : 0
  const maxOpen = data?.limits.maxOpen ?? 5
  const full = !everyone && openKeys >= maxOpen
  const makeBlocked = full ? `You have ${maxOpen} keys open. Revoke one to make another.` : labelProblem
  // Open until the person has a working key (a list of revoked keys alone still needs the steps).
  const showHelp = helpOpen ?? (data !== null && !data.keys.some((key) => key.state === 'active'))

  return (
    <KRModuleCard
      className={PREFERENCE_SECTION_BAR}
      krId="user-ai-keys"
      note="Keys let your own Claude or ChatGPT add Email, Phone call and Note entries to the WorkStream for you, while you are signed in."
      title="AI keys"
    >
      {/* AI keys: how to use them, make one, see it once, the list (web patches 701 and 702) */}
      <div className={LAYOUT_STYLES.body}>
        <AiKeysWalkthrough onToggle={() => setHelpOpen(!showHelp)} open={showHelp} origin={origin} />
        <div className={LAYOUT_STYLES.group} data-kr-element="ai-key-make-row">
          <span className={LAYOUT_STYLES.row}>
            <label className={STYLES.label} htmlFor="ai-key-label">
              Label
            </label>
            <span aria-label="Keep the label short" className={STYLES.info} role="img" title={`Keep it short (${AI_KEY_LABEL_MAX} characters at most): it is shown on every entry the key makes, for example "${aiBadgeWords("Dan's GPT")}".`}>
              <KRHomebaseIcon className="h-[13px] w-[13px]" name="info" />
            </span>
            <input className={STYLES.input} disabled={making} id="ai-key-label" maxLength={AI_KEY_LABEL_MAX} onChange={(event) => {
                setLabel(event.target.value)
                setLabelEdited(true)
              }} placeholder="Type a short label" value={label} />
          </span>
          <span className={LAYOUT_STYLES.row}>
            <label className={STYLES.label} htmlFor="ai-key-days">
              Lasts
            </label>
            <select className={STYLES.select} disabled={making} id="ai-key-days" onChange={(event) => setDays(Number(event.target.value))} value={days}>
              {AI_KEY_DAYS.map((count) => (
                <option key={count} value={count}>
                  {count} days
                </option>
              ))}
            </select>
          </span>
          <button className={STYLES.make} data-kr-action="ai-key-make" disabled={makeBlocked !== null || making} onClick={() => void make()} title={makeBlocked ?? 'Make a key; it is shown once'} type="button">
            Make key
          </button>
          {making ? <RainbowBusySpinner busy hideWhenIdle={false} label="Making..." size={14} /> : null}
          {label.trim() && !labelProblem ? <span className={STYLES.hint}>Shown as {aiBadgeWords(label.trim())}</span> : null}
          {!making && makeBlocked ? <span className={STYLES.hint} data-kr-element="ai-key-make-blocked">{makeBlocked}</span> : null}
          {!making && !makeBlocked && !full && data && !everyone ? <span className={STYLES.hint}>{openKeys} of {maxOpen} open</span> : null}
        </div>
        {error ? (
          <p className={STYLES.error} role="alert">
            {error}
          </p>
        ) : null}
        {created ? <NewKeyNotice created={created} onClose={() => setCreated(null)} origin={origin} /> : null}

        {data?.isSuperAdmin ? (
          <label className={`${LAYOUT_STYLES.row} ${STYLES.label}`} title="Super admins only: list every staff member's keys, to revoke one or remove its entries">
            <input checked={everyone} data-kr-action="ai-keys-everyone" onChange={(event) => setEveryone(event.target.checked)} type="checkbox" />
            Everyone&apos;s keys
          </label>
        ) : null}

        {loadError ? (
          <p className={STYLES.error} role="alert">
            {loadError}
          </p>
        ) : !data ? (
          <RainbowBusySpinner busy hideWhenIdle={false} label="Reading your keys..." size={14} />
        ) : data.keys.length === 0 ? (
          <p className={STYLES.hint}>No keys yet.</p>
        ) : (
          <table className={STYLES.table} data-kr-element="ai-keys-list">
            <thead>
              <tr>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Badge</th>
                {everyone ? <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Owner</th> : null}
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Key</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>State</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.thNumber}`}>Entries</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Last used</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Ends</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`} />
              </tr>
            </thead>
            <tbody>
              {data.keys.map((key) => (
                <tr data-kr-element="ai-key-row" key={key.id}>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                    <span className={`${LAYOUT_STYLES.badge} ${STYLES.badge}`}>{aiBadgeWords(key.label)}</span>
                  </td>
                  {everyone ? <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{key.ownerName}</td> : null}
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.code}`}>…{key.hint}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${key.state === 'active' ? STYLES.stateActive : STYLES.stateOther}`}>{stateWords(key)}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.tdNumber}`}>{key.entryCount}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{dateWords(key.lastUsedAt)}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{dateWords(key.state === 'revoked' ? key.revokedAt : key.expiresAt)}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                    <span className={LAYOUT_STYLES.actions}>
                      <button className={STYLES.quiet} data-kr-action="ai-key-wipe" disabled={wipeClosedWords(key) !== null} onClick={() => void openWipe(key)} title={wipeClosedWords(key) ?? `See the entries this key made, and remove them together. ${wipeReachWords(key)}`} type="button">
                        Entries
                      </button>
                      {key.state === 'active' ? (
                        <button className={STYLES.danger} data-kr-action="ai-key-revoke" onClick={() => setRevoking(key)} type="button">
                          Revoke
                        </button>
                      ) : null}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Revoking..."
        confirmLabel="Revoke key"
        krId="RevokeAIKey"
        description={revoking ? `${aiBadgeWords(revoking.label)} stops working at once. Its entries stay in the WorkStream; Entries can remove those nobody changed for ${AI_KEY_WIPE_AFTER_END_DAYS} days after this.` : ''}
        error={dialogError}
        onCancel={() => {
          setRevoking(null)
          setDialogError(undefined)
        }}
        onConfirm={() => void confirmRevoke()}
        open={revoking !== null}
        title="Revoke this key?"
      />
      <U6ConfirmationDialog
        busy={busy || (wiping !== null && wiping.report === null && !dialogError)}
        busyLabel={wiping?.report ? 'Removing...' : 'Reading the entries...'}
        confirmLabel={wiping?.report?.removed.length ? 'Remove entries' : 'Close'}
        description={wiping ? `The entries ${aiBadgeWords(wiping.key.label)} made. ${wipeReachWords(wiping.key)} Removing cannot be undone; an entry a person edited, commented on, billed or gave a task stays, and older entries are removed one at a time in the WorkStream.` : ''}
        error={dialogError}
        krId="DeleteAIEntries"
        onCancel={() => {
          setWiping(null)
          setDialogError(undefined)
        }}
        onConfirm={() => void confirmWipe()}
        open={wiping !== null}
        title="Remove this key's entries?"
      >
        {wiping?.report ? <WipeReport report={wiping.report} /> : null}
      </U6ConfirmationDialog>
    </KRModuleCard>
  )
}
