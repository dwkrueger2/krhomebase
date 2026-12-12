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
 * **The Skill column and Update skill** (web patch 704, API patch 138, migration 162; the requester, Dec 12, 2026): the
 * column shows what last used the key, the downloaded skill with its version, Claude Code or ChatGPT, or the version
 * downloaded and not used yet (`aiKeySkill`). A key is never shown twice, so **Update skill** makes a new key with the
 * same label and downloads the current skill with it; the older key works until the new one is first used, and at most
 * `AI_KEY_REPLACE_DAYS` days. It is on the person's own active keys only, and Signal Orange when the skill is out of date.
 *
 * **Buttons that look like buttons** (the requester, Dec 12, 2026: the new key's two buttons "do not show the user that
 * they are clickable"): Download Claude skill is Signal Orange with a download icon and a rainbow border, I saved it is
 * the standard Ledger Slate, and every button here changes under the pointer (DESIGN.md, Buttons, Hover).
 *
 * **Revoked keys, the wastebasket and one label for one key** (web patch 705, API patch 139; the requester, Dec 12, 2026):
 * the list leaves out revoked and replaced keys until **Show Revoked keys** is ticked (`isStoppedKey`). A key with no
 * entries has a wastebasket after Revoke that deletes it; one with entries can only be revoked, because the entries show
 * its label. A label the person already has is refused before the press (contracts `aiKeyLabelTaken`) and by the API.
 *
 * State: the list, the key just made (until the person closes it), and the open confirmation.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { AI_CONNECTOR_SKILL_VERSION, AI_KEY_DAYS, AI_KEY_DEFAULT_DAYS, AI_KEY_LABEL_MAX, AI_KEY_LABEL_MIN, AI_KEY_REPLACE_DAYS, AI_KEY_WIPE_AFTER_END_DAYS, AI_KEY_WIPE_DAYS, aiBadgeWords, aiKeyLabelTaken, aiPersonalSkillFileName, aiPersonalSkillZip, aiSkillIsOlder, type AiKey, type AiKeyCreatedData, type AiKeysData, type AiKeyWipeData } from '@krhomebase/contracts'
import U6ConfirmationDialog from '@/components/dialogs/U6ConfirmationDialog.client'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'
import { L } from '@/lib/KRUtilities'
import { AiKeysWalkthrough } from './AiKeysWalkthrough.client'
import { AiConnectorApiError, createAiKey, deleteAiKey, fetchAiKeys, noteAiSkillDownload, revokeAiKey, wipeAiKeyEntries } from '../api.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[12.5px] font-[600] text-(color:--kr-theme-text)',
  input: 'px-[3px] py-[2px] h-[22px] w-[180px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12.5px] text-(color:--kr-theme-text) outline-none focus:border-(--kr-theme-brand-primary-active) disabled:opacity-60',
  select: 'px-[2px] py-[2px] h-[22px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12.5px] text-(color:--kr-theme-text) disabled:opacity-60',
  info: 'inline-flex h-[16px] w-[16px] cursor-help items-center justify-center text-(color:--kr-theme-text-muted) hover:text-(color:--kr-theme-text)',
  make: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-extrabold text-white transition-[filter,box-shadow] duration-100 enabled:hover:shadow-[0_1px_2px_rgb(0_0_0_/_0.35)] enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-[0.56]',
  // Signal Orange inside a rainbow border (the requester, Dec 12, 2026): two backgrounds, the button's color up to its
  // padding and the spectrum of the busy spinner under its clear 3px border.
  download:
    'min-h-[28px] px-[8px] py-[2px] cursor-pointer whitespace-nowrap rounded-[3px] border-[3px] border-transparent [background:linear-gradient(var(--kr-theme-orange),var(--kr-theme-orange))_padding-box,linear-gradient(90deg,#ff0000,#ff9900,#ffff00,#00cc00,#0066ff,#6600cc)_border-box] text-[12px] font-extrabold text-white transition-[filter,box-shadow] duration-100 hover:shadow-[0_1px_3px_rgb(0_0_0_/_0.4)] hover:brightness-110',
  primary:
    'min-h-[28px] px-[10px] py-[2px] cursor-pointer whitespace-nowrap rounded-[3px] border border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-[12px] font-extrabold text-(color:--kr-theme-text-inverse) transition-colors duration-100 hover:bg-(--kr-theme-button-primary-hover-background)',
  update:
    'min-h-[22px] px-[6px] py-[1px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) text-[12px] font-[700] text-white transition-[filter,box-shadow] duration-100 enabled:hover:shadow-[0_1px_2px_rgb(0_0_0_/_0.35)] enabled:hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-[0.56]',
  quiet: 'min-h-[22px] px-[6px] py-[1px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-semibold text-(color:--kr-theme-text) transition-colors duration-100 enabled:hover:border-(--kr-theme-button-primary-background) enabled:hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-[0.56]',
  trash: 'cursor-pointer rounded-[2px] border border-transparent bg-transparent text-(color:--kr-theme-danger) transition-colors duration-100 hover:border-(--kr-theme-danger) hover:bg-(--kr-theme-muted-surface)',
  danger: 'min-h-[22px] px-[6px] py-[1px] cursor-pointer whitespace-nowrap rounded-[2px] border border-(--kr-theme-danger) bg-transparent text-[12px] font-semibold text-(color:--kr-theme-danger) transition-colors duration-100 enabled:hover:bg-(--kr-theme-danger) enabled:hover:text-(color:--kr-theme-text-inverse) disabled:cursor-not-allowed disabled:opacity-[0.56]',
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
  skill: 'cursor-help whitespace-nowrap tabular-nums',
  skillOlder: 'font-[700] text-(color:--kr-theme-orange)',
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
  actions: 'gap-x-[3px] flex items-center justify-end',
  trash: 'inline-flex h-[22px] w-[22px] items-center justify-center',
  filters: 'gap-x-[12px] flex flex-wrap items-center',
  noticeActions: 'gap-x-[6px] flex flex-wrap items-center justify-end',
  download: 'gap-x-[4px] inline-flex items-center justify-center',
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
export function stateWords(key: AiKey): string {
  if (key.state === 'active') return key.replacedBy ? 'Active until the new one is used' : 'Active'
  if (key.replacedBy) return 'Replaced'
  if (key.state === 'expired') return 'Ended'
  return key.revokedReason === 'runaway' ? 'Stopped (too many refused calls)' : 'Revoked'
}

/**
 * The Skill column of a key: its words, whether its skill is out of date, and the tip.
 *
 * What last used the key wins over what was downloaded, because it is what the person's AI really holds. A key that is
 * stopped or being replaced is never "out of date": there is nothing left to update.
 */
export function aiKeySkill(key: AiKey): { words: string; older: boolean; tip: string } {
  const updatable = key.state === 'active' && !key.replacedBy
  if (key.lastApp === 'mcp') return { words: 'Claude Code', older: false, tip: 'Last used by Claude Code, which reads the current instructions each time it connects. There is no file to update.' }
  if (key.lastApp === 'actions') return { words: 'ChatGPT', older: false, tip: 'Last used by ChatGPT. There is no file to update; a custom GPT keeps the instructions pasted into it.' }
  const version = key.lastApp === 'skill' ? key.lastSkillVersion : key.skillDownloaded
  if (!version) return key.lastUsedAt ? { words: 'Not known yet', older: false, tip: 'Shows after the key is next used.' } : { words: 'Not used yet', older: false, tip: 'Nothing has used this key yet, and no skill download is recorded for it. Downloads are recorded since Dec 12, 2026.' }
  const older = updatable && aiSkillIsOlder(version)
  const used = key.lastApp === 'skill'
  return {
    words: `${version}${used ? '' : ' · not used yet'}${older ? ' · update available' : ''}`,
    older,
    tip: `${used ? `The Claude skill that last used this key is version ${version}.` : `Claude skill ${version} was downloaded with this key and has not been used yet.`}${older ? ` The current one is ${AI_CONNECTOR_SKILL_VERSION}.` : ''}`,
  }
}

/** Whether a key is left out of the list until Show Revoked keys is ticked: revoked, or ended after it was replaced. */
export function isStoppedKey(key: AiKey): boolean {
  return key.state === 'revoked' || (key.state === 'expired' && key.replacedBy !== null)
}

/** Whether a key offers Update skill: active, not being replaced already, and not used by an AI that holds no file. */
export function canUpdateSkill(key: AiKey): boolean {
  return key.state === 'active' && !key.replacedBy && key.lastApp !== 'mcp' && key.lastApp !== 'actions'
}

/** The days a replacement starts with: the length the older key was made with, or the default. */
export function replacementDays(key: AiKey): number {
  const days = Math.round((Date.parse(key.expiresAt) - Date.parse(key.createdAt)) / 86_400_000)
  return (AI_KEY_DAYS as readonly number[]).includes(days) ? days : AI_KEY_DEFAULT_DAYS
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

/**
 * Saves the personal Claude skill for the key just made (built here; the key goes nowhere else), and notes its version for
 * the Skill column.
 *
 * @param onNoted - Called when the version is saved, to read the list again. A failure to save it is logged only: the
 *   person has their file.
 */
function downloadClaudeSkill(created: AiKeyCreatedData, origin: string, onNoted: () => void): void {
  const zip = aiPersonalSkillZip({ origin, token: created.token, label: created.key.label })
  const address = URL.createObjectURL(new Blob([zip], { type: 'application/zip' }))
  const link = document.createElement('a')
  link.href = address
  link.download = aiPersonalSkillFileName(created.key.label)
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(address), 1000)
  L(`[AI_KEYS:232] personal skill downloaded key=${created.key.id} version=${AI_CONNECTOR_SKILL_VERSION}`)
  noteAiSkillDownload(created.key.id, AI_CONNECTOR_SKILL_VERSION).then(onNoted, (caught: unknown) => L(`[AI_KEYS:233] download not noted key=${created.key.id} error=${caught instanceof Error ? caught.message : 'unknown'}`))
}

/**
 * The key just made: shown once, with the steps to connect it and the Claude skill to download. After Update skill
 * (`updated`) the file was downloaded already, so the first step is to put it in the old one's place.
 */
export function NewKeyNotice({ created, updated, origin, onClose, onDownload }: { created: AiKeyCreatedData; updated: boolean; origin: string; onClose: () => void; onDownload: () => void }) {
  return (
    <div className={`${LAYOUT_STYLES.notice} ${STYLES.notice}`} data-kr-element="ai-key-new" role="status">
      <p className={STYLES.noticeTitle}>
        {updated ? `Skill ${AI_CONNECTOR_SKILL_VERSION} for ${created.key.label} was downloaded, with a new key. The key is shown only this once.` : `Your key for ${created.key.label}. Copy it now: it is shown only this once.`}
      </p>
      <div className={LAYOUT_STYLES.tokenRow}>
        <input aria-label="The new AI key" className={STYLES.token} readOnly value={created.token} onFocus={(event) => event.currentTarget.select()} />
        <KRCopyButton label="Copy key" value={created.token} />
      </div>
      <ol className={LAYOUT_STYLES.steps}>
        {updated ? (
          <li className={STYLES.step} data-kr-element="ai-key-update-step">
            <b>Finish the update:</b> in Claude, under Skills, remove the old <span className={STYLES.code}>krhomebase-workstream</span> skill and upload the new ZIP. The old key stops when the new one is first used, or after{' '}
            {AI_KEY_REPLACE_DAYS} days.
          </li>
        ) : null}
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
      {/* The new key's two buttons: get the file (the brightest), then close the notice */}
      <div className={LAYOUT_STYLES.noticeActions}>
        <button className={`${LAYOUT_STYLES.download} ${STYLES.download}`} data-kr-action="ai-key-download-skill" onClick={onDownload} title="A Claude skill with this key in it, for Claude in the browser or the Desktop app" type="button">
          <KRHomebaseIcon className="h-[14px] w-[14px]" name="download" />
          Download Claude skill
        </button>
        <button className={STYLES.primary} data-kr-action="ai-key-new-close" onClick={onClose} type="button">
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
  const [showRevoked, setShowRevoked] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [label, setLabel] = useState('')
  // True once the person typed in the Label box: the suggested label no longer replaces what they wrote.
  const [labelEdited, setLabelEdited] = useState(false)
  const [days, setDays] = useState<number>(AI_KEY_DEFAULT_DAYS)
  const [making, setMaking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<AiKeyCreatedData | null>(null)
  // Whether the key just made came from Update skill (its notice says how to finish the update).
  const [updated, setUpdated] = useState(false)
  const [updating, setUpdating] = useState<{ key: AiKey; days: number } | null>(null)
  const [revoking, setRevoking] = useState<AiKey | null>(null)
  const [deleting, setDeleting] = useState<AiKey | null>(null)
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
      L(`[AI_KEYS:329] list not read error=${caught instanceof Error ? caught.message : 'unknown'}`)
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
      setUpdated(false)
      setLabel('')
      setLabelEdited(false)
      await load(everyone)
    } catch (caught) {
      L(`[AI_KEYS:349] make failed error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setError(sentence(caught, 'The key was not made. Try again.'))
    } finally {
      setMaking(false)
    }
  }

  /** Update skill, confirmed: a new key in place of the older one, and the current skill downloaded with it. */
  async function confirmUpdate(): Promise<void> {
    if (!updating) return
    setBusy(true)
    setDialogError(undefined)
    try {
      const made = await createAiKey({ label: updating.key.label, days: updating.days as 30 | 90 | 180, replaces: updating.key.id })
      setCreated(made)
      setUpdated(true)
      setUpdating(null)
      downloadClaudeSkill(made, origin, () => void load(everyone))
      await load(everyone)
    } catch (caught) {
      L(`[AI_KEYS:369] update failed key=${updating.key.id} error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setDialogError(sentence(caught, 'The skill was not updated. Try again.'))
    } finally {
      setBusy(false)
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

  async function confirmDelete(): Promise<void> {
    if (!deleting) return
    setBusy(true)
    setDialogError(undefined)
    try {
      await deleteAiKey(deleting.id)
      if (created?.key.id === deleting.id) setCreated(null)
      setDeleting(null)
      await load(everyone)
    } catch (caught) {
      L(`[AI_KEYS:403] delete failed key=${deleting.id} error=${caught instanceof Error ? caught.message : 'unknown'}`)
      setDialogError(sentence(caught, 'The key was not deleted. Try again.'))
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

  // Everyone's keys holds other people's labels, so there only the API checks for a label used twice.
  const labelProblem = aiKeyLabelProblem(label) ?? (!everyone && data ? aiKeyLabelTaken(label, data.keys.map((key) => key.label)) : null)
  const stoppedCount = data?.keys.filter(isStoppedKey).length ?? 0
  const shownKeys = data?.keys.filter((key) => showRevoked || !isStoppedKey(key)) ?? []
  const origin = data?.connectorOrigin ?? 'https://ai.krhomebase.com'
  // Open keys are counted only on the person's own list (Everyone's keys holds other people's); one being replaced is not.
  const openKeys = !everyone && data ? data.keys.filter((key) => key.state === 'active' && !key.replacedBy).length : 0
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
        {created ? <NewKeyNotice created={created} onClose={() => setCreated(null)} onDownload={() => downloadClaudeSkill(created, origin, () => void load(everyone))} origin={origin} updated={updated} /> : null}

        {/* What the list holds: revoked keys too, and (super admins) everyone's */}
        {data ? (
          <div className={LAYOUT_STYLES.filters} data-kr-element="ai-keys-filters">
            <label className={`${LAYOUT_STYLES.row} ${STYLES.label}`} title="List the keys that were revoked or replaced too">
              <input checked={showRevoked} data-kr-action="ai-keys-show-revoked" onChange={(event) => setShowRevoked(event.target.checked)} type="checkbox" />
              Show Revoked keys ({stoppedCount})
            </label>
            {data.isSuperAdmin ? (
              <label className={`${LAYOUT_STYLES.row} ${STYLES.label}`} title="Super admins only: list every staff member's keys, to revoke one or remove its entries">
                <input checked={everyone} data-kr-action="ai-keys-everyone" onChange={(event) => setEveryone(event.target.checked)} type="checkbox" />
                Everyone&apos;s keys
              </label>
            ) : null}
          </div>
        ) : null}

        {loadError ? (
          <p className={STYLES.error} role="alert">
            {loadError}
          </p>
        ) : !data ? (
          <RainbowBusySpinner busy hideWhenIdle={false} label="Reading your keys..." size={14} />
        ) : shownKeys.length === 0 ? (
          <p className={STYLES.hint}>{stoppedCount ? 'No keys in use. Tick Show Revoked keys to see the others.' : 'No keys yet.'}</p>
        ) : (
          <table className={STYLES.table} data-kr-element="ai-keys-list">
            <thead>
              <tr>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Badge</th>
                {everyone ? <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Owner</th> : null}
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Key</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>State</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Skill</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.thNumber}`}>Entries</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Last used</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Ends</th>
                <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`} />
              </tr>
            </thead>
            <tbody>
              {shownKeys.map((key) => (
                <tr data-kr-element="ai-key-row" key={key.id}>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                    <span className={`${LAYOUT_STYLES.badge} ${STYLES.badge}`}>{aiBadgeWords(key.label)}</span>
                  </td>
                  {everyone ? <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{key.ownerName}</td> : null}
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.code}`}>…{key.hint}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${key.state === 'active' ? STYLES.stateActive : STYLES.stateOther}`}>{stateWords(key)}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                    <span className={`${STYLES.skill} ${aiKeySkill(key).older ? STYLES.skillOlder : ''}`} data-kr-element="ai-key-skill" title={aiKeySkill(key).tip}>
                      {aiKeySkill(key).words}
                    </span>
                  </td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.tdNumber}`}>{key.entryCount}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{dateWords(key.lastUsedAt)}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{dateWords(key.state === 'revoked' ? key.revokedAt : key.expiresAt)}</td>
                  <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                    <span className={LAYOUT_STYLES.actions}>
                      {/* The person's own keys only: the new key comes back in this answer */}
                      {!everyone && canUpdateSkill(key) ? (
                        <button
                          className={aiKeySkill(key).older ? STYLES.update : STYLES.quiet}
                          data-kr-action="ai-key-update-skill"
                          disabled={created !== null}
                          onClick={() => {
                            setDialogError(undefined)
                            setUpdating({ key, days: replacementDays(key) })
                          }}
                          title={created ? 'Press I saved it on the new key first.' : `Downloads Claude skill ${AI_CONNECTOR_SKILL_VERSION} with a new key in place of this one. Use it for a newer skill, or when you lost the file.`}
                          type="button"
                        >
                          Update skill
                        </button>
                      ) : null}
                      <button className={STYLES.quiet} data-kr-action="ai-key-wipe" disabled={wipeClosedWords(key) !== null} onClick={() => void openWipe(key)} title={wipeClosedWords(key) ?? `See the entries this key made, and remove them together. ${wipeReachWords(key)}`} type="button">
                        Entries
                      </button>
                      {key.state === 'active' ? (
                        <button className={STYLES.danger} data-kr-action="ai-key-revoke" onClick={() => setRevoking(key)} type="button">
                          Revoke
                        </button>
                      ) : null}
                      {/* The wastebasket: only a key with no entries; its place is kept, so Revoke stays in line */}
                      {key.entryCount === 0 ? (
                        <button
                          aria-label={`Delete ${key.label}`}
                          className={`${LAYOUT_STYLES.trash} ${STYLES.trash}`}
                          data-kr-action="ai-key-delete"
                          onClick={() => {
                            setDialogError(undefined)
                            setDeleting(key)
                          }}
                          title="Delete this key. It has no entries."
                          type="button"
                        >
                          <KRHomebaseIcon className="h-[14px] w-[14px]" name="trash" />
                        </button>
                      ) : (
                        <span aria-hidden="true" className={LAYOUT_STYLES.trash} />
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Update skill: what happens to the older key, and how long the new one lasts */}
      <U6ConfirmationDialog
        busy={busy}
        busyLabel="Making the new skill..."
        confirmLabel="Update skill"
        description={updating ? `This downloads Claude skill ${AI_CONNECTOR_SKILL_VERSION} for ${aiBadgeWords(updating.key.label)} with a new key. Upload it to Claude in place of the old one. The old key works until the new one is first used, and at most ${AI_KEY_REPLACE_DAYS} days. Its entries stay in the WorkStream.` : ''}
        error={dialogError}
        krId="UpdateAISkill"
        onCancel={() => {
          setUpdating(null)
          setDialogError(undefined)
        }}
        onConfirm={() => void confirmUpdate()}
        open={updating !== null}
        title="Update this skill?"
      >
        {updating ? (
          <span className={LAYOUT_STYLES.row} data-kr-element="ai-key-update-days-row">
            <label className={STYLES.label} htmlFor="ai-key-update-days">
              New key lasts
            </label>
            <select className={STYLES.select} disabled={busy} id="ai-key-update-days" onChange={(event) => setUpdating({ key: updating.key, days: Number(event.target.value) })} value={updating.days}>
              {AI_KEY_DAYS.map((count) => (
                <option key={count} value={count}>
                  {count} days
                </option>
              ))}
            </select>
          </span>
        ) : null}
      </U6ConfirmationDialog>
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
        busy={busy}
        busyLabel="Deleting..."
        confirmLabel="Delete key"
        description={deleting ? `${aiBadgeWords(deleting.label)} (…${deleting.hint})${everyone ? `, ${deleting.ownerName}'s key,` : ''} has no entries. ${deleting.state === 'active' ? 'It stops working at once, so remove its skill from Claude too. ' : ''}Deleting cannot be undone. Its label can be used again.` : ''}
        error={dialogError}
        krId="DeleteAIKey"
        onCancel={() => {
          setDeleting(null)
          setDialogError(undefined)
        }}
        onConfirm={() => void confirmDelete()}
        open={deleting !== null}
        title="Delete this key?"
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
