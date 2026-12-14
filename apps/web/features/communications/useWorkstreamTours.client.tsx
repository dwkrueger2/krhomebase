'use client'
// file: apps/web/features/communications/useWorkstreamTours.client.tsx
/**
 * The three help tours of the WorkStream (web patch 650; the requester's plan of Dec 4, 2026): writing an entry,
 * reading the feed, and Entry Context, in that order. Each greys only the section (`cover="host"`) and has its own tour
 * flag, drawn at the top right of the part it teaches. The first not yet seen opens by itself; its summary offers the
 * next (`TrainerTour.next`). Since web patch 706 (Dec 13, 2026, the requester: the two WorkStream screens are the same) a
 * client's WorkStream tab offers all three too, greying only that tab; a step whose part a screen does not have is
 * left out. A lead's WorkStream has none.
 *
 * Developer access (Report on the cards) follows Dev View's grant (`useDevViewAccess`): always under `pnpm dev`, and in
 * the deployed app once the Feedback window has said the person is an Internal Developer.
 */

import type { ReactNode } from 'react'
import { useDevViewAccess } from '@/components/dev-view/devViewAccess'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import TrainerHelpButton from '@/components/trainer/TrainerHelpButton.client'
import { useTrainerTour } from '@/components/trainer/useTrainerTour.client'
import { WORKSTREAM_EDITOR_TOUR_ID } from './trainer/workstreamEditorTour'
import { WORKSTREAM_ENTRY_CONTEXT_TOUR_ID } from './trainer/workstreamEntryContextTour'
import { WORKSTREAM_FEED_TOUR_ID } from './trainer/workstreamFeedTour'

export interface WorkstreamTourOptions {
  /** The section's element; null until drawn. */
  host: HTMLElement | null
  /** The Workstream section itself or a client's tab (not a lead's), and its first entries read. */
  loaded: boolean
  /** At least one entry is listed, so the feed tour has something to show. */
  hasEntries: boolean
}

export interface WorkstreamTours {
  /** The tour flags, one for each part. */
  editorButton: ReactNode
  feedButton: ReactNode
  contextButton: ReactNode
  /** The open tour, drawn anywhere. */
  overlays: ReactNode
}

/** @returns The flags and the open tour of the Workstream section. */
export function useWorkstreamTours({ host, loaded, hasEntries }: WorkstreamTourOptions): WorkstreamTours {
  const isDeveloper = useDevViewAccess()
  const { openSection } = useShellNavigation()
  const common = { host, cover: 'host' as const, isDeveloper, ready: true, onOpenSettings: () => openSection('user-settings', 'user-settings') }
  const editor = useTrainerTour({ ...common, tourId: WORKSTREAM_EDITOR_TOUR_ID, loaded })
  const feed = useTrainerTour({ ...common, tourId: WORKSTREAM_FEED_TOUR_ID, loaded: loaded && hasEntries })
  const context = useTrainerTour({ ...common, tourId: WORKSTREAM_ENTRY_CONTEXT_TOUR_ID, loaded })
  const button = (tour: typeof editor): ReactNode => (loaded && tour.available ? <TrainerHelpButton changes={tour.changes} name={tour.name} onStart={tour.start} /> : null)
  return {
    editorButton: button(editor),
    feedButton: button(feed),
    contextButton: button(context),
    overlays: (
      <>
        {editor.overlay}
        {feed.overlay}
        {context.overlay}
      </>
    ),
  }
}
