'use client'
// file: apps/web/features/contacts/components/ContactAccountsHelp.client.tsx
/**
 * The contact screen's Help tab (web patch 673; the requester's plan, approved Dec 7, 2026): the "Shared Client
 * accounts" section of `docs/help-docs/01_Client-and-Matter-Numbering.md` (the four cases: a joint account, Bill to or
 * Guarantor, an estate or a trust as the Client, one person), so staff read the same words the help document holds.
 *
 * The document is bundled as text (Vite `?raw`, loaded the first time the tab opens) and drawn as React elements by
 * the tools feature's `parseHelpDocument`, as `ToolReadmeFirstDialog` does: no HTML from the document.
 *
 * Styling decision: component-local `STYLES` and `LAYOUT_STYLES` maps (AGENTS_05) inside `KRModuleCard`; reading text
 * at the dense scale (13px, line height 1.35); no CSS file.
 */

import { useEffect, useState, type ReactNode } from 'react'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { parseHelpDocument, type HelpBlock, type HelpInline } from '@/features/tools/helpDocument'

/** The section shown, from its heading to the next heading of the same level. */
const SECTION_HEADING = '## Shared Client accounts'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  h3: 'm-0 text-[13px] font-[800] text-(color:--kr-theme-brand-primary)',
  // Web patch 674 (the requester, Dec 7, 2026: "too faint"): the reading text is weight 500, the body color.
  paragraph: 'm-0 text-[13px] font-[500] leading-[1.35] text-(color:--kr-theme-text)',
  list: 'm-0 text-[13px] font-[500] leading-[1.35] text-(color:--kr-theme-text)',
  strong: 'font-[800]',
  code: 'rounded-[2px] bg-(--kr-theme-muted-surface) px-[3px] font-mono text-[12px]',
  problem: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  body: 'gap-[6px] grid max-w-[860px]',
  h3: 'mt-[4px]',
  list: 'pl-[18px] gap-[2px] grid',
} as const

/** Only the "Shared Client accounts" section of the help document. */
export function sharedAccountsSection(markdown: string): string {
  const start = markdown.indexOf(SECTION_HEADING)
  if (start < 0) return ''
  const after = markdown.indexOf('\n## ', start + SECTION_HEADING.length)
  return markdown.slice(start + SECTION_HEADING.length, after < 0 ? undefined : after)
}

function inline(runs: readonly HelpInline[]): ReactNode {
  return runs.map((run, index) => (run.code ? <code className={STYLES.code} key={index}>{run.text}</code> : run.bold ? <strong className={STYLES.strong} key={index}>{run.text}</strong> : <span key={index}>{run.text}</span>))
}

function block(item: HelpBlock, index: number): ReactNode {
  switch (item.kind) {
    case 'heading':
      return <h3 className={`${LAYOUT_STYLES.h3} ${STYLES.h3}`} key={index}>{inline(item.inline)}</h3>
    case 'paragraph':
      return <p className={STYLES.paragraph} key={index}>{inline(item.inline)}</p>
    case 'list': {
      const Tag = item.ordered ? 'ol' : 'ul'
      return (
        <Tag className={`${LAYOUT_STYLES.list} ${STYLES.list} ${item.ordered ? 'list-decimal' : 'list-disc'}`} key={index}>
          {item.items.map((runs, itemIndex) => <li key={itemIndex}>{inline(runs)}</li>)}
        </Tag>
      )
    }
    default:
      return null
  }
}

/** Renders the Help tab. */
export default function ContactAccountsHelp() {
  const [blocks, setBlocks] = useState<HelpBlock[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    import('../../../../../docs/help-docs/01_Client-and-Matter-Numbering.md?raw')
      .then((module) => live && setBlocks(parseHelpDocument(sharedAccountsSection(module.default))))
      .catch(() => live && setProblem('The help could not be loaded.'))
    return () => {
      live = false
    }
  }, [])

  return (
    <KRModuleCard krId="contact-accounts-help" title="Help: client accounts and account people">
      {/* The four cases, as the help document says them */}
      <div className={LAYOUT_STYLES.body} data-kr-element="contact-accounts-help-body">
        {problem ? <p className={STYLES.problem} role="alert">{problem}</p> : blocks ? blocks.map(block) : <RainbowBusySpinner busy hideWhenIdle={false} label="Loading help..." size={14} />}
      </div>
    </KRModuleCard>
  )
}
