'use client'
// file: apps/test/checks/fieldWidthCheck.client.ts
/**
 * Development only (web patch 660; the requester, Dec 5, 2026: "a heuristic check that warns when the size of the box is
 * grossly oversized for the expected input. For example Email takes up the whole width"). A screen in `apps/test` names
 * how many characters each of its boxes is expected to hold; the check measures every box it names and warns about one
 * that is far wider than that.
 *
 *  - **Expected width:** the characters times the box's own average character width (measured from its font), plus its
 *    padding and border, plus room for the arrow of a select or the calendar of a date box.
 *  - **Grossly oversized:** wider than twice the expected width **and** more than 100px wider (`isOversized`), so a short
 *    box in a moderate column is not flagged.
 *  - **Warning:** the box gets a dashed red outline, the screen may show the list (`useFieldWidthCheck` returns it) and
 *    the log names each one (`[FIELD_WIDTH_CHECK:n]`). Hidden boxes (width 0) are skipped.
 *
 * It runs again when the screen changes size or draws again, so a fold that opens is checked too. It stays in
 * `apps/test` as a tool when a screen moves into `apps/web`.
 */

import { useEffect, useRef, useState, type RefObject } from 'react'
import { L } from '@/lib/KRUtilities'

/** A box wider than this many times its expected width (and more than `OVERSIZED_SLACK_PX` wider) is flagged. */
export const OVERSIZED_RATIO = 2
export const OVERSIZED_SLACK_PX = 100

/** The outline a flagged box gets (Tailwind reads the class names here). */
const FLAG_CLASSES = 'outline-2 outline-offset-1 outline-dashed outline-(--kr-theme-danger)'.split(' ')

/** One box the check found too wide. */
export interface OversizedBox {
  key: string
  width: number
  expected: number
  ratio: number
}

/** The rule (see the file comment). */
export function isOversized(width: number, expected: number): boolean {
  return width > expected * OVERSIZED_RATIO && width - expected > OVERSIZED_SLACK_PX
}

/** The width a box needs for `chars` characters of its own font. */
function expectedWidth(element: HTMLElement, chars: number, measure: CanvasRenderingContext2D | null): number {
  const style = getComputedStyle(element)
  let average = parseFloat(style.fontSize) * 0.55
  if (measure) {
    measure.font = style.font || `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const sample = 'abcdefghijklmnopqrstuvwxyz0123456789'
    average = measure.measureText(sample).width / sample.length
  }
  const frame = ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((sum, name) => sum + (parseFloat(style[name as 'paddingLeft']) || 0), 0)
  const control = element.tagName === 'SELECT' || (element as HTMLInputElement).type === 'date' ? 24 : 0
  return Math.round(chars * average + frame + control)
}

/**
 * Checks the boxes inside `root` (see the file comment).
 *
 * @param root - The screen's element.
 * @param expected - Characters each box is expected to hold, by key.
 * @param keyOf - The key of a box (from its `data-kr-element`), or null to skip it.
 * @returns The boxes found too wide, widest first.
 */
export function useFieldWidthCheck(root: RefObject<HTMLElement | null>, expected: Readonly<Record<string, number>>, keyOf: (element: HTMLElement) => string | null): readonly OversizedBox[] {
  const [found, setFound] = useState<readonly OversizedBox[]>([])
  const signatureRef = useRef('')
  const [resized, setResized] = useState(0)

  useEffect(() => {
    const element = root.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const watcher = new ResizeObserver(() => setResized((count) => count + 1))
    // A `display: contents` wrapper has no size of its own, so its parent is watched instead.
    watcher.observe(getComputedStyle(element).display === 'contents' && element.parentElement ? element.parentElement : element)
    return () => watcher.disconnect()
  }, [root])

  // After every draw: measure, mark and report (only when the list changed).
  useEffect(() => {
    const element = root.current
    if (!element) return
    const measure = document.createElement('canvas').getContext('2d')
    const list: OversizedBox[] = []
    element.querySelectorAll<HTMLElement>('input, select, textarea').forEach((box) => {
      const key = keyOf(box)
      const chars = key ? expected[key] : undefined
      const width = box.getBoundingClientRect().width
      let flagged = false
      if (chars && width > 0) {
        const need = expectedWidth(box, chars, measure)
        if (isOversized(width, need)) {
          flagged = true
          list.push({ key: key!, width: Math.round(width), expected: need, ratio: Math.round((width / need) * 10) / 10 })
        }
      }
      for (const name of FLAG_CLASSES) box.classList.toggle(name, flagged)
    })
    list.sort((left, right) => right.ratio - left.ratio)
    const signature = list.map((box) => `${box.key}:${box.ratio}`).join(',')
    if (signature === signatureRef.current) return
    signatureRef.current = signature
    for (const box of list) L(`[FIELD_WIDTH_CHECK:84] oversized key=${box.key} width=${box.width} expected=${box.expected} ratio=${box.ratio}`)
    setFound(list)
  })

  void resized
  return found
}
