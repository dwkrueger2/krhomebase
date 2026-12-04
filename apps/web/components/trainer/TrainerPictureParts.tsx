// file: apps/web/components/trainer/TrainerPictureParts.tsx
/**
 * The pieces every help tour's pictures are drawn with, so all tours look alike (web patch 623, the requester, Dec 2,
 * 2026). A tour's own pictures (`features/<area>/trainer/`) put these together and draw nothing of their own;
 * `features/trainer/tours.test.ts` checks it. A piece a new tour needs is added here.
 *
 * A picture is 150 by 92, with made-up content, and reads the person's theme. Never a screenshot: it could show client
 * data. These have no state and no browser code, so a server component may hold them.
 */

import type { ReactNode } from 'react'

const LAYOUT_STYLES = {
  picture: 'block w-full',
  pair: 'gap-[6px] grid grid-cols-[minmax(0,1fr)_16px_minmax(0,1fr)] items-center',
} as const

const STYLES = {
  frame: 'block overflow-hidden rounded-[3px] border border-(--kr-theme-line)',
  arrow: 'size-[16px] text-(color:--kr-theme-text)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

const PAPER = 'var(--kr-theme-card-surface)'
const INK = 'var(--kr-theme-text)'
const WORDS = 'color-mix(in srgb, var(--kr-theme-text-muted) 38%, var(--kr-theme-card-surface))'
const POINT = 'var(--kr-theme-accent2)'
/** The mark a person draws, or an outline the app draws, is orange in the real tools too. */
const MARK = 'var(--kr-theme-orange)'

export interface PictureBox {
  x: number
  y: number
  width: number
  height: number
}

/** One picture: blank paper that holds the other pieces. */
export function TrainerPictureFrame({ children }: { children?: ReactNode }) {
  return (
    <svg aria-hidden="true" className={LAYOUT_STYLES.picture} viewBox="0 0 150 92">
      <rect fill={PAPER} height="92" width="150" />
      {children}
    </svg>
  )
}

/** A line of made-up words, as a grey bar. */
export function PictureWords({ x, y, width }: Pick<PictureBox, 'x' | 'y' | 'width'>) {
  return <rect fill={WORDS} height="5" rx="2" width={width} x={x} y={y} />
}

/** Real words, short: a heading or a label. */
export function PictureHeading({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <text fill={INK} fontSize="9" fontWeight="700" x={x} y={y}>
      {text}
    </text>
  )
}

/** The blinking cursor of a text box. */
export function PictureCursor({ x, y }: { x: number; y: number }) {
  return <rect fill={POINT} height="11" width="1.6" x={x} y={y} />
}

/** A code or a value in an outlined box. */
export function PictureCode({ x, y, width, text }: Pick<PictureBox, 'x' | 'y' | 'width'> & { text: string }) {
  return (
    <>
      <rect fill={PAPER} height="17" rx="2" stroke={POINT} strokeWidth="1.3" width={width} x={x} y={y} />
      <text fill={INK} fontFamily="monospace" fontSize="8.6" x={x + 4} y={y + 12}>
        {text}
      </text>
    </>
  )
}

/** A button with a short label. */
export function PictureButton({ x, y, width, label }: Pick<PictureBox, 'x' | 'y' | 'width'> & { label: string }) {
  return (
    <>
      <rect fill="var(--kr-theme-button-primary-background)" height="13" rx="2" width={width} x={x} y={y} />
      <text fill="var(--kr-theme-text-inverse)" fontSize="8" fontWeight="700" textAnchor="middle" x={x + width / 2} y={y + 9.5}>
        {label}
      </text>
    </>
  )
}

/** An orange outline: the part to look at, or a mark a person drew. */
export function PictureMark({ x, y, width, height }: PictureBox) {
  return <rect fill="none" height={height} rx="2" stroke={MARK} strokeWidth="2.2" width={width} x={x} y={y} />
}

/** A solid black box: something covered so it cannot be read. */
export function PictureRedaction({ x, y, width, height }: PictureBox) {
  return <rect fill="#000000" height={height} width={width} x={x} y={y} />
}

/** Plain words, short and not bold: something typed, or a line of a list. Web patch 650. */
export function PictureText({ x, y, text, muted = false }: { x: number; y: number; text: string; muted?: boolean }) {
  return (
    <text fill={muted ? 'var(--kr-theme-text-muted)' : INK} fontSize="8.4" x={x} y={y}>
      {text}
    </text>
  )
}

/** A tag in a note: a record's name or number drawn as a link chip (the WorkStream tags). Web patch 650. */
export function PictureChip({ x, y, width, text }: Pick<PictureBox, 'x' | 'y' | 'width'> & { text: string }) {
  return (
    <>
      <rect fill={`color-mix(in srgb, ${POINT} 16%, ${PAPER})`} height="12" rx="2" stroke={POINT} strokeWidth="1" width={width} x={x} y={y} />
      <text fill={POINT} fontSize="7.6" fontWeight="700" x={x + 3} y={y + 8.8}>
        {text}
      </text>
    </>
  )
}

/** A choice button: lit when chosen, outlined when not (the WorkStream type buttons, filters). Web patch 650. */
export function PictureToggle({ x, y, width, label, on }: Pick<PictureBox, 'x' | 'y' | 'width'> & { label: string; on: boolean }) {
  return (
    <>
      <rect fill={on ? POINT : PAPER} height="12" rx="2" stroke={POINT} strokeWidth="1" width={width} x={x} y={y} />
      <text fill={on ? 'var(--kr-theme-text-inverse)' : POINT} fontSize="7.2" fontWeight="700" textAnchor="middle" x={x + width / 2} y={y + 8.6}>
        {label}
      </text>
    </>
  )
}

/** One row of a list under a box (the records a tag finds); `chosen` is the one Enter takes. Web patch 650. */
export function PictureRow({ x, y, width, text, chosen = false }: Pick<PictureBox, 'x' | 'y' | 'width'> & { text: string; chosen?: boolean }) {
  return (
    <>
      <rect fill={chosen ? `color-mix(in srgb, ${POINT} 14%, ${PAPER})` : PAPER} height="12" stroke={WORDS} strokeWidth="0.6" width={width} x={x} y={y} />
      <text fill={INK} fontSize="7.6" x={x + 4} y={y + 8.8}>
        {text}
      </text>
    </>
  )
}

/** The mouse pointer, its tip at x, y: rest it here, or click here. Web patch 650. */
export function PicturePointer({ x, y }: { x: number; y: number }) {
  return <path d={`M${x} ${y}l0 13 3.4-3.2 2.4 5.4 2.2-1-2.4-5.3 4.6-.2Z`} fill={INK} stroke={PAPER} strokeLinejoin="round" strokeWidth="1" />
}

/** A person's picture: a circle with initials. Web patch 650. */
export function PictureAvatar({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <>
      <circle cx={x} cy={y} fill="var(--kr-theme-brand-secondary)" r="8" />
      <text fill="var(--kr-theme-text-inverse)" fontSize="6.8" fontWeight="700" textAnchor="middle" x={x} y={y + 2.4}>
        {text}
      </text>
    </>
  )
}

/** A made-up KR Homebase screen: title bar, menu, words and a Save button. */
export function TrainerPictureScreen({ children }: { children?: ReactNode }) {
  return (
    <TrainerPictureFrame>
      <rect fill="var(--kr-theme-brand-primary)" height="14" width="150" />
      <rect fill="var(--kr-theme-brand-secondary)" height="78" width="32" y="14" />
      <PictureWords width={62} x={40} y={23} />
      <PictureWords width={100} x={40} y={33} />
      <PictureWords width={100} x={40} y={43} />
      <PictureButton label="Save" width={32} x={104} y={62} />
      {children}
    </TrainerPictureFrame>
  )
}

/** Two pictures with an arrow between them: do this, get that. */
export function TrainerPicturePair({ before, after }: { before: ReactNode; after: ReactNode }) {
  return (
    <div className={LAYOUT_STYLES.pair} data-kr-element="trainer-picture-pair">
      <span className={STYLES.frame}>{before}</span>
      <svg aria-hidden="true" className={STYLES.arrow} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 16 16">
        <path d="M2 8h11M9 4l4 4-4 4" />
      </svg>
      <span className={STYLES.frame}>{after}</span>
    </div>
  )
}
