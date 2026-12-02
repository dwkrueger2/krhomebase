// file: apps/web/features/homebase-feedback/trainer/FeedbackTourPictures.tsx
/**
 * The drawn pictures of the Feedback help tour (150 by 92 each). They show made-up content and are never screenshots,
 * so no client data can appear. Their colors read the person's theme; they have no state and no browser code.
 */

import type { ReactNode } from 'react'

const LAYOUT_STYLES = {
  picture: 'block w-full',
  example: 'gap-[6px] grid grid-cols-[minmax(0,1fr)_16px_minmax(0,1fr)] items-center',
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
const FRAME = 'var(--kr-theme-brand-primary)'
const MENU = 'var(--kr-theme-brand-secondary)'
const BUTTON = 'var(--kr-theme-button-primary-background)'
/** The marks a person draws, and the outline Pick draws, are orange in the real tools too. */
const MARK = 'var(--kr-theme-orange)'

function Picture({ children }: { children: ReactNode }) {
  return (
    <svg aria-hidden="true" className={LAYOUT_STYLES.picture} viewBox="0 0 150 92">
      <rect fill={PAPER} height="92" width="150" />
      {children}
    </svg>
  )
}

/** A line of made-up words. */
const Words = ({ x, y, width }: { x: number; y: number; width: number }) => <rect fill={WORDS} height="5" rx="2" width={width} x={x} y={y} />

/** Writing the two headings of the request text. */
export function WritePicture() {
  return (
    <Picture>
      <text fill={INK} fontSize="9" fontWeight="700" x="9" y="18">
        Problem Statement:
      </text>
      <Words width={118} x={9} y={25} />
      <Words width={130} x={9} y={35} />
      <Words width={82} x={9} y={45} />
      <rect fill="var(--kr-theme-accent2)" height="11" width="1.6" x="94" y="42" />
      <text fill={INK} fontSize="9" fontWeight="700" x="9" y="68">
        Recommended Solution:
      </text>
      <Words width={96} x={9} y={75} />
    </Picture>
  )
}

/** A marker inside the request text. */
export function MarkerPicture() {
  return (
    <Picture>
      <Words width={60} x={9} y={12} />
      <rect fill={PAPER} height="17" rx="2" stroke="var(--kr-theme-accent2)" strokeWidth="1.3" width="131" x="9" y="24" />
      <text fill={INK} fontFamily="monospace" fontSize="8.6" x="13" y="36">
        data-kr-id=&quot;TopTitleBar&quot;
      </text>
      <Words width={130} x={9} y={50} />
      <Words width={104} x={9} y={60} />
      <Words width={62} x={9} y={70} />
    </Picture>
  )
}

/** A made-up screen: title bar, menu, words and a Save button. */
function Screen({ children }: { children?: ReactNode }) {
  return (
    <Picture>
      <rect fill={FRAME} height="14" width="150" />
      <rect fill={MENU} height="78" width="32" y="14" />
      <Words width={62} x={40} y={23} />
      <Words width={100} x={40} y={33} />
      <Words width={100} x={40} y={43} />
      <rect fill={BUTTON} height="13" rx="2" width="32" x="104" y="62" />
      <text fill="var(--kr-theme-text-inverse)" fontSize="8" fontWeight="700" x="111.5" y="71.5">
        Save
      </text>
      {children}
    </Picture>
  )
}

/** A screenshot with a rectangle around the problem and a redaction. */
export function ScreenshotPicture() {
  return (
    <Screen>
      <rect fill="#000000" height="9" width="46" x="40" y="57" />
      <rect fill="none" height="25" rx="2" stroke={MARK} strokeWidth="2.4" width="46" x="97" y="56" />
    </Screen>
  )
}

/** Pick from page: a click on the title bar puts its marker in the text. */
export function PickExample() {
  return (
    <div className={LAYOUT_STYLES.example} data-kr-element="feedback-tour-pick-example">
      <span className={STYLES.frame}>
        <Screen>
          <rect fill="none" height="12" stroke={MARK} strokeWidth="2" width="148" x="1" y="1" />
        </Screen>
      </span>
      <svg aria-hidden="true" className={STYLES.arrow} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 16 16">
        <path d="M2 8h11M9 4l4 4-4 4" />
      </svg>
      <span className={STYLES.frame}>
        <MarkerPicture />
      </span>
    </div>
  )
}
