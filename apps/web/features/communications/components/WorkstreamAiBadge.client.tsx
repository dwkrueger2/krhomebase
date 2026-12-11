'use client'
// file: apps/web/features/communications/components/WorkstreamAiBadge.client.tsx
/**
 * The badge on a WorkStream entry an AI connector key made (web patch 701, API patch 135; plan
 * `docs/24_AI_Connector_Plan.md`; the requester, Dec 10, 2026: AI entries go straight in, with a badge). It reads
 * "AI · Dan's GPT" (contracts `aiBadgeWords`, the key's label chosen by its owner). Drawn after the entry's type in the
 * feed, after the title on a client's WorkStream row and on the context line; nothing when a person wrote the entry.
 */

import { aiBadgeWords, type WorkstreamActivity } from '@krhomebase/contracts'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  badge: 'shrink-0 whitespace-nowrap rounded-[3px] border border-(--kr-theme-accent2) text-[10.5px] font-[700] leading-tight text-(color:--kr-theme-accent2)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  badge: 'px-[3px] py-[0px] inline-flex items-center',
} as const

/** See the file comment. */
export default function WorkstreamAiBadge({ activity }: { activity: WorkstreamActivity | null | undefined }) {
  const key = activity?.aiKey
  if (!key) return null
  const words = aiBadgeWords(key.label)
  return (
    <span className={`${LAYOUT_STYLES.badge} ${STYLES.badge}`} data-kr-element="workstream-ai-badge" title={`Added by an AI connector key (${words}). Check it like any entry.`}>
      {words}
    </span>
  )
}
