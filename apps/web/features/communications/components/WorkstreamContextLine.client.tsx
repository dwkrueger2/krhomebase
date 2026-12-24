'use client'
// file: apps/web/features/communications/components/WorkstreamContextLine.client.tsx
/**
 * The line under a WorkStream entry's title (the card and its dialog): "Client 090 · Matter 090.0 · <types> · WSID
 * SHZ7GWE". Since web patch 571 (the requester, Nov 18, 2026) the owner is a code link ("Client 090" opens the client,
 * "Lead L007" the lead; `KRCodeLink`, "Following a code"), the types are colored chips (`WorkstreamTypeTags`) and a
 * task made for the entry follows as "Task #<id>". The plain-text form stays `ledgerContextLine` (tests, copies).
 *
 * Web patch 597 (the requester: the full view listed the matter twice): `withMatterTitle` adds the matter's title
 * ("Matter 090.0 Client General Matters"), so the full view needs no matter box of its own under the line.
 *
 * LeadStream (docs/28, web patch 723, the requester, Dec 24, 2026): a lead's entry names no matter.
 */

import KRCodeLink from '@/components/ui/KRCodeLink.client'
import { clientLinkTitle } from '../communicationTypes'
import { isLeadStreamEntry, type LedgerActivityRow } from '../workstreamLedgerRows'
import { WorkstreamTypeTags } from './WorkstreamTypeTags.client'
import WorkstreamWipButton from './WorkstreamWipButton.client'
import WorkstreamAiBadge from './WorkstreamAiBadge.client'

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  line: 'gap-x-[4px] gap-y-[2px] flex flex-wrap items-center',
} as const

export interface WorkstreamContextLineProps {
  row: LedgerActivityRow
  /** The line's text style (the card's or the dialog's). */
  className: string
  /** `dark` in the dialog (Communication Colors). */
  tone?: 'light' | 'dark'
  /** Runs before a link is followed (the dialog closes itself first). */
  onBeforeOpen?: () => void
  /** Adds the matter's title after its number (the full view; web patch 597). */
  withMatterTitle?: boolean
}

/** Draws the context line with its links and colored types. */
export default function WorkstreamContextLine({ className, onBeforeOpen, row, tone = 'light', withMatterTitle = false }: WorkstreamContextLineProps) {
  const { activity } = row
  const ownerLabel = activity.clientNumber ? `Client ${activity.clientNumber}` : (activity.clientDisplayName ?? 'Client')
  return (
    <p className={`${LAYOUT_STYLES.line} ${className}`} data-kr-element="workstream-context-line">
      {activity.clientId ? (
        <KRCodeLink code={activity.clientId} kind="client" title={clientLinkTitle(activity)} tone={tone} onBeforeOpen={onBeforeOpen}>
          {ownerLabel}
        </KRCodeLink>
      ) : activity.leadId ? (
        <KRCodeLink code={activity.lcid ?? activity.leadId} kind="lead" tone={tone} onBeforeOpen={onBeforeOpen}>
          {`Lead ${activity.lcid ?? activity.leadId}`}
        </KRCodeLink>
      ) : (
        <span>{ownerLabel}</span>
      )}
      {isLeadStreamEntry(activity) ? null : <span aria-hidden="true">·</span>}
      {isLeadStreamEntry(activity) ? null : activity.matterId ? (
        <KRCodeLink clientId={activity.clientId} code={activity.matterId} kind="matter" title={`Open Matter ${row.matterNumber}${activity.matterTitle ? ` · ${activity.matterTitle}` : ''}`} tone={tone} onBeforeOpen={onBeforeOpen}>
          {withMatterTitle && activity.matterTitle ? `Matter ${row.matterNumber} ${activity.matterTitle}` : `Matter ${row.matterNumber}`}
        </KRCodeLink>
      ) : (
        <span>{withMatterTitle && activity.matterTitle ? `Matter ${row.matterNumber} ${activity.matterTitle}` : `Matter ${row.matterNumber}`}</span>
      )}
      <span aria-hidden="true">·</span>
      <WorkstreamTypeTags types={row.subgroups} />
      <span aria-hidden="true">·</span>
      <span>WSID {row.id}</span>
      {/* WIP (web patch 697): the billing entries made from this note */}
      <WorkstreamWipButton activity={activity} />
      {/* AI connector badge (web patch 701) */}
      <WorkstreamAiBadge activity={activity} />
      {activity.taskId ? (
        <>
          <span aria-hidden="true">·</span>
          <KRCodeLink code={activity.taskId} kind="task" tone={tone} onBeforeOpen={onBeforeOpen}>
            {`Task #${activity.taskId}`}
          </KRCodeLink>
        </>
      ) : null}
    </p>
  )
}
