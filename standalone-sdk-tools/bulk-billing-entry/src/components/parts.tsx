// file: src/components/parts.tsx
/** Small pieces the screens share: buttons, the card, the notice and the dialog. */
import { useEffect, useRef, type ReactNode } from 'react'

const LAYOUT_STYLES = {
  card: 'p-[8px] gap-[6px] flex flex-col',
  cardHead: 'gap-[6px] flex flex-wrap items-center',
  spacer: 'grow',
  notice: 'px-[8px] py-[4px]',
  backdrop: 'p-[10px] fixed inset-0 z-50 flex items-center justify-center',
  dialog: 'p-[10px] gap-[8px] w-full max-h-full flex flex-col',
  dialogNarrow: 'max-w-[520px] overflow-y-auto',
  dialogWide: 'max-w-[960px]',
  actions: 'gap-[6px] flex flex-wrap justify-end',
} as const

const STYLES = {
  button: 'min-h-[26px] px-[8px] rounded-[3px] border cursor-pointer text-[12px] font-semibold leading-tight whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50',
  plain: 'border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-(color:--kr-theme-text)',
  primary: 'border-(--kr-theme-button-primary-background) bg-(--kr-theme-button-primary-background) text-white',
  bright: 'border-(--kr-theme-orange) bg-(--kr-theme-orange) text-white',
  danger: 'border-(--kr-theme-danger) bg-transparent text-(color:--kr-theme-danger)',
  card: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  title: 'm-0 text-[14px] font-semibold leading-tight',
  notice: 'm-0 rounded-[3px] border text-[12px]',
  info: 'border-(--kr-theme-line) bg-(--kr-theme-muted-surface)',
  warning: 'border-(--kr-theme-orange) bg-transparent',
  error: 'border-(--kr-theme-danger) text-(color:--kr-theme-danger) bg-transparent',
  success: 'border-(--kr-theme-success) text-(color:--kr-theme-success) bg-transparent',
  backdrop: 'bg-black/50',
  dialog: 'rounded-[4px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) shadow-lg',
} as const

export type ButtonTone = 'plain' | 'primary' | 'bright' | 'danger'

export function Button({ tone = 'plain', marker, onClick, disabled, title, children }: { tone?: ButtonTone; marker?: string; onClick: () => void; disabled?: boolean; title?: string; children: ReactNode }) {
  return (
    <button type="button" className={`${STYLES.button} ${STYLES[tone]}`} onClick={onClick} disabled={disabled} title={title} data-kr-element={marker}>
      {children}
    </button>
  )
}

/** A link drawn as a button that opens a KR Homebase screen in a new tab. */
export function TabLink({ href, marker, children }: { href: string; marker?: string; children: ReactNode }) {
  return (
    <a className={`${STYLES.button} ${STYLES.plain} inline-flex items-center no-underline`} href={href} target="_blank" rel="noopener" data-kr-element={marker}>
      {children}
    </a>
  )
}

export function Card({ title, marker, actions, children }: { title: string; marker?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-id={marker}>
      <div className={LAYOUT_STYLES.cardHead}>
        <h2 className={STYLES.title}>{title}</h2>
        <span className={LAYOUT_STYLES.spacer} />
        {actions}
      </div>
      {children}
    </section>
  )
}

export function Notice({ tone, marker, children }: { tone: 'info' | 'warning' | 'error' | 'success'; marker?: string; children: ReactNode }) {
  return (
    <div className={`${LAYOUT_STYLES.notice} ${STYLES.notice} ${STYLES[tone]}`} role={tone === 'error' ? 'alert' : 'status'} data-kr-element={marker}>
      {children}
    </div>
  )
}

/** The tool's own dialog (KR Homebase does not allow the browser's alert, confirm or prompt boxes). */
export function Dialog({ title, marker, wide = false, onClose, children, actions }: { title: string; marker: string; wide?: boolean; onClose: () => void; children: ReactNode; actions: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    box.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      before?.focus()
    }
    // The dialog is mounted once per opening; onClose only closes it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className={`${LAYOUT_STYLES.backdrop} ${STYLES.backdrop}`}>
      <div ref={box} tabIndex={-1} className={`${LAYOUT_STYLES.dialog} ${wide ? LAYOUT_STYLES.dialogWide : LAYOUT_STYLES.dialogNarrow} ${STYLES.dialog}`} role="dialog" aria-modal="true" aria-label={title} data-kr-id={marker}>
        <h2 className={STYLES.title}>{title}</h2>
        {children}
        <div className={LAYOUT_STYLES.actions}>{actions}</div>
      </div>
    </div>
  )
}
