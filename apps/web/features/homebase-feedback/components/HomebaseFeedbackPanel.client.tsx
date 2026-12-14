'use client'
// file: apps/web/features/homebase-feedback/components/HomebaseFeedbackPanel.client.tsx
/**
 * The Feedback pop-out's content (plan `docs/12_Homebase_Feedback_Plan.md`, stage F2; decisions in section 7.1):
 * feedback about KR Homebase itself, numbered FB-0001 upwards. Not Web Site Feedback (the public website's).
 *
 * Stages: (1) on opening, read the person's own requests (`fetchMyHomebaseFeedback`), which also says whether they
 * are an Internal Developer (`viewer.isDeveloper`, the `developer_tools` permission) and whether the migration is
 * applied (503 `HOMEBASE_FEEDBACK_MIGRATION_REQUIRED` turns Send off with a sentence); (2) draw three tabs in Menu
 * Style One: New request (`FeedbackRequestForm`), My requests (anyone) and, for developers, All requests
 * (`FeedbackRequestList`); (3) after a send, read the lists again.
 *
 * Help tour (web patch 622; `docs/15_Trainer_Help_Tours_Plan.md`): `useTrainerTour` opens the Feedback tour over this
 * window the first time, once the person's own requests were read (that answer says whether they see the developer
 * steps) and New request shows with nothing typed. The ? in the header and Preferences start it again.
 *
 * The panel is drawn by the main window's React into the pop-out (`HomebaseFeedbackButton` places it in
 * `PopOutBrowserWindow`), so `sourceWindow` is the main window: the chips, outlines and captured page read it. Its
 * root carries `data-kr-id="HomebaseFeedbackPanel"`, which `sourcePage.ts` leaves out of marker searches (needed when
 * the browser blocked the pop-out and the panel is drawn inside the main window instead).
 *
 * Web patch 665 (the requester, Dec 6, 2026: leaving without saving "still response with system alert dialog ... This
 * should be a krhomebase dialog"): `onClose` draws an X at the right of the header. It is KR Homebase's own close for
 * the pop-out window: with unsent work it asks "Discard changes without saving?" in this window first.
 */

import { useCallback, useEffect, useState } from 'react'
import { grantDevViewAccess } from '@/components/dev-view/devViewAccess'
import { useShellNavigation } from '@/components/shell/shellNavigation'
import { useTrainer } from '@/components/trainer/trainerContext'
import TrainerHelpButton from '@/components/trainer/TrainerHelpButton.client'
import { useTrainerTour } from '@/components/trainer/useTrainerTour.client'
import MenuStyleOne from '@/components/ui/MenuStyleOne.client'
import KRHomebaseIcon, { KRHomebaseIcons } from '@/components/ui/KRHomebaseIcon.client'
import { L } from '@/lib/KRUtilities'
import ToolKitDownload from '@/features/tools/components/ToolKitDownload.client'
import { fetchAllHomebaseFeedback, fetchMyHomebaseFeedback, HomebaseFeedbackApiError } from '../api.client'
import { FEEDBACK_PANEL_ID } from '../sourcePage'
import { FEEDBACK_TOUR_ID } from '../trainer/feedbackTour'
import FeedbackRequestForm from './FeedbackRequestForm.client'
import FeedbackRequestList from './FeedbackRequestList.client'

export interface HomebaseFeedbackPanelProps {
  /** The window the pop-out was opened from (the main KR Homebase window). */
  sourceWindow: Window
  /** Told whether New request holds work not sent yet (`FeedbackRequestForm`), so closing can ask first. */
  onDirtyChange?: (dirty: boolean) => void
  /** The signed-in person's name, for the new request's starting text (FB-0006). */
  submitterName?: string
  /** What the help tour greys: the panel's own window, or (pop-ups blocked) only the panel inside the main window. */
  tourCover?: 'window' | 'host'
  /** A help tour marker someone reported, for the request's text. */
  pendingMarker?: { label: string; key: number } | null
  onPendingMarkerTaken?: () => void
  /** The header's X (web patch 665): KR Homebase's own close for the pop-out window, which asks first. */
  onClose?: () => void
}

