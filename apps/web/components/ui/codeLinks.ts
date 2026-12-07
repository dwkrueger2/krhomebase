// file: apps/web/components/ui/codeLinks.ts
/**
 * Following a code (the requester, Nov 18, 2026, web patch 571): one rule for every short code KR Homebase shows, so
 * no screen writes its own link. A screen draws the code with `KRCodeLink` (or calls `openKRCode`); the one listener,
 * `features/code-links/CodeLinkHost.client.tsx` (drawn once inside the frame), opens the target:
 *
 * | Kind        | The code                                   | Opens                                                        |
 * |-------------|--------------------------------------------|--------------------------------------------------------------|
 * | `workstream`| a WSID (`SHZ7GWE`)                         | the entry                                                    |
 * | `task`      | a task id (`T4K9QWS`)                      | the task                                                     |
 * | `client`    | a client account id or client number (`090`) | the client                                                 |
 * | `matter`    | a matter id (with its client)              | the matter and its client                                    |
 * | `lead`      | an LCID (`L007`) or a lead id              | the lead                                                     |
 * | `contact`   | an ICID (individual), an ECID (entity) or a contact id | the contact                                      |
 *
 * Since web patch 625 (the requester, Dec 2, 2026) every kind opens the same way: the record panel at the right
 * (`RecordPanel`), over the screen, with Back, Close and jumps that open in a new browser tab. `user` (a user id) shows the
 * person; `NEW_TASK_CODE` is a task being written; `any` is an ID whose kind is not known (typed in the search), which the panel looks up.
 *
 * Kept in `components/` because every feature draws codes; it imports no feature (the host listens instead). The
 * listeners live in this module, so a code in a pop-out reaches the host in the main window too.
 */

/** What a code points at. */
export type KRCodeKind = 'workstream' | 'task' | 'client' | 'matter' | 'lead' | 'contact' | 'user' | 'any'

/** One code to follow. `clientId` goes with a `matter` (the client whose contact opens). */
export interface KRCodeTarget {
  kind: KRCodeKind
  code: string
  clientId?: string | null
}

/** How a code was followed. */
export interface KRCodeOpenOptions {
  /** Shown on its own: the IDs opened before are put away first (a row of a list). */
  fresh?: boolean
  /** The element that was clicked, so the panel can open beside the list it belongs to. */
  from?: Element | null
}

/** A task being written (web patch 629): the code of a `task` with no ID yet. A task's ID has seven characters. */
export const NEW_TASK_CODE = 'new'

type KRCodeListener = (target: KRCodeTarget, options: KRCodeOpenOptions) => void

const listeners = new Set<KRCodeListener>()

/**
 * Follows a code: hands it to the host.
 *
 * @returns False when no host is listening (a test, or outside the frame), so the caller can do nothing.
 */
export function openKRCode(target: KRCodeTarget, options: KRCodeOpenOptions = {}): boolean {
  const code = target.code.trim()
  if (!code || !listeners.size) return false
  for (const listener of listeners) listener({ ...target, code }, options)
  return true
}

/**
 * A place on a screen where the record panel sits instead of over the page (web patch 626: beside the Tasks list). `owner` is
 * the screen; a code followed inside it opens in its `slot`.
 */
export interface RecordPanelSlot {
  owner: HTMLElement
  slot: HTMLElement
}

const slots: RecordPanelSlot[] = []
const slotListeners = new Set<() => void>()

/** Offers a place; returns the function that takes it back. */
export function registerRecordPanelSlot(entry: RecordPanelSlot): () => void {
  slots.push(entry)
  for (const listener of slotListeners) listener()
  return () => {
    slots.splice(slots.indexOf(entry), 1)
    for (const listener of slotListeners) listener()
  }
}

/** The places offered now. */
export function recordPanelSlots(): readonly RecordPanelSlot[] {
  return slots
}

/** Told when a place comes or goes. */
export function onRecordPanelSlots(listener: () => void): () => void {
  slotListeners.add(listener)
  return () => {
    slotListeners.delete(listener)
  }
}

