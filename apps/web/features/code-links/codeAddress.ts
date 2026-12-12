// file: apps/web/features/code-links/codeAddress.ts
/**
 * Addresses the record panel opens in a new browser tab (web patch 625, the requester, Dec 2, 2026):
 *
 *  - one person's or one client's tasks: `/?section=tasks&tasks=user:<id>` (read by `TasksPanel`);
 *  - a lead: `/?section=leads&lead=<code>` (read by `LeadsPanel`);
 *  - a client, a contact or a matter, whose pages open inside the frame: `/?go=client&goId=<id>&goTab=workstream`. The
 *    code-link host in the new tab reads it once the contact list is there, opens the page and takes it out of the
 *    address (`withoutGo`). A matter with `goTab=workstream` opens its client's WorkStream filtered to that matter
 *    (FB-0030, web patch 649); without it, Projects & Matters at that matter.
 *  - a WorkStream entry: `/?go=workstream&goId=<WSID>` (web patch 703, docs/25). The API's answer to an AI's entry gives
 *    this address to the person, and the code-link host opens the entry in the record panel.
 *
 * Only ids travel in an address, never a name.
 */

import type { KRCodeKind, KRCodeTarget } from '@/components/ui/codeLinks'

/** A page asked for by address: the record, and `workstream` for a client's WorkStream tab. */
export interface GoTarget extends KRCodeTarget {
  tab: 'workstream' | null
}

const GO_KINDS: readonly KRCodeKind[] = ['client', 'matter', 'contact']
/** The kinds an address may ask for: the pages above, and an entry, which opens in the record panel. */
const READ_KINDS: readonly KRCodeKind[] = [...GO_KINDS, 'workstream']
const GO_PARAMS = ['go', 'goId', 'goClient', 'goTab'] as const

/** The Tasks screen for one person or one client. */
export function tasksHref(kind: 'user' | 'client', id: string): string {
  return `/?${new URLSearchParams({ section: 'tasks', tasks: `${kind}:${id}` })}`
}

/** The Leads screen at one lead. */
export function leadHref(code: string): string {
  return `/?${new URLSearchParams({ section: 'leads', lead: code })}`
}

/** A client's, contact's or matter's own page; `workstream` for a client's WorkStream tab. */
export function pageHref(target: KRCodeTarget, tab: 'workstream' | null = null): string {
  const params = new URLSearchParams({ section: 'contacts', go: target.kind, goId: target.code })
  if (target.clientId) params.set('goClient', target.clientId)
  if (tab) params.set('goTab', tab)
  return `/?${params}`
}

/**
 * The address a record opens at in a new tab (FB-0030, web patch 649): a lead's Leads screen, a user's tasks, and for a
 * client, contact or matter its own page; `workstream` takes a client (or a matter's client) to its WorkStream tab. Null
 * for a kind that has no page of its own (a task or a WorkStream entry).
 */
export function recordHref(target: KRCodeTarget, tab: 'workstream' | null = null): string | null {
  if (target.kind === 'lead') return leadHref(target.code)
  if (target.kind === 'user') return tasksHref('user', target.code)
  if (GO_KINDS.includes(target.kind)) return pageHref(target, target.kind === 'contact' ? null : tab)
  return null
}

/** The page the address asks for, or null. */
export function readGo(search: string): GoTarget | null {
  const params = new URLSearchParams(search)
  const kind = params.get('go') as KRCodeKind | null
  const code = params.get('goId')?.trim()
  if (!kind || !READ_KINDS.includes(kind) || !code) return null
  return { kind, code, clientId: params.get('goClient'), tab: params.get('goTab') === 'workstream' ? 'workstream' : null }
}

/** The address without the request, for `writeShellHistory('replace', ...)`. */
export function withoutGo(href: string): URL {
  const url = new URL(href)
  for (const name of GO_PARAMS) url.searchParams.delete(name)
  return url
}
