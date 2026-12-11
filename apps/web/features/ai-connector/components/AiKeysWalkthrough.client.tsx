'use client'
// file: apps/web/features/ai-connector/components/AiKeysWalkthrough.client.tsx
/**
 * How to use AI keys, as five connected steps with a spoken guide (web patch 702; the requester, Dec 11, 2026: "more
 * like a wizard with arrows pointing to each other, kind of like I have for the billing help with some color", read
 * aloud, lighting each step "as the user's talking", not flipping like slides; speeds 1.1, 1.5 and 2.0).
 *
 * All five steps stay on screen, joined by arrows (down under 1024px, across from 1024px). While the guide is read,
 * the step being read is outlined in Signal Orange and the others are dimmed; a step's card starts the reading there.
 * The words and the drawings follow the billing Help tab's cards (`features/billing/components/BillingHelp`): a
 * colored header with a number, a small drawing, one or two sentences.
 *
 * The reading is `useNarration`: the guide's recorded OpenAI voice when its current words are recorded
 * (`pnpm narrations:record`), else, or by the person's choice in the Voice list, one of the browser's own voices. While
 * the recording is used the status says the voice is AI-generated (OpenAI's rules for its voices). The steps and
 * spoken words are the contracts' spoken guide `ai-keys`, through `aiKeysWalkthrough.ts`.
 *
 * Styling: Tailwind in the two maps below; no CSS file. The header colors are the billing Help tab's, with dark text
 * fixed on them so they read in the dark theme too.
 */

import { Fragment, type ReactNode } from 'react'
import { AI_KEYS_WALKTHROUGH } from '../aiKeysWalkthrough'
import NarrationPlayer, { narrationCardLook } from '@/components/narration/NarrationPlayer.client'
import { useNarration } from '@/components/narration/useNarration.client'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'

const STYLES = {
  toggle: 'cursor-pointer border-0 bg-transparent p-0 text-[12.5px] font-[800] text-(color:--kr-theme-brand-primary-active) hover:underline',
  panel: 'rounded-[3px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  card: 'cursor-pointer overflow-hidden rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-left shadow-xs hover:shadow-md',
  number: 'flex size-[20px] shrink-0 items-center justify-center rounded-full bg-[#21394f] text-[11px] font-[800] text-white',
  title: 'text-[12.5px] font-[800] text-[#243142]',
  body: 'text-[12px] leading-[1.3] text-(color:--kr-theme-text)',
  arrow: 'text-(color:--kr-theme-text-muted)',
  status: 'text-[11.5px] text-(color:--kr-theme-text-muted) tabular-nums',
  link: 'font-[600] text-(color:--kr-theme-brand-primary-active) underline',
} as const

const LAYOUT_STYLES = {
  toggle: 'gap-x-[3px] inline-flex items-center',
  panel: 'mt-[4px] p-[6px] grid gap-y-[6px]',
  steps: 'flex flex-col items-stretch gap-[3px] lg:flex-row',
  card: 'min-w-0 flex-1 flex flex-col',
  header: 'px-[6px] py-[4px] flex items-center gap-x-[4px]',
  graphic: 'h-[44px] flex items-center justify-center',
  body: 'px-[6px] pb-[6px] pt-[2px]',
  arrow: 'flex shrink-0 items-center justify-center lg:w-[12px]',
} as const

