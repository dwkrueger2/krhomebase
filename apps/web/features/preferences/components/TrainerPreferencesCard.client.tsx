'use client'
// file: apps/web/features/preferences/components/TrainerPreferencesCard.client.tsx
/**
 * User Settings → Preferences → Help tours (`docs/15_Trainer_Help_Tours_Plan.md`, the requester, Dec 2, 2026): turn
 * help tours on or off, all of them or one at a time, play one, or set them all back to not seen. The list folds.
 *
 * The tours and the saving come from `TrainerContext` (`features/trainer/TrainerProvider`), so this card imports no
 * other feature. Web patch 707: a tour that changed since the person saw it has the red dot of its flag beside its
 * status, with what changed in the tip. Each change is saved at once. State owned here: whether the list is open.
 */

import { useState } from 'react'
import type { TrainerTourProgress } from '@krhomebase/contracts'
import { useTrainer } from '@/components/trainer/trainerContext'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import UnreadDot from '@/components/ui/UnreadDot'
import { PREFERENCE_SECTION_BAR } from '@/features/preferences/components/preferenceSectionStyles'

const LAYOUT_STYLES = {
  body: 'gap-[4px] grid',
  choice: 'gap-[3px] inline-flex items-center justify-self-start',
  foldRow: 'gap-[6px] flex items-center justify-between',
  fold: 'min-h-[24px] gap-[4px] inline-flex items-center',
  chevron: 'size-[13px]',
  table: 'w-full max-w-[640px]',
  cell: 'px-[4px] py-[1px]',
  dot: 'mr-[4px]',
} as const

const STYLES = {
  choice: 'cursor-pointer text-[12.5px] text-(color:--kr-theme-text)',
  hint: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  error: 'm-0 text-[12px] font-[600] text-(color:--kr-theme-danger)',
  fold: 'border-0 bg-transparent p-0 text-[12px] font-bold text-(color:--kr-theme-text) cursor-pointer focus-visible:outline-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
  chevron: 'transition-transform duration-[160ms]',
  chevronOpen: 'rotate-180',
  table: 'border-collapse text-[12px] leading-tight text-(color:--kr-theme-text)',
  heading: 'border-b border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-left text-[11px] font-bold',
  area: 'border-b border-(--kr-theme-line) text-[11px] font-bold text-(color:--kr-theme-text-muted)',
  row: 'border-b border-(--kr-theme-line)',
  play: 'border-0 bg-transparent p-0 text-left text-[12px] font-semibold text-(color:--kr-theme-accent2) underline-offset-2 cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-(--kr-theme-brand-primary-active)',
  quiet:
    'inline-flex min-h-[24px] items-center rounded-[2px] border border-(--kr-theme-line) bg-transparent px-[8px] py-[2px] text-[12px] font-bold text-(color:--kr-theme-text) cursor-pointer hover:border-(--kr-theme-brand-primary) disabled:cursor-not-allowed disabled:opacity-[0.56]',
  // b1: ' border-red-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b2: ' border-blue-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b3: ' border-green-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
  // b4: ' border-purple-800 border-4 border-dashed', //<-- Keep space between ' and border so that I can add the string to existing className
} as const

// const b1 = STYLES.b1
// const b2 = STYLES.b2
// const b3 = STYLES.b3
// const b4 = STYLES.b4

/** The words for what became of a tour. */
export function tourStateWords(progress: TrainerTourProgress | undefined, version: number): string {
  if (!progress) return 'Not seen'
  if (progress.state === 'off') return 'Off'
  if (progress.version < version) return 'Updated since you saw it'
  return progress.state === 'done' ? 'Seen' : 'Skipped'
}