const LAYOUT_STYLES = {
  root: 'gap-[4px] grid content-start',
  header: 'gap-[6px] px-[8px] py-[5px] flex items-center',
  headerIcon: 'size-[14px] shrink-0',
  badge: 'px-[5px] py-[1px]',
  close: 'size-[20px] p-0 grid shrink-0 place-items-center',
  closeIcon: 'size-[12px]',
} as const

const STYLES = {
  root: 'text-(color:--kr-theme-text)',
  header: 'bg-(--kr-theme-brand-primary) text-white',
  title: 'min-w-0 flex-1 truncate text-[13px] font-extrabold',
  badge: 'rounded-[2px] bg-white/[.16] text-[10px] font-bold tracking-[.06em] uppercase',
  close: 'cursor-pointer rounded-[2px] border border-white/50 bg-transparent text-white hover:bg-white/[.16] focus-visible:outline-2 focus-visible:outline-white',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

type FeedbackTab = 'new' | 'mine' | 'all'

/**
 * Renders the Feedback pop-out's content.
 *
 * @param props - The source window.
 * @returns `<div data-kr-id="HomebaseFeedbackPanel">` with the header and the tabs.
 */
export default function HomebaseFeedbackPanel({ sourceWindow, onDirtyChange, submitterName, tourCover = 'window', pendingMarker = null, onPendingMarkerTaken, onClose }: HomebaseFeedbackPanelProps) {
  const [tab, setTab] = useState<FeedbackTab>('new')
  const [isDeveloper, setIsDeveloper] = useState(false)
  const [disabledReason, setDisabledReason] = useState<string | null>(null)
  // Moves on after each send, so both lists are read again.
  const [refreshKey, setRefreshKey] = useState(0)
  // The help tour: waits for the viewer read below, and for a clean New request when it opens by itself.
  const [viewerRead, setViewerRead] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const [startNext, setStartNext] = useState(false)
  // Pick in this window (Internal Developers): started by the form or by the tour's card.
  const [pickingHere, setPickingHere] = useState(false)
  const { openSection } = useShellNavigation()
  const { requested } = useTrainer()
  const tour = useTrainerTour({
    tourId: FEEDBACK_TOUR_ID,
    host,
    cover: tourCover,
    isDeveloper,
    loaded: viewerRead && tab === 'new',
    ready: !dirty,
    onPick: () => setPickingHere(true),
    hold: pickingHere,
    onOpenSettings: () => {
      openSection('user-settings', 'user-settings')
      sourceWindow.focus()
    },
  })
  const reportDirty = useCallback(
    (value: boolean) => {
      setDirty(value)
      onDirtyChange?.(value)
    },
    [onDirtyChange],
  )
  // A reported marker goes into New request.
  useEffect(() => {
    if (pendingMarker) setTab('new')
  }, [pendingMarker])
  // Pick here belongs to New request.
  useEffect(() => {
    if (tab !== 'new') setPickingHere(false)
  }, [tab])
  // Asked for in Preferences while another tab shows: New request first.
  useEffect(() => {
    if (requested === FEEDBACK_TOUR_ID) setTab('new')
  }, [requested])
  // The ? on another tab: New request first, then the tour once it is drawn.
  const { start } = tour
  useEffect(() => {
    if (!startNext || tab !== 'new') return
    setStartNext(false)
    start()
  }, [start, startNext, tab])

  // Stage 1: who the person is here, and whether the feature's tables exist yet.
  useEffect(() => {
    let cancelled = false
    fetchMyHomebaseFeedback()
      .then((page) => {
        if (cancelled) return
        setIsDeveloper(page.viewer.isDeveloper)
        // Stage F4: an Internal Developer gets Dev View in the deployed app (the chunk loads only now).
        if (page.viewer.isDeveloper) grantDevViewAccess()
        setDisabledReason(null)
        setViewerRead(true)
      })
      .catch((caught) => {
        if (cancelled) return
        const code = caught instanceof HomebaseFeedbackApiError ? caught.code : 'UNKNOWN'
        setViewerRead(true)
        L(`[HOMEBASE_FEEDBACK_PANEL:79] viewer read failed code=${code}`)
        if (code === 'HOMEBASE_FEEDBACK_MIGRATION_REQUIRED' || code === 'HOMEBASE_FEEDBACK_UNAVAILABLE') setDisabledReason((caught as HomebaseFeedbackApiError).message)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const loadMine = useCallback((cursor: string | null) => fetchMyHomebaseFeedback(cursor), [])
  const loadAll = useCallback((cursor: string | null) => fetchAllHomebaseFeedback({ cursor }), [])

  const items = [
    {
      id: 'new',
      label: 'New request',
      card: <FeedbackRequestForm sourceWindow={sourceWindow} disabledReason={disabledReason} isDeveloper={isDeveloper} onDirtyChange={reportDirty} onPendingMarkerTaken={onPendingMarkerTaken} pendingMarker={pendingMarker} pickingHere={pickingHere} onPickingHereChange={setPickingHere} submitterName={submitterName} onSent={() => setRefreshKey((value) => value + 1)} />,
    },
    {
      id: 'mine',
      label: 'My requests',
      card: (
        <FeedbackRequestList
          load={loadMine}
          refreshKey={refreshKey}
          sourceWindow={sourceWindow}
          isDeveloper={isDeveloper}
          showSender={false}
          emptyText="You have not sent any feedback yet."
          markerId="homebase-feedback-my-requests"
        />
      ),
    },
    ...(isDeveloper
      ? [
          {
            id: 'all',
            label: 'All requests',
            card: (
              <FeedbackRequestList
                load={loadAll}
                refreshKey={refreshKey}
                sourceWindow={sourceWindow}
                isDeveloper={isDeveloper}
                showSender
                emptyText="No feedback has been sent yet."
                markerId="homebase-feedback-all-requests"
              />
            ),
          },
        ]
      : []),
  ]

  return (
    <div className={`${LAYOUT_STYLES.root} ${STYLES.root}`} data-kr-id={FEEDBACK_PANEL_ID} ref={setHost}>
      {/* Header: what this window is, and the developer mark */}
      <header className={`${LAYOUT_STYLES.header} ${STYLES.header}`} data-kr-element="feedback-panel-header">
        <KRHomebaseIcons.Feedback className={LAYOUT_STYLES.headerIcon} />
        <span className={STYLES.title}>Feedback about KR Homebase</span>
        {isDeveloper ? <span className={`${LAYOUT_STYLES.badge} ${STYLES.badge}`}>Internal Developer</span> : null}
        {isDeveloper ? <ToolKitDownload /> : null}
        {tour.available ? <TrainerHelpButton changes={tour.changes} name={tour.name} onStart={() => (tab === 'new' ? tour.start() : (setTab('new'), setStartNext(true)))} /> : null}
        {/* KR Homebase's own close for the pop-out window (web patch 665) */}
        {onClose ? (
          <button aria-label="Close Feedback" className={`${LAYOUT_STYLES.close} ${STYLES.close}`} data-kr-action="feedback-close" title="Close Feedback" type="button" onClick={onClose}>
            <KRHomebaseIcon className={LAYOUT_STYLES.closeIcon} name="close" />
          </button>
        ) : null}
      </header>

      {/* Tabs: New request, My requests and (developers) All requests */}
      <MenuStyleOne
        props={{
          items,
          activeItemId: tab,
          onActiveItemChange: (id) => setTab(id as FeedbackTab),
          ariaLabel: 'Feedback',
          idPrefix: 'homebase-feedback',
          menuKrId: 'homebase-feedback-tabs',
        }}
      />

      {/* The open help tour, drawn over this window */}
      {tour.overlay}
    </div>
  )
}