/** Small drawings, one a step, in the billing Help tab's colors and strokes. Decorative. */
const DRAWINGS: Record<string, ReactNode> = {
  make: (
    <svg aria-hidden height="40" viewBox="0 0 120 40" width="120">
      <circle cx="40" cy="20" fill="#fff" r="10" stroke="#21394f" strokeWidth="3" />
      <path d="M50 20h40M78 20v8M86 20v6" fill="none" stroke="#8a715c" strokeWidth="4" />
    </svg>
  ),
  keep: (
    <svg aria-hidden height="40" viewBox="0 0 120 40" width="120">
      <rect fill="#fff" height="30" rx="3" stroke="#21394f" strokeWidth="2" width="26" x="34" y="5" />
      <path d="M47 9v4M47 15v4M47 21v4" stroke="#8a715c" strokeWidth="3" />
      <path d="M80 6v20M72 18l8 8 8-8M70 33h20" fill="none" stroke="#31563a" strokeWidth="3" />
    </svg>
  ),
  claude: (
    <svg aria-hidden height="40" viewBox="0 0 120 40" width="120">
      <rect fill="#fff" height="30" rx="3" stroke="#21394f" strokeWidth="2" width="70" x="25" y="5" />
      <path d="M32 14h28M32 24h20" stroke="#c4ccd4" strokeWidth="4" />
      <rect fill="#31563a" height="10" rx="5" width="18" x="68" y="9" />
      <circle cx="81" cy="14" fill="#fff" r="3" />
      <rect fill="#8a715c" height="8" rx="2" width="18" x="68" y="22" />
    </svg>
  ),
  ask: (
    <svg aria-hidden height="40" viewBox="0 0 120 40" width="120">
      <path d="M28 6h56a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H48l-10 8v-8h-10a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill="#fff" stroke="#21394f" strokeWidth="2" />
      <path d="M33 14h40M33 21h28" stroke="#8a715c" strokeWidth="3" />
      <rect fill="#31563a" height="10" rx="2" width="16" x="92" y="22" />
      <text fill="#fff" fontFamily="sans-serif" fontSize="7" fontWeight="700" x="95" y="30">AI</text>
    </svg>
  ),
  control: (
    <svg aria-hidden height="40" viewBox="0 0 120 40" width="120">
      <path d="M38 6h12l8 8v12l-8 8H38l-8-8V14z" fill="#b8453a" />
      <path d="M38 20h12" stroke="#fff" strokeWidth="4" />
      <path d="M74 14h18v20H74zM71 14h24M79 10h8" fill="none" stroke="#21394f" strokeWidth="2.5" />
      <path d="M80 19v10M86 19v10" stroke="#8a715c" strokeWidth="2.5" />
    </svg>
  ),
}

/** The folding heading, the player and the five steps. Open until the person has an active key (`AiKeysCard`). */
export function AiKeysWalkthrough({ origin, open, onToggle }: { origin: string; open: boolean; onToggle: () => void }) {
  return (
    <div data-kr-element="ai-keys-help">
      <button aria-expanded={open} className={`${LAYOUT_STYLES.toggle} ${STYLES.toggle}`} data-kr-action="ai-keys-help-toggle" onClick={onToggle} type="button">
        <KRHomebaseIcon className={`h-[12px] w-[12px] ${open ? 'rotate-180' : ''}`} name="chevron" />
        How to use AI keys
      </button>
      {/* Closing unmounts the body, which stops the reading. */}
      {open ? <WalkthroughBody origin={origin} /> : null}
    </div>
  )
}

function WalkthroughBody({ origin }: { origin: string }) {
  const steps = AI_KEYS_WALKTHROUGH
  const narration = useNarration(steps, 'ai-keys')
  const host = origin.replace(/^https?:\/\//, '')
  return (
    <div className={`${LAYOUT_STYLES.panel} ${STYLES.panel}`}>
      {/* ---- Player (shared with the billing Help tab) ---- */}
      <NarrationPlayer marker="ai-keys-narration" narration={narration} steps={steps} />

      {/* ---- Steps ---- */}
      <ol className={LAYOUT_STYLES.steps} data-kr-element="ai-keys-help-steps">
        {steps.map((step, index) => {
          const active = narration.step === index
          return (
            <Fragment key={step.id}>
              {index > 0 ? (
                <li aria-hidden className={`${LAYOUT_STYLES.arrow} ${STYLES.arrow}`}>
                  <KRHomebaseIcon className="size-[14px] lg:-rotate-90" name="chevron" />
                </li>
              ) : null}
              <li className={LAYOUT_STYLES.card}>
                <button
                  aria-current={active ? 'step' : undefined}
                  className={`${LAYOUT_STYLES.card} h-full w-full p-0 ${STYLES.card} ${narrationCardLook(narration, index)}`}
                  data-kr-element={`ai-keys-help-step-${index + 1}`}
                  disabled={!narration.supported}
                  onClick={() => narration.jumpTo(index)}
                  title={`Read step ${index + 1} aloud`}
                  type="button"
                >
                  <span className={LAYOUT_STYLES.header} style={{ background: step.band }}>
                    <span className={STYLES.number}>{index + 1}</span>
                    <span className={STYLES.title}>{step.title}</span>
                  </span>
                  <span className={LAYOUT_STYLES.graphic} style={{ background: `${step.band}66` }}>
                    {DRAWINGS[step.id]}
                  </span>
                  <span className={`${LAYOUT_STYLES.body} ${STYLES.body}`}>{step.body}</span>
                </button>
              </li>
            </Fragment>
          )
        })}
      </ol>
      <p className={STYLES.status}>
        The setup page, with every step for Claude, Claude Code and ChatGPT:{' '}
        <a className={STYLES.link} href={`${origin}/connector`} rel="noreferrer" target="_blank">
          {host}/connector
        </a>
      </p>
    </div>
  )
}
