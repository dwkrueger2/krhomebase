// file: apps/web/components/ui/UnreadDot.tsx
/**
 * The small red dot that says "something here is new to you" (web patch 707): the notification bell's dot, made one
 * shared part when the help tours' flag needed the same one (the requester, Dec 13, 2026: "a 'read dot' (like what we
 * have for the notifications bell) on the tour"). It is decoration: the button or row it sits on says the same in words.
 *
 * @param className - Where it sits (the owner's layout classes); left out, it stands in the line.
 */

const LAYOUT_STYLES = {
  dot: 'size-[7px] inline-block shrink-0',
} as const

const STYLES = {
  dot: 'rounded-full bg-red-600',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Renders the dot (`data-kr-element="unread-dot"`). */
export default function UnreadDot({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`${className} ${LAYOUT_STYLES.dot} ${STYLES.dot}`.trim()} data-kr-element="unread-dot" />
}
