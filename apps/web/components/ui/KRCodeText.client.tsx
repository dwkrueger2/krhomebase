'use client'
// file: apps/web/components/ui/KRCodeText.client.tsx
/**
 * Plain text with the IDs it names as links (web patch 625, the requester, Dec 2, 2026): `Task #ABC1234` and
 * `WS #XYZ7890` become `KRCodeLink`s, every other word stays as it is (`codeTextParts`). Used where a note or a comment
 * is plain text; a WorkStream note saved as HTML uses `linkCodesInNoteHtml`.
 */

import { codeTextParts } from './codeLinks'
import KRCodeLink from './KRCodeLink.client'

/** Draws the text; `tone="dark"` on the Communication Colors. */
export default function KRCodeText({ text, tone = 'light' }: { text: string; tone?: 'light' | 'dark' }) {
  return (
    <>
      {codeTextParts(text).map((part, index) =>
        typeof part === 'string' ? (
          part
        ) : (
          <KRCodeLink {...part.target} key={`${part.target.code}-${index}`} tone={tone}>
            {part.label}
          </KRCodeLink>
        ),
      )}
    </>
  )
}
