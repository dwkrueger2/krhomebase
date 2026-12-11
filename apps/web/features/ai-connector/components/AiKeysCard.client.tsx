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
 * State: the list, the key just made (until the person closes it), and the open confirmation.
 */

import { useCallback, useEffect, useState } from 'react'
import { AI_KEY_DAYS, AI_KEY_DEFAULT_DAYS, AI_KEY_LABEL_MAX, aiBadgeWords, type AiKey, type AiKeyCreatedData, type AiKeysData, type AiKeyWipeData } from '@krhomebase/contracts'
import U6ConfirmationDialog from '@/components/dialogs/U6ConfirmationDialog.client'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import { L } from '@/lib/KRUtilities'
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

/** The key just made: shown once, with the steps to connect it. */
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
          <b>Claude:</b> add a custom connector with the address <span className={STYLES.code}>{origin}/mcp</span> and this key as the Bearer token.
        </li>
        <li className={STYLES.step}>
          <b>ChatGPT:</b> in a custom GPT, add an Action from <span className={STYLES.code}>{origin}/openapi.json</span>, with API key authentication (Bearer) and this key.
        </li>
        <li className={STYLES.step}>
          The setup page and the skill are at <span className={STYLES.code}>{origin}/connector</span>. The key works only while you are signed in to KR Homebase.
        </li>
      </ol>
      <div className={LAYOUT_STYLES.actions}>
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
  const [days, setDays] = useState<number>(AI_KEY_DEFAULT_DAYS)
  const [making, setMaking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<AiKeyCreatedData | null>(null)
  const [revoking, setRevoking] = useState<AiKey | null>(null)
  const [wiping, setWiping] = useState<{ key: AiKey; report: AiKeyWipeData | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState<string | undefined>(undefined)

  // A label typed and not made yet, or a key not yet copied, is work that leaving would lose.
  useReportUnsavedChanges('ai-keys', label.trim().length > 0 || created !== null)

  const load = useCallback(async (all: boolean) => {
    try {
      setData(await fetchAiKeys(all))
      setLoadError(null)
    } catch (caught) {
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
    if (!wiping?.report) return
    if (!wiping.report.removed.length) {
      setWiping(null)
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

  const labelOk = label.trim().length >= 2 && label.trim().length <= AI_KEY_LABEL_MAX
  const origin = data?.connectorOrigin ?? 'https://ai.krhomebase.com'

  return (
    <KRModuleCard
      className={PREFERENCE_SECTION_BAR}
      krId="user-ai-keys"
      note="Keys let your own Claude or ChatGPT add Email, Phone call and Note entries to the WorkStream for you, while you are signed in."
      title="AI keys"
    >
      {/* AI keys: make one, see it once, the list (web patch 701) */}
      <div className={LAYOUT_STYLES.body}>
        <div className={LAYOUT_STYLES.group} data-kr-element="ai-key-make-row">
          <span className={LAYOUT_STYLES.row}>
            <label className={STYLES.label} htmlFor="ai-key-label">
              Label
            </label>
            <span aria-label="Keep the label short" className={STYLES.info} role="img" title={`Keep it short (${AI_KEY_LABEL_MAX} characters at most): it is shown on every entry the key makes, for example "${aiBadgeWords("Dan's GPT")}".`}>
              <KRHomebaseIcon className="h-[13px] w-[13px]" name="info" />
            </span>
            <input className={STYLES.input} disabled={making} id="ai-key-label" maxLength={AI_KEY_LABEL_MAX} onChange={(event) => setLabel(event.target.value)} placeholder="Dan's GPT" value={label} />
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
          <button className={STYLES.make} data-kr-action="ai-key-make" disabled={!labelOk || making} onClick={() => void make()} type="button">
            Make key
          </button>
          {making ? <RainbowBusySpinner busy hideWhenIdle={false} label="Making..." size={14} /> : null}
          {label ? <span className={STYLES.hint}>Shown as {aiBadgeWords(label.trim() || '...')}</span> : null}
        </div>
        {error ? (
          <p className={STYLES.error} role="alert">
            {error}
          </p>
        ) : null}
        {created ? <NewKeyNotice created={created} onClose={() => setCreated(null)} origin={origin} /> : null}

        {data?.isSuperAdmin ? (
          <label className={`${LAYOUT_STYLES.row} ${STYLES.label}`}>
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
                      <button className={STYLES.quiet} data-kr-action="ai-key-wipe" disabled={key.entryCount === 0} onClick={() => void openWipe(key)} title="See the entries this key made, and remove the ones no person changed" type="button">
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
        description={revoking ? `${aiBadgeWords(revoking.label)} stops working at once. Its entries stay in the WorkStream.` : ''}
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
        description={wiping ? `The entries ${aiBadgeWords(wiping.key.label)} made. Removing cannot be undone; an entry a person edited, commented on, billed or gave a task stays.` : ''}
        error={dialogError}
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