/** The Help tours card. `startOpen` is for tests, which draw once and cannot press the fold. */
export default function TrainerPreferencesCard({ startOpen = false }: { startOpen?: boolean } = {}) {
  const trainer = useTrainer()
  const [open, setOpen] = useState(startOpen)
  const saving = trainer.settingsSave === 'saving'
  const areas = [...new Set(trainer.tours.map((tour) => tour.area))]

  return (
    <KRModuleCard className={PREFERENCE_SECTION_BAR} component="TrainerPreferencesCard" krId="user-trainer-preferences" note="Short guides that show you around a screen." title="Help tours">
      <div className={LAYOUT_STYLES.body}>
        {/* All tours: whether they open by themselves */}
        <label className={`${LAYOUT_STYLES.choice} ${STYLES.choice}`} data-kr-element="trainer-enabled-row">
          <input checked={trainer.enabled} disabled={saving} type="checkbox" onChange={(event) => trainer.setEnabled(event.target.checked)} />
          Show help tours the first time I open a screen
        </label>

        {/* Fold: the list of known tours, and setting them all back to not seen */}
        <div className={LAYOUT_STYLES.foldRow} data-kr-element="trainer-list-fold-row">
          <button aria-expanded={open} className={`${LAYOUT_STYLES.fold} ${STYLES.fold}`} data-kr-action="toggle-trainer-list" onClick={() => setOpen((now) => !now)} type="button">
            <KRHomebaseIcon className={`${LAYOUT_STYLES.chevron} ${STYLES.chevron} ${open ? STYLES.chevronOpen : ''}`} name="chevron" />
            All help tours ({trainer.tours.length})
          </button>
          {open ? (
            <button className={STYLES.quiet} data-kr-action="trainer-show-all-again" disabled={saving || !Object.keys(trainer.preference.tours).length} onClick={trainer.showAllAgain} title="Sets every tour back to not seen" type="button">
              Show all again
            </button>
          ) : null}
        </div>

        {/* The tours, by area: a press on a name opens its screen and plays it */}
        {open ? (
          <table className={`${LAYOUT_STYLES.table} ${STYLES.table}`} data-kr-element="trainer-tour-list">
            <thead>
              <tr className={STYLES.heading}>
                <th className={LAYOUT_STYLES.cell}>Tour (click to play)</th>
                <th className={LAYOUT_STYLES.cell}>Status</th>
                <th className={LAYOUT_STYLES.cell}>On</th>
              </tr>
            </thead>
            {areas.map((area) => (
              <tbody key={area}>
                <tr className={STYLES.area}>
                  <td className={LAYOUT_STYLES.cell} colSpan={3}>
                    {area}
                  </td>
                </tr>
                {trainer.tours
                  .filter((tour) => tour.area === area)
                  .map((tour) => {
                    const progress = trainer.preference.tours[tour.id]
                    const changes = trainer.changesSince(tour.id)
                    return (
                      <tr className={STYLES.row} data-kr-element="trainer-tour-row" data-kr-record-id={tour.id} key={tour.id}>
                        <td className={LAYOUT_STYLES.cell}>
                          <button className={STYLES.play} data-kr-action="play-trainer-tour" onClick={() => trainer.play(tour.id)} title="Opens this screen and plays the tour" type="button">
                            {tour.name}
                          </button>
                        </td>
                        <td className={LAYOUT_STYLES.cell} title={changes.map((change) => `${change.date}: ${change.what}`).join('\n') || undefined}>
                          {changes.length ? <UnreadDot className={LAYOUT_STYLES.dot} /> : null}
                          {tourStateWords(progress, tour.version)}
                        </td>
                        <td className={LAYOUT_STYLES.cell}>
                          <input aria-label={`${tour.name}: on`} checked={progress?.state !== 'off'} disabled={saving} type="checkbox" onChange={(event) => trainer.setTourOff(tour.id, !event.target.checked)} />
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            ))}
          </table>
        ) : null}

        {/* Result: saving, or why it was not saved, or what the setting does now */}
        {saving ? <RainbowBusySpinner busy hideWhenIdle={false} label="Saving..." size={14} /> : null}
        {trainer.settingsSave === 'failed' ? (
          <p className={STYLES.error} role="alert">
            Help tours were not saved. Try again.
          </p>
        ) : (
          <p className={STYLES.hint}>{trainer.enabled ? 'A tour opens once. The tour flag beside a title plays it again. A red dot on the flag: the screen changed since you saw its tour.' : 'Tours do not open by themselves. You can still play one from the list or the tour flag beside a title.'}</p>
        )}
      </div>
    </KRModuleCard>
  )
}
