'use client'
// file: apps/web/features/tools/components/ToolCallWatchList.client.tsx
/**
 * Would KR Homebase stop this plugin because of the calls it uses? Part of `OutsideToolsAdmin` (its Calls button; web
 * patch 646, stage 5 of docs/05_Outside_Tools.md, section 4a). KR Homebase only watches: nothing is stopped.
 *
 * It also says which list KR Homebase keeps for when the plugin's own list cannot be read.
 *
 * Two parts: what is wrong now (its list compared with the calls open now), and what was recorded while people used it.
 */

import type { ToolCallWatchItem } from '@krhomebase/contracts'
import { CALL_STATE_WORDS, callProblemWords, savedListWords } from '@/features/tools/toolCallWords'

export interface ToolCallWatchListProps {
  label: string
  item: ToolCallWatchItem
  /** False while migration 114 is not applied. */
  recording: boolean
  onClose: () => void
}

const LAYOUT_STYLES = {
  box: 'gap-[6px] p-[8px] flex flex-col',
  head: 'gap-[6px] flex items-center justify-between',
  scroller: 'max-h-[300px] overflow-auto',
  cell: 'px-[6px] py-[1px]',
} as const

const STYLES = {
  box: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  heading: 'm-0 text-[14px] leading-tight font-semibold text-(color:--kr-theme-text)',
  part: 'm-0 text-[12px] leading-tight font-semibold text-(color:--kr-theme-text)',
  text: 'm-0 text-[12px] leading-tight text-(color:--kr-theme-text-muted)',
  table: 'w-full border-collapse text-[12px] leading-tight',
  th: 'text-left text-[10.5px] font-semibold uppercase tracking-[0.045em] text-(color:--kr-theme-text-muted) bg-(--kr-theme-table-heading-light) border-b border-(--kr-theme-line)',
  td: 'border-b border-(--kr-theme-line) align-top',
  mono: 'font-mono text-[11px]',
  button: 'h-[20px] px-[6px] rounded-[2px] border border-(--kr-theme-line) bg-transparent cursor-pointer text-[11px] font-semibold leading-tight text-(color:--kr-theme-text)',
} as const

/** One table of findings. */
function Findings({ heads, rows }: { heads: readonly string[]; rows: readonly (readonly string[])[] }) {
  return (
    <div className={LAYOUT_STYLES.scroller}>
      <table className={STYLES.table}>
        <thead>
          <tr>
            {heads.map((name) => (
              <th key={name} className={`${LAYOUT_STYLES.cell} ${STYLES.th}`}>{name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.join('|')}>
              {row.map((text, index) => (
                <td key={heads[index]} className={`${LAYOUT_STYLES.cell} ${STYLES.td} ${heads[index] === 'Call' ? STYLES.mono : ''}`}>{text}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * Renders the panel.
 *
 * @param props - Plugin label, what was found, whether recording is on, and the close callback.
 * @returns A `<section data-kr-id="ToolCallWatchList">`.
 */
export default function ToolCallWatchList({ label, item, recording, onClose }: ToolCallWatchListProps) {
  const time = (iso: string) => new Date(iso).toLocaleString()
  return (
    <section className={`${LAYOUT_STYLES.box} ${STYLES.box}`} data-kr-id="ToolCallWatchList">
      {/* Heading and close button */}
      <div className={LAYOUT_STYLES.head}>
        <h3 className={STYLES.heading}>Calls: {label}</h3>
        <button type="button" className={STYLES.button} onClick={onClose}>Close</button>
      </div>
      <p className={STYLES.text}>
        {CALL_STATE_WORDS[item.state].badge === 'would stop' ? 'KR Homebase would stop this plugin. It only watches for now: the plugin still works.' : CALL_STATE_WORDS[item.state].title}
        {item.listedCalls !== null && ` Its list has ${item.listedCalls} ${item.listedCalls === 1 ? 'call' : 'calls'} (tool kit ${item.kit}).`}
      </p>

      {/* The list KR Homebase keeps, for when the plugin's own list cannot be read */}
      {recording && item.state !== 'not_checked' && <p className={STYLES.text}>{savedListWords(item.savedList, time)}</p>}

      {/* What is wrong now */}
      {item.problems.length > 0 && (
        <>
          <h4 className={STYLES.part}>Now</h4>
          <Findings heads={['Call', 'What is wrong', 'Details']} rows={item.problems.map((problem) => [problem.call ?? 'the whole plugin', callProblemWords(problem), problem.what.join(' ')])} />
        </>
      )}

      {/* What was recorded while it was used */}
      <h4 className={STYLES.part}>Seen while people used it</h4>
      {!recording ? (
        <p className={STYLES.text}>Not recording yet: migration 114 has not been applied.</p>
      ) : item.recorded.length === 0 ? (
        <p className={STYLES.text}>Nothing recorded yet. It starts the next time someone uses the plugin.</p>
      ) : (
        <Findings
          heads={['Last seen', 'First seen', 'Call', 'What was found']}
          rows={item.recorded.map((record) => [time(record.lastSeenAt), time(record.firstSeenAt), record.call ?? 'the whole plugin', callProblemWords(record)])}
        />
      )}
    </section>
  )
}
