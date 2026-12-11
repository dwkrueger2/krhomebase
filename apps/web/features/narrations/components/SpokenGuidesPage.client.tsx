'use client'
// file: apps/web/features/narrations/components/SpokenGuidesPage.client.tsx
/**
 * Firm Settings → Firm IT → Spoken guides (web patch 702, API patch 136; super admin; the requester, Dec 11, 2026:
 * "a table of ... the dialogue package that we're going to have read, and then it's going to be matched up to
 * something in the R2 ... all in one place").
 *
 * One row per spoken guide (`GET /v1/narrations`): where it is used, the voice, steps and words, the length, and its
 * state: **Recorded** (the current words are in R2), **Words changed** (an older version is recorded; the guide reads
 * with the browser's voice until it is recorded again) or **Not recorded**. A recorded guide can be played here. The
 * recording itself is made by `pnpm narrations:record`, shown with a copy button; this page writes nothing. The words
 * live in `packages/contracts/src/narrations/` (its README says how to add a guide).
 *
 * Styling: Tailwind in the two maps below (the GPT Performance page's register look); no CSS file.
 */

import { NARRATION_RECORD_COMMAND, type NarrationSummary } from '@krhomebase/contracts'
import { useCallback, useEffect, useState } from 'react'
import KRCopyButton from '@/components/ui/KRCopyButton.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { fetchNarrations, narrationAudioAddress } from '@/features/narrations/api.client'
import { L } from '@/lib/KRUtilities'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  title: 'm-0 text-[14px] font-[800] text-(color:--kr-theme-text)',
  muted: 'm-0 text-[11px] leading-tight text-(color:--kr-theme-text-muted)',
  button: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-transparent text-[12px] font-[700] text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface) disabled:cursor-not-allowed disabled:opacity-55',
  card: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  table: 'w-full border-collapse text-[10pt] leading-tight text-(color:--kr-theme-text)',
  th: 'border-b border-(--kr-theme-line) text-center text-[10px] font-[850] uppercase tracking-[0.04em] text-(color:--kr-theme-text-muted)',
  thText: 'text-left',
  td: 'border-b border-(--kr-theme-line) align-middle',
  num: 'text-right tabular-nums',
  guide: 'font-[800]',
  small: 'text-[10.5px] text-(color:--kr-theme-text-muted)',
  pill: 'inline-block rounded-[2px] text-[10.5px] font-[800] whitespace-nowrap',
  current: 'bg-[color-mix(in_srgb,var(--kr-theme-success)_18%,transparent)] text-(color:--kr-theme-text)',
  outdated: 'bg-[color-mix(in_srgb,var(--kr-theme-warning)_24%,transparent)] text-(color:--kr-theme-text)',
  missing: 'bg-(--kr-theme-muted-surface) text-(color:--kr-theme-text-muted)',
  command: 'rounded-[2px] bg-(--kr-theme-muted-surface) font-mono text-[12px] text-(color:--kr-theme-text)',
  error: 'm-0 text-[12px] font-[700] text-(color:--kr-theme-danger)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  page: 'gap-[8px] grid min-w-0',
  header: 'gap-[6px] flex flex-wrap items-start justify-between',
  headerText: 'gap-[2px] grid min-w-0',
  button: 'px-[8px] py-[2px] min-h-[24px]',
  card: 'p-[8px] gap-[6px] grid min-w-0',
  tableWrap: 'overflow-x-auto',
  cell: 'px-[3px] py-[1px]',
  pill: 'px-[4px] py-0',
  audio: 'h-[26px] w-[220px] max-w-full',
  record: 'gap-x-[6px] gap-y-[3px] flex flex-wrap items-center',
  command: 'px-[4px] py-[1px]',
  busy: 'gap-[6px] flex items-center',
} as const

const STATE_WORDS: Record<NarrationSummary['state'], { label: string; tip: string; style: string }> = {
  current: { label: 'Recorded', tip: 'The current words are recorded and play in the guide.', style: STYLES.current },
  outdated: { label: 'Words changed', tip: 'An older version is recorded. The guide reads with the browser voice until it is recorded again.', style: STYLES.outdated },
  missing: { label: 'Not recorded', tip: 'Never recorded. The guide reads with the browser voice.', style: STYLES.missing },
}

