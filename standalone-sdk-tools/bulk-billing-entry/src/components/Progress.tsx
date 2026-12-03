// file: src/components/Progress.tsx
/** The wizard's colorful progress bar, and the card each step is drawn in. */
import { useEffect, useRef, type ReactNode } from 'react'

export type StepId = 1 | 2 | 3 | 4 | 5 | 6

/**
 * The six steps, each with its own color. These are the one exception to the theme-colors rule (AGENTS.md rule 7): the
 * colors only tell the steps apart. White words are readable on all of them, in the light and the dark theme. A step is
 * never shown by color alone: its number or check mark and its name are always there.
 */
export const STEPS: readonly { id: StepId; name: string; color: string }[] = [
  { id: 1, name: 'Download', color: '#1f6fb2' },
  { id: 2, name: 'Ask the GPT', color: '#6d4bb3' },
  { id: 3, name: 'Upload', color: '#b0357f' },
  { id: 4, name: 'Validate', color: '#a35a00' },
  { id: 5, name: 'Inject', color: '#c4461a' },
  { id: 6, name: 'Review', color: '#2a7a3b' },
]

const RAINBOW = `linear-gradient(90deg, ${STEPS.map((step) => step.color).join(', ')})`

const LAYOUT_STYLES = {
  box: 'p-[8px] gap-[6px] flex flex-col',
  steps: 'm-0 p-0 gap-[4px] grid grid-cols-3 min-[640px]:grid-cols-6',
  step: 'p-[4px] gap-[5px] w-full h-full flex items-center',
  circle: 'size-[22px] shrink-0 flex items-center justify-center',
  card: 'p-[10px] gap-[8px] flex flex-col',
  foot: 'pt-[8px] gap-[6px] flex flex-wrap items-center',
  spacer: 'grow',
} as const

const STYLES = {
  box: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  track: 'h-[14px] overflow-hidden rounded-full bg-(--kr-theme-muted-surface) border border-(--kr-theme-line)',
  fill: 'h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none',
  steps: 'list-none',
  step: 'rounded-[4px] border-2 text-left text-[12px] font-semibold leading-tight',
  stepOpen: 'text-white',
  stepDone: 'bg-(--kr-theme-card-surface) text-(color:--kr-theme-text) cursor-pointer',
  stepAhead: 'border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text-muted) cursor-pointer disabled:cursor-not-allowed disabled:opacity-60',
  circle: 'rounded-full text-[12px] font-bold',
  card: 'rounded-[4px] border border-(--kr-theme-line) border-t-[5px] bg-(--kr-theme-card-surface)',
  kicker: 'w-fit rounded-full px-[8px] text-[11px] font-bold text-white',
  title: 'm-0 text-[18px] font-semibold leading-tight outline-none',
  lead: 'text-[13px]',
  foot: 'border-t border-(--kr-theme-line)',
} as const

interface ProgressProps {
  step: StepId
  done: ReadonlySet<StepId>
  /** The steps that may be opened now. */
  open: ReadonlySet<StepId>
  finished: boolean
  onGo: (step: StepId) => void
}

export function Progress({ step, done, open, finished, onGo }: ProgressProps) {
  // The bar ends under the step the person is on; it is full only when the batch is finished.
  const percent = finished ? 100 : ((step - 0.5) / STEPS.length) * 100
  return (
    <nav className={`${LAYOUT_STYLES.box} ${STYLES.box}`} aria-label="Steps" data-kr-id="BulkBillingProgress">
      <ol className={`${LAYOUT_STYLES.steps} ${STYLES.steps}`}>
        {STEPS.map((item) => {
          const here = item.id === step
          const isDone = done.has(item.id)
          const colored = here || isDone
          return (
            <li key={item.id}>
              <button
                type="button"
                className={`${LAYOUT_STYLES.step} ${STYLES.step} ${here ? STYLES.stepOpen : isDone ? STYLES.stepDone : STYLES.stepAhead}`}
                style={colored ? { borderColor: item.color, ...(here ? { background: item.color } : {}) } : undefined}
                disabled={!open.has(item.id)}
                aria-current={here ? 'step' : undefined}
                aria-label={`Step ${item.id}: ${item.name}${isDone ? ' (done)' : ''}`}
                onClick={() => onGo(item.id)}
                data-kr-element={`bulk-billing-step-${item.id}`}
              >
                <span
                  className={`${LAYOUT_STYLES.circle} ${STYLES.circle}`}
                  style={here ? { background: '#ffffff', color: item.color } : { background: item.color, color: '#ffffff' }}
                >
                  {isDone ? '✓' : item.id}
                </span>
                {item.name}
              </button>
            </li>
          )
        })}
      </ol>
      <div className={STYLES.track} role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} data-kr-element="bulk-billing-progress">
        <div className={STYLES.fill} style={{ width: `${percent}%`, background: RAINBOW, backgroundSize: `${10000 / percent}% 100%` }} />
      </div>
    </nav>
  )
}

/** One step: its color, its name, one sentence on what to do, and the Back and Next buttons. */
export function StepCard({ step, title, lead, back, next, children }: { step: StepId; title: string; lead: ReactNode; back?: ReactNode; next?: ReactNode; children: ReactNode }) {
  const { color } = STEPS[step - 1]!
  const heading = useRef<HTMLHeadingElement>(null)
  // A new step starts at its top, also for a person who uses a screen reader.
  useEffect(() => {
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [])
  return (
    <section className={`${LAYOUT_STYLES.card} ${STYLES.card}`} style={{ borderTopColor: color }} data-kr-id={`BulkBillingStep${step}`}>
      <span className={STYLES.kicker} style={{ background: color }}>Step {step} of {STEPS.length}</span>
      <h2 ref={heading} tabIndex={-1} className={STYLES.title}>{title}</h2>
      <div className={STYLES.lead}>{lead}</div>
      {children}
      <div className={`${LAYOUT_STYLES.foot} ${STYLES.foot}`}>
        {back}
        <span className={LAYOUT_STYLES.spacer} />
        {next}
      </div>
    </section>
  )
}
