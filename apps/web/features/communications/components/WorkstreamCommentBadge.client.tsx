'use client'
// file: apps/web/features/communications/components/WorkstreamCommentBadge.client.tsx
/**
 * The comment signifier (web patch 598, the requester, Nov 30, 2026: "we need signifiers to have it indicate if
 * there's a comment when the row is collapsed or in the Firm WorkStream feed"): a speech bubble and the number of
 * comments (replies) an entry has. Nothing is drawn for an entry without comments.
 *
 * - Without `onOpen` it is a plain mark (a client tab row, whose whole line is already a button).
 * - With `onOpen` it is a button that opens the entry where its comments are (the feed).
 *
 * Communication Colors; one color set per state, so no two utilities of one property compete (web patch 596).
 */

import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { commentCountLabel } from './WorkstreamComments.client'

export interface WorkstreamCommentBadgeProps {
  count: number
  /** Opens the entry with its comments; left out, the badge is a plain mark. */
  onOpen?: () => void
}

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  badge: 'rounded-[3px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-reaction-surface) text-[10px] font-[800] tabular-nums leading-none text-(color:--kr-theme-communication-accent)',
  button: 'cursor-pointer hover:border-(--kr-theme-communication-accent-strong)',
} as const

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  badge: 'h-[16px] px-[4px] gap-[3px] inline-flex shrink-0 items-center',
  icon: 'size-[10px]',
} as const

/** Draws the badge, or nothing when the entry has no comments. */
export default function WorkstreamCommentBadge({ count, onOpen }: WorkstreamCommentBadgeProps) {
  if (count <= 0) return null
  const label = commentCountLabel(count)
  const content = (
    <>
      <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="comment" />
      {count}
    </>
  )
  if (!onOpen) {
    return (
      <span aria-label={label} className={`${LAYOUT_STYLES.badge} ${STYLES.badge}`} data-kr-element="workstream-comment-badge" role="img" title={label}>
        {content}
      </span>
    )
  }
  return (
    <button
      aria-label={`${label}: show them`}
      className={`${LAYOUT_STYLES.badge} ${STYLES.badge} ${STYLES.button}`}
      data-kr-element="workstream-comment-badge"
      title={`${label}: show them`}
      type="button"
      onClick={(event) => {
        event.stopPropagation()
        onOpen()
      }}
    >
      {content}
    </button>
  )
}