let shown: KRCodeTarget | null = null
const shownListeners = new Set<(target: KRCodeTarget | null) => void>()

/** The panel says what it shows now (null when closed), so a list can mark its row. */
export function announceShownCode(target: KRCodeTarget | null): void {
  shown = target
  for (const listener of shownListeners) listener(target)
}

/** Told at once and on every change what the panel shows. */
export function onShownCode(listener: (target: KRCodeTarget | null) => void): () => void {
  shownListeners.add(listener)
  listener(shown)
  return () => {
    shownListeners.delete(listener)
  }
}

/** The host's subscription; returns the function that ends it. */
export function onKRCodeOpen(listener: KRCodeListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The words a code link gives a screen reader and its tooltip ("Open WorkStream entry SHZ7GWE"); a link may give better ones. */
export function codeLinkTitle(target: KRCodeTarget): string {
  const what: Record<KRCodeKind, string> = {
    workstream: 'WorkStream entry',
    task: 'task',
    client: 'client',
    matter: 'matter',
    lead: 'lead',
    contact: 'contact',
    // A staff user (web patch 609): a user chip in a note.
    user: 'user',
    any: 'ID',
  }
  return `Open ${what[target.kind]} ${target.code}`
}

/** A text split at the codes it names: plain words, and links to follow. */
export type CodeTextPart = string | { target: KRCodeTarget; label: string }

/**
 * Finds the task and WorkStream codes written in a text as `Task #ABC1234` and `WS #XYZ7890` (the contracts' rule, D21:
 * the word in any case, the code in capitals and digits, seven of them), and a lead written as `Lead L012` (web patch
 * 669: the "See Lead L012" the API writes on a new lead's person; the word in any case, an L and three digits or more).
 *
 * @returns The text in order, each code as a link part; one part when it names none.
 */
export function codeTextParts(text: string): CodeTextPart[] {
  if (!text.includes('#') && !/lead/i.test(text)) return text ? [text] : []
  const parts: CodeTextPart[] = []
  let from = 0
  for (const match of text.matchAll(/(?<![A-Za-z0-9])(?:([Tt][Aa][Ss][Kk]|[Ww][Ss])\s*#([A-Z0-9]{7})|[Ll][Ee][Aa][Dd]\s+(L\d{3,}))(?![A-Za-z0-9])/g)) {
    const at = match.index ?? 0
    if (at > from) parts.push(text.slice(from, at))
    if (match[3]) parts.push({ target: { kind: 'lead', code: match[3] }, label: match[0] })
    else parts.push({ target: { kind: match[1]!.length === 4 ? 'task' : 'workstream', code: match[2]! }, label: match[0] })
    from = at + match[0].length
  }
  if (from < text.length) parts.push(text.slice(from))
  return parts
}

/**
 * Reads an ID typed in the search: `T4K9QWS`, `#T4K9QWS`, `task #T4K9QWS`, `ws SHZ7GWE` or a lead's `L007`. Seven plain
 * letters are a name, not an ID, unless they are all capitals or follow a `#` or a word.
 *
 * @returns What to open, or null when the text is not an ID. The kind is `any` when only the panel can tell.
 */
export function searchedCode(text: string): KRCodeTarget | null {
  const query = text.trim()
  if (/^L\d{3,}$/i.test(query)) return { kind: 'lead', code: query.toUpperCase() }
  const match = /^(task|ws)?\s*(#)?\s*([A-Za-z0-9]{7})$/i.exec(query)
  if (!match) return null
  const [, word, hash, code] = match as unknown as [string, string | undefined, string | undefined, string]
  // A word joined to the code ("taskABC1234") is not read; seven digits alone are a phone number or a client search.
  if (word && !hash && !/\s/.test(query)) return null
  if (!word && !hash && (/^\d+$/.test(code) || (!/\d/.test(code) && code !== code.toUpperCase()))) return null
  return { kind: word ? (word.toLowerCase() === 'task' ? 'task' : 'workstream') : 'any', code: code.toUpperCase() }
}