/** "m:ss" from seconds. */
function clock(seconds: number): string {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** A recording time in Central Time ("Dec 11, 2026, 2:39 AM"). */
function when(iso: string | null): string {
  if (!iso) return 'Never'
  return new Date(iso).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export default function SpokenGuidesPage() {
  const [guides, setGuides] = useState<NarrationSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      setGuides((await fetchNarrations()).narrations)
    } catch (caught) {
      L(`[SPOKEN_GUIDES:94] load_failed ${caught instanceof Error ? caught.message : 'unknown'}`)
      setError(caught instanceof Error ? caught.message : 'The spoken guides could not be read.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const waiting = guides?.filter((guide) => guide.state !== 'current').length ?? 0

  return (
    <div className={LAYOUT_STYLES.page} data-kr-id="SpokenGuidesPage">
      {/* Header: what the page is, and Refresh */}
      <div className={LAYOUT_STYLES.header}>
        <div className={LAYOUT_STYLES.headerText}>
          <h3 className={STYLES.title}>Spoken guides</h3>
          <p className={STYLES.muted}>
            Help read aloud by a recorded AI voice (OpenAI), stored in R2. A guide whose words change is recorded again with the command below; until then it reads with the
            browser&apos;s own voice.
          </p>
        </div>
        <button className={`${LAYOUT_STYLES.button} ${STYLES.button}`} data-kr-action="spoken-guides-refresh" disabled={busy} onClick={() => void load()} type="button">
          Refresh
        </button>
      </div>

      {error ? (
        <p className={STYLES.error} data-kr-element="spoken-guides-error">
          {error}
        </p>
      ) : null}
      {busy && !guides ? (
        <div className={LAYOUT_STYLES.busy}>
          <RainbowBusySpinner size={18} />
          <span className={STYLES.small}>Reading the spoken guides...</span>
        </div>
      ) : null}

      {/* The guides */}
      {guides ? (
        <div className={`${LAYOUT_STYLES.card} ${STYLES.card}`}>
          <div className={LAYOUT_STYLES.tableWrap}>
            <table className={STYLES.table} data-kr-element="spoken-guides-table">
              <thead>
                <tr>
                  <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>Guide</th>
                  <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Voice</th>
                  <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Steps</th>
                  <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Words</th>
                  <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>Length</th>
                  <th className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>State</th>
                  <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>Last recorded</th>
                  <th className={`${LAYOUT_STYLES.cell} ${STYLES.th} ${STYLES.thText}`}>Play</th>
                </tr>
              </thead>
              <tbody>
                {guides.map((guide) => {
                  const state = STATE_WORDS[guide.state]
                  return (
                    <tr data-kr-element={`spoken-guide-${guide.narrationId}`} key={guide.narrationId}>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                        <span className={STYLES.guide}>{guide.title}</span>
                        <br />
                        <span className={STYLES.small}>
                          {guide.usedIn} · {guide.narrationId} · version {guide.version}
                        </span>
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                        {guide.voice}
                        <br />
                        <span className={STYLES.small}>{guide.model}</span>
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>{guide.steps}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>{guide.words}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${STYLES.num}`}>{guide.recording ? clock(guide.recording.seconds) : `about ${clock((guide.words / 150) * 60)}`}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                        <span className={`${LAYOUT_STYLES.pill} ${STYLES.pill} ${state.style}`} data-kr-element={`spoken-guide-state-${guide.state}`} title={state.tip}>
                          {state.label}
                        </span>
                      </td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>{when(guide.lastRecordedAt)}</td>
                      <td className={`${LAYOUT_STYLES.cell} ${STYLES.td}`}>
                        {guide.recording ? (
                          <audio className={LAYOUT_STYLES.audio} controls data-kr-element={`spoken-guide-play-${guide.narrationId}`} preload="none" src={narrationAudioAddress(guide.narrationId, guide.version)}>
                            <track kind="captions" />
                          </audio>
                        ) : (
                          <span className={STYLES.small}>Not recorded</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* How to record */}
          <div className={LAYOUT_STYLES.record} data-kr-element="spoken-guides-record">
            <span className={STYLES.small}>{waiting > 0 ? `${waiting} to record. On your computer, from the repository folder:` : 'Every guide is recorded. To record again after a change:'}</span>
            <code className={`${LAYOUT_STYLES.command} ${STYLES.command}`}>{NARRATION_RECORD_COMMAND}</code>
            <KRCopyButton label="Copy" title="Copy the command" value={NARRATION_RECORD_COMMAND} />
          </div>
          <p className={STYLES.muted}>
            The command needs the OpenAI key file (KR_OPENAI_TTS_KEY_FILE in the root .env) and the Cloudflare sign-in, and costs a few cents a guide. The words are in
            packages/contracts/src/narrations/.
          </p>
        </div>
      ) : null}
    </div>
  )
}
