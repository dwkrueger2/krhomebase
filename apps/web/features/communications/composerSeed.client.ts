'use client'
// file: apps/web/features/communications/composerSeed.client.ts
/**
 * Starting the Workstream section's composer from somewhere else (web patch 692; the top bar timer's Start WorkStream
 * entry, plan `docs/22_Top_Bar_Timer_Plan.md`; the requester, Dec 9, 2026: "they're going to need to be able to copy
 * that or use that note to start a work stream entry").
 *
 *  - `seedComposer(seed)` keeps one seed for the page and tells the composer. The Workstream section's composer (the
 *    firm feed, no fixed client or lead) takes it when it is drawn or at once if it is open (`useWorkstreamComposer`):
 *    the note, the client and matter, the types. A seed replaces an earlier one not taken yet.
 *  - Once that composer saves the entry, `seedSaved` tells the seed's `origin` (the timer) its WSID, so the timer can
 *    ask "Discard timer and note?". Emptying the note by hand, or a newer seed, forgets the origin.
 *
 * Nothing is stored: a seed lives in the page only, and the composer's own draft keeps the text once it is taken.
 */

import type { WorkstreamCommunicationActivityType } from './communicationTypes'

/** What the composer starts with. */
export interface ComposerSeed {
  /** The note as plain words and as the editor's HTML. */
  body: string
  html: string
  /** The client the entry is for (its account id, number and name), or none (Internal). */
  client: { clientId: string; clientNumber: string | null; displayName: string } | null
  /** The client's matter, or none (the API uses its `.0`). */
  matter: { id: string; number: string; label?: string } | null
  activityTypes?: WorkstreamCommunicationActivityType[]
  /** Who asked (a timer id), told the WSID when the entry is saved. */
  origin: { kind: 'timer'; id: string } | null
}

type SeedListener = (seed: ComposerSeed) => void
type SavedListener = (origin: NonNullable<ComposerSeed['origin']>, wsid: string) => void

let pending: ComposerSeed | null = null
const seedListeners = new Set<SeedListener>()
const savedListeners = new Set<SavedListener>()

/** Hands the composer a seed (taken now when it is open, else when it is drawn). */
export function seedComposer(seed: ComposerSeed): void {
  pending = seed
  for (const listener of seedListeners) listener(seed)
}

/** The seed waiting, taken away (the composer calls this when it applies it). */
export function takeComposerSeed(): ComposerSeed | null {
  const seed = pending
  pending = null
  return seed
}

/** The composer listens for seeds while it is drawn. */
export function subscribeComposerSeed(listener: SeedListener): () => void {
  seedListeners.add(listener)
  return () => seedListeners.delete(listener)
}

/** The composer saved an entry started from a seed. */
export function seedSaved(origin: NonNullable<ComposerSeed['origin']>, wsid: string): void {
  for (const listener of savedListeners) listener(origin, wsid)
}

/** A seed's owner listens for the entry it led to. */
export function subscribeSeedSaved(listener: SavedListener): () => void {
  savedListeners.add(listener)
  return () => savedListeners.delete(listener)
}
