'use client'
// file: apps/web/features/homebase-feedback/components/FeedbackWindowPicker.client.tsx
/**
 * Pick in the Feedback window itself (help tours stage 4, web patch 624; Internal Developers). It is Dev View's own
 * Pick (`useMarkerPicker` and its blue highlight) run on the window the Feedback panel is drawn in, so a part of the
 * Feedback form, or a help tour over it, can be named in a request. Pick from page stays the main window's.
 *
 * Loaded only when a developer presses Pick (`lazy` in `FeedbackRequestForm`), so nobody else downloads Dev View code.
 * A stated exception to "import only DevViewLoader" (`apps/web/AGENTS.md`, Dev View).
 */

import { createPortal } from 'react-dom'
import DevPickHighlight from '@/components/dev-view/DevPickHighlight.client'
import { pickLabelForElement, type DevViewWindow } from '@/components/dev-view/markers'
import { useMarkerPicker } from '@/components/dev-view/useMarkerPicker.client'

export interface FeedbackWindowPickerProps {
  targetWindow: Window
  /** Called with the picked element's marker, as written in the page. */
  onPick: (label: string) => void
  /** Escape. */
  onExit: () => void
}

/** Draws the highlight into the picked window while picking. */
export default function FeedbackWindowPicker({ targetWindow, onPick, onExit }: FeedbackWindowPickerProps) {
  const hover = useMarkerPicker(
    true,
    (element) => {
      const label = pickLabelForElement(element)
      if (label) onPick(label)
    },
    onExit,
    targetWindow as DevViewWindow,
  )
  return hover ? createPortal(<DevPickHighlight hover={hover} />, targetWindow.document.body) : null
}
