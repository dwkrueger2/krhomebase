'use client'
// file: apps/web/features/code-links/components/CodeJumps.client.tsx
/**
 * The record panel's jumps (web patch 625, the requester, Dec 2, 2026: "jump to ... the user's tasks or the client's tasks.
 * The location should open in a new tab"): one link for each person's tasks, the client's tasks, the client's
 * WorkStream and the record's own page. Real links with `target="_blank"`, so the screen underneath stays as it is.
 */

import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { pageHref, tasksHref } from '../codeAddress'

/** A person whose tasks can be opened. */
export interface JumpPerson {
  userId: string
  name: string
}

export interface CodeJumpsProps {
  people: readonly JumpPerson[]
  /** The client account, with the words for it ("Client 090"). */
  client: { clientId: string; label: string } | null
  /** The record's own page. */
  page?: { href: string; label: string } | null
  /** The signed-in person: their own link reads "My tasks". */
  viewerId: string | null
}

const STYLES = {
  row: 'border-b border-(--kr-theme-line)',
  link: 'min-h-[22px] rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[11px] font-[700] leading-tight text-(color:--kr-theme-text) no-underline hover:border-(--kr-theme-accent) focus-visible:outline-2 focus-visible:outline-(--kr-theme-accent)',
// b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
// b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const LAYOUT_STYLES = {
  row: 'px-[8px] py-[4px] gap-[4px] flex flex-wrap items-center',
  link: 'px-[6px] py-[1px] gap-[4px] inline-flex items-center',
  icon: 'size-[10px]',
} as const

/** The links to draw, in order: people, the client's tasks, the client's WorkStream, the page. */
export function jumpLinks({ client, page, people, viewerId }: CodeJumpsProps): Array<{ key: string; href: string; label: string }> {
  const links = people.map((person) => ({ key: `user-${person.userId}`, href: tasksHref('user', person.userId), label: person.userId === viewerId ? 'My tasks' : `${person.name}'s tasks` }))
  if (client) {
    links.push({ key: 'client-tasks', href: tasksHref('client', client.clientId), label: `${client.label} tasks` })
    links.push({ key: 'client-workstream', href: pageHref({ kind: 'client', code: client.clientId }, 'workstream'), label: `${client.label} WorkStream` })
  }
  if (page) links.push({ key: 'page', href: page.href, label: page.label })
  return links
}

/** Draws the jumps, or nothing when there are none. */
export default function CodeJumps(props: CodeJumpsProps) {
  const links = jumpLinks(props)
  if (!links.length) return null
  return (
    <nav aria-label="Open in a new tab" className={`${LAYOUT_STYLES.row} ${STYLES.row}`} data-kr-element="record-panel-jumps">
      {links.map((link) => (
        <a className={`${LAYOUT_STYLES.link} ${STYLES.link}`} href={link.href} key={link.key} rel="noopener" target="_blank" title={`${link.label} (opens in a new tab)`}>
          {link.label}
          <KRHomebaseIcon className={LAYOUT_STYLES.icon} name="external-link" />
        </a>
      ))}
    </nav>
  )
}
