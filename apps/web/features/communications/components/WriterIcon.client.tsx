'use client'
// file: apps/web/features/communications/components/WriterIcon.client.tsx
/**
 * The small round picture of a person in the WorkStream (web patch 631, the requester, Dec 2, 2026): the composer's and each
 * entry's. The picture is the cached small copy of their photo (`useThumb`), or their initials. Pointing at it, or moving
 * to it with the keyboard, shows a small card: the picture, name, staff code, email and phone. Nothing is read from the
 * server for the card; its words come from the browser's contact list (`writerPhotosOf`).
 */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useThumb } from '@/components/ui/photoThumbs.client'
import type { CommunicationUser } from '../communicationTypes'
import type { WriterPhoto } from '../writerPhotos'
import communicationColors from './Communications.module.css'

const STYLES = {
  icon: 'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-(--kr-theme-communication-line) text-[10px] font-black text-(color:--CommunicationAvatarText) focus-visible:outline-2 focus-visible:outline-(--kr-theme-communication-accent-strong)',
  picture: 'rounded-full object-cover',
  card: 'rounded-[4px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-raised) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-communication-text) shadow-[0_6px_18px_rgba(0,0,0,0.5)]',
  name: 'text-[12px] font-[800] leading-tight',
  line: 'text-[11px] leading-[1.3] text-(color:--kr-theme-communication-text-muted) [overflow-wrap:anywhere]',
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
  icon: 'size-[24px]',
  picture: 'size-full',
  card: 'p-[6px] gap-[8px] fixed z-[960] flex max-w-[280px] items-center pointer-events-none',
  cardPicture: 'size-[72px] shrink-0',
  text: 'm-0',
} as const

/** One background for each tone of the initials. */
const TONES: Record<CommunicationUser['avatarTone'], string> = {
  gold: 'bg-(--CommunicationAvatarGold)',
  blue: 'bg-(--CommunicationAvatarBlue)',
  teal: 'bg-(--CommunicationAvatarTeal)',
  rose: 'bg-(--CommunicationAvatarRose)',
}

/** The pointer rests this long before the card shows. */
const SHOW_AFTER_MS = 250

export interface WriterIconProps {
  user: Pick<CommunicationUser, 'name' | 'initials' | 'avatarTone'>
  /** The person's photo and details, or null (initials and the name only). */
  writer: WriterPhoto | null
  /** A press opens the person card (web patch 633); left out, the picture is not a button. */
  onOpen?: () => void
}

/** Draws the picture (or initials) and its card. */
export default function WriterIcon({ onOpen, user, writer }: WriterIconProps) {
  const thumb = useThumb(writer?.photo ?? null)
  const icon = useRef<HTMLSpanElement>(null)
  const timer = useRef(0)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  function show(wait: number): void {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const box = icon.current?.getBoundingClientRect()
      const view = icon.current?.ownerDocument.defaultView
      if (!box || !view) return
      // Under the icon, or above it when there is no room below.
      setAt({ left: Math.max(4, Math.min(box.left, view.innerWidth - 290)), top: box.bottom + 96 > view.innerHeight ? box.top - 90 : box.bottom + 4 })
    }, wait)
  }
  function hide(): void {
    window.clearTimeout(timer.current)
    setAt(null)
  }

  const lines = [writer?.staffCode ? `Staff code ${writer.staffCode}` : null, writer?.email, writer?.phone].filter(Boolean)
  return (
    <span
      aria-label={[user.name, ...lines].join(', ')}
      className={`${LAYOUT_STYLES.icon} ${STYLES.icon} ${onOpen ? 'cursor-pointer' : 'cursor-default'} ${TONES[user.avatarTone]}`}
      data-kr-element="communication-entry-photo"
      ref={icon}
      role={onOpen ? 'button' : 'img'}
      tabIndex={0}
      // Its own press: the entry around it is not selected, opened or folded.
      onClick={(event) => {
        if (!onOpen) return
        event.stopPropagation()
        hide()
        onOpen()
      }}
      onDoubleClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (!onOpen || (event.key !== 'Enter' && event.key !== ' ')) return
        event.preventDefault()
        event.stopPropagation()
        hide()
        onOpen()
      }}
      onBlur={hide}
      onFocus={() => show(0)}
      onMouseEnter={() => show(SHOW_AFTER_MS)}
      onMouseLeave={hide}
    >
      {thumb ? <img alt="" className={`${LAYOUT_STYLES.picture} ${STYLES.picture}`} src={thumb} /> : user.initials}
      {at && icon.current
        ? createPortal(
            <div data-kr-theme-scope="krhomebase">
              {/* The card: the picture and who this is */}
              <div className={`${LAYOUT_STYLES.card} ${STYLES.card} ${communicationColors.panelColors}`} data-kr-element="writer-card" role="tooltip" style={at}>
                {thumb ? <img alt="" className={`${LAYOUT_STYLES.cardPicture} ${STYLES.picture}`} src={thumb} /> : null}
                <div>
                  <p className={`${LAYOUT_STYLES.text} ${STYLES.name}`}>{user.name}</p>
                  {lines.map((line) => (
                    <p className={`${LAYOUT_STYLES.text} ${STYLES.line}`} key={line}>
                      {line}
                    </p>
                  ))}
                </div>
              </div>
            </div>,
            icon.current.ownerDocument.body,
          )
        : null}
    </span>
  )
}
