'use client'
// file: apps/web/components/trainer/TrainerSkipNotice.client.tsx
/**
 * The one-time message after Skip (the requester, Dec 2, 2026): the tour will not open by itself again, and where to
 * turn tours back on. `onOpenSettings` is left out where the screen cannot open Preferences.
 */

import type { Ref } from 'react'
import { TrainerButton, TrainerWords } from './TrainerParts.client'
import type { TrainerBox } from './trainerTypes'

const LAYOUT_STYLES = {
  card: 'px-[14px] py-[12px] fixed',
  title: 'm-0 mb-[4px]',
  body: 'm-0',
  actions: 'mt-[10px] gap-[6px] flex justify-end',
} as const

const STYLES = {
  card: 'rounded-b-[4px] rounded-tr-[4px] border-t-[3px] border-t-(--kr-trainer-tab) bg-(--kr-trainer-paper) text-(color:--kr-trainer-text) shadow-(--kr-trainer-shadow) outline-none',
  title: 'text-[15px] leading-[1.2] font-bold',
  body: 'text-[13px] leading-[1.4]',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Renders the message in the middle of the taught window. */
export default function TrainerSkipNotice({ host, onClose, onOpenSettings, cardRef }: { host: TrainerBox; onClose: () => void; onOpenSettings?: () => void; cardRef?: Ref<HTMLDivElement> }) {
  const width = Math.min(360, host.width - 16)
  return (
    <div
      aria-labelledby="kr-trainer-title"
      aria-modal="true"
      className={`kr-trainer-enter ${LAYOUT_STYLES.card} ${STYLES.card}`}
      data-kr-element="trainer-skip-notice"
      ref={cardRef}
      role="dialog"
      style={{ width, left: host.left + (host.width - width) / 2, top: host.top + Math.max(8, host.height * 0.28) }}
      tabIndex={-1}
    >
      <h2 className={`${LAYOUT_STYLES.title} ${STYLES.title}`} id="kr-trainer-title">
        Tour closed
      </h2>
      <p className={`${LAYOUT_STYLES.body} ${STYLES.body}`}>
        <TrainerWords text="This tour will not open by itself again. To see it again, press the **tour flag** beside the title. To turn tours off or on, open **User Settings, Preferences, Help tours**." />
      </p>
      <div className={LAYOUT_STYLES.actions}>
        {onOpenSettings ? (
          <TrainerButton action="trainer-open-settings" look="secondary" onClick={onOpenSettings}>
            Open settings
          </TrainerButton>
        ) : null}
        <TrainerButton action="trainer-notice-ok" look="primary" onClick={onClose}>
          OK
        </TrainerButton>
      </div>
    </div>
  )
}
