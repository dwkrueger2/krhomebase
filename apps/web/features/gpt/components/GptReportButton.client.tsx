'use client'
// file: apps/web/features/gpt/components/GptReportButton.client.tsx
/**
 * **Report** in a model editor's header (web patch 700; the requester, Dec 10, 2026: "maybe a button on
 * `data-kr-element="gpt-model-editor"`"). It shows how many of the model's requests failed in the last 7 days (red
 * when any did) and opens Firm Settings → Firm IT → GPT Performance Reports on this model (`requestGptReport`).
 * The count is read once per model (`GET /api/v1/gpt/outcomes?gptCode=`); a read that fails shows no count.
 *
 * @param props - The model's GPT code (no button without one).
 * @returns The button (`data-kr-action="gpt-model-report"`), or nothing.
 */

import { useEffect, useState } from 'react'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import { fetchGptOutcomes } from '@/features/gpt/api.client'
import { requestGptReport } from '@/features/gpt/gptReportRequest'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  button: 'cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[11.5px] font-[700] text-(color:--kr-theme-text) hover:bg-(--kr-theme-muted-surface)',
  badgeBad: 'rounded-[2px] bg-(--kr-theme-danger) text-[10.5px] font-[800] text-white tabular-nums',
  badgeGood: 'rounded-[2px] bg-(--kr-theme-muted-surface) text-[10.5px] font-[700] text-(color:--kr-theme-text-muted) tabular-nums',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  button: 'px-[6px] py-[1px] min-h-[22px] gap-[4px] inline-flex items-center self-end',
  badge: 'px-[4px] py-0',
} as const

/** See the file comment. */
export default function GptReportButton({ gptCode }: { gptCode: string | null | undefined }) {
  const navigation = useShellNavigation()
  const [failures, setFailures] = useState<number | null>(null)

  useEffect(() => {
    if (!gptCode) return
    let live = true
    setFailures(null)
    fetchGptOutcomes(7, gptCode)
      .then((data) => {
        if (live) setFailures(data.models.reduce((sum, model) => sum + model.failures, 0))
      })
      .catch(() => {
        if (live) setFailures(null)
      })
    return () => {
      live = false
    }
  }, [gptCode])

  if (!gptCode) return null
  const tip = `Open GPT Performance Reports for ${gptCode}: how it answered in the last 7 days and the failed replies kept.${failures ? ` ${failures} failed.` : ''}`
  return (
    <button
      className={`${LAYOUT_STYLES.button} ${STYLES.button}`}
      data-kr-action="gpt-model-report"
      onClick={() => {
        requestGptReport(gptCode)
        navigation.openSection('firm-settings', 'gpt-performance')
      }}
      title={tip}
      type="button"
    >
      Report
      {failures !== null ? (
        <span className={`${LAYOUT_STYLES.badge} ${failures ? STYLES.badgeBad : STYLES.badgeGood}`} data-kr-element="gpt-model-report-failures">
          {failures}
        </span>
      ) : null}
    </button>
  )
}
