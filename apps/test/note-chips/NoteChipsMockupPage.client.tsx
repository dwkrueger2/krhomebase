'use client'
// file: apps/test/note-chips/NoteChipsMockupPage.client.tsx
/**
 * Development only (the requester, Dec 8, 2026): the page `/test/note-chips`, for checking two changes before they go
 * into the note editor.
 *
 * 1. **The probable chip as a flag.** "Lets just make it like the flag part of our tour flag but put the flag tails on
 *    the left instead of right. Make the outline yellow including the left tags." Built in web patch 691: the old
 *    jagged chip (`flagChipStyles.ts`) and the flag chip (`probableChips.ts`) are drawn side by side in the same sample note, on the dark Communication Colors
 *    and on a light page, at note size and enlarged, with the tour flag beside them for comparison.
 * 2. **The wand's hover.** "Add a hover over the Tidy up wand to include the model currently in use and indicate if it
 *    is the firm default." The wand here has the same tip as the real one (already in `NoteTidyButton`, web patch 688):
 *    its words, then the model line from `useModelInUse` (a read of the firm's models; nothing is sent to the AI). The
 *    tip is also written out under it, with the three cases a person may meet.
 *
 * Nothing here saves, and nothing in the notes can be edited. The tab shows the orange T (`useTestFavicon`).
 *
 * @returns The mockup page (`data-kr-id="TestNoteChipsMockup"`).
 */

import { useState, type ReactNode } from 'react'
import type { GptModelChoice } from '@krhomebase/contracts'
import { chooseGptModel } from '@krhomebase/contracts'
import KRHomebaseIcon from '@/components/ui/KRHomebaseIcon.client'
import { TIDY_TIP_ON } from '@/features/communications/components/NoteTidyButton.client'
import { PROBABLE_CHIP_PAGE_STYLES, PROBABLE_CHIP_STYLES } from '@/features/communications/probableChips'
import { modelInUseLine, withModelLine } from '@/features/gpt/modelInUse'
import { useModelInUse } from '@/features/gpt/useModelInUse.client'
import { SAW_CHIP_PAGE_STYLES, SAW_CHIP_STYLES } from '@test/note-chips/flagChipStyles'
import { useTestFavicon } from '@test/route/useTestFavicon.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  page: 'min-h-screen bg-(--kr-theme-shell-surface) font-(family-name:--kr-theme-font-body) text-(color:--kr-theme-text)',
  band: 'bg-(--kr-theme-brand-secondary) text-(color:--kr-theme-text-inverse)',
  title: 'm-0 text-[16px] font-[850]',
  bandNote: 'm-0 text-[11px] text-(color:--kr-theme-text-inverse) opacity-80',
  card: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface)',
  heading: 'm-0 text-[13px] font-[850] text-(color:--kr-theme-text)',
  label: 'text-[10.5px] font-[850] uppercase tracking-[0.05em] text-(color:--kr-theme-text-muted)',
  hint: 'm-0 text-[11px] text-(color:--kr-theme-text-muted)',
  dark: 'rounded-[2px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-elevated) text-[13px] leading-[1.45] text-(color:--kr-theme-communication-text)',
  light: 'rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[13px] leading-[1.45] text-(color:--kr-theme-text)',
  big: 'text-[26px] leading-[1.5]',
  flagIcon: 'size-[26px]',
  wand: 'inline-flex size-[22px] cursor-pointer items-center justify-center rounded-[2px] border border-(--kr-theme-communication-line) bg-(--kr-theme-communication-surface-raised) text-(color:--kr-theme-communication-text) hover:border-(--kr-theme-communication-accent)',
  wandIcon: 'size-[14px]',
  tip: 'whitespace-pre-line rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-muted-surface) text-[12px] leading-[1.35] text-(color:--kr-theme-text)',
  tipStrong: 'font-[700]',
  switchButton: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-[12px] font-semibold text-(color:--kr-theme-text)',
  switchOn: 'min-h-[24px] px-[8px] py-[2px] cursor-pointer rounded-[2px] border border-(--kr-theme-brand-primary-active) bg-(--kr-theme-brand-primary-active) text-[12px] font-extrabold text-(color:--kr-theme-text-inverse)',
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
  band: 'px-[12px] py-[8px] gap-[2px] grid',
  main: 'p-[10px] gap-[10px] grid max-w-[1280px]',
  card: 'p-[8px] gap-[6px] grid',
  pair: 'gap-[8px] grid grid-cols-1 md:grid-cols-2',
  column: 'gap-[4px] grid content-start',
  note: 'px-[8px] py-[6px]',
  flagRow: 'gap-[10px] flex flex-wrap items-center',
  wandRow: 'gap-[8px] flex flex-wrap items-center',
  tip: 'px-[6px] py-[4px] max-w-[640px]',
  cases: 'gap-[4px] grid',
  switches: 'gap-[4px] flex flex-wrap items-center',
} as const

/** The sample note: plain words with two probable names in it (no real client). */
function SampleNote({ chipStyles, tone, big = false }: { chipStyles: string; tone: 'dark' | 'light'; big?: boolean }) {
  return (
    <div className={`${LAYOUT_STYLES.note} ${tone === 'dark' ? STYLES.dark : STYLES.light} ${big ? STYLES.big : ''} ${chipStyles}`} data-kr-element="note-chips-sample">
      Called{' '}
      <span data-ws-probable="" data-ws-probable-id="p1">
        Ann Example
      </span>{' '}
      about the deed; she will ask{' '}
      <span data-ws-probable="" data-ws-probable-id="p2">
        Sample Trust Company
      </span>{' '}
      for the statement by Friday.
    </div>
  )
}

/** One side of the comparison. */
function ChipColumn({ title, hint, dark, light }: { title: string; hint: string; dark: string; light: string }) {
  return (
    <div className={LAYOUT_STYLES.column}>
      <span className={STYLES.label}>{title}</span>
      <p className={STYLES.hint}>{hint}</p>
      <SampleNote chipStyles={dark} tone="dark" />
      <SampleNote chipStyles={light} tone="light" />
      <SampleNote big chipStyles={dark} tone="dark" />
    </div>
  )
}

/** A card with a heading. */
function Card({ title, children, marker }: { title: string; children: ReactNode; marker: string }) {
  return (
    <section className={`${LAYOUT_STYLES.card} ${STYLES.card}`} data-kr-element={marker}>
      <h2 className={STYLES.heading}>{title}</h2>
      {children}
    </section>
  )
}

/** Made-up models for the three cases of the wand's tip. */
const SAMPLE_FIRM: GptModelChoice = { gptCode: 'FIRM001', name: 'Gemini · gemini-flash', connection: 'gemini', model: 'gemini-flash', isDefault: true, ready: true, usable: true }
const SAMPLE_OWN: GptModelChoice = { gptCode: 'OWN0002', name: 'OpenAI · gpt-mini', connection: 'openai', model: 'gpt-mini', isDefault: false, ready: true, usable: true }

/** See the file comment. */
export default function NoteChipsMockupPage() {
  useTestFavicon()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const model = useModelInUse()
  const tip = withModelLine(TIDY_TIP_ON, model.line)

  return (
    <div className={STYLES.page} data-kr-id="TestNoteChipsMockup" data-kr-theme={theme} data-kr-theme-scope="krhomebase">
      <header className={`${LAYOUT_STYLES.band} ${STYLES.band}`}>
        <h1 className={STYLES.title}>Probable name chip and the wand&apos;s hover</h1>
        <p className={STYLES.bandNote}>Development only. Nothing here saves. Compare, then say which to keep.</p>
      </header>
      <main className={LAYOUT_STYLES.main}>
        <div className={LAYOUT_STYLES.switches} role="group" aria-label="Page theme">
          <span className={STYLES.label}>Page theme</span>
          {(['light', 'dark'] as const).map((choice) => (
            <button aria-pressed={theme === choice} className={theme === choice ? STYLES.switchOn : STYLES.switchButton} key={choice} onClick={() => setTheme(choice)} type="button">
              {choice === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>

        {/* 1. The probable chip: today and as a flag */}
        <Card marker="note-chips-compare" title="1. A name Tidy with AI noticed (a probable chip)">
          <div className={LAYOUT_STYLES.flagRow}>
            <span className={STYLES.label}>The tour flag it follows</span>
            <KRHomebaseIcon className={STYLES.flagIcon} name="tour-flag-teal" />
            <span className={STYLES.hint}>The flag&apos;s tails turned to the left, outlined in yellow all round.</span>
          </div>
          <div className={LAYOUT_STYLES.pair}>
            <ChipColumn dark={SAW_CHIP_STYLES} hint="Saw-tooth left edge; no outline along it." light={SAW_CHIP_PAGE_STYLES} title="Before (web patch 687)" />
            <ChipColumn dark={PROBABLE_CHIP_STYLES} hint="A V cut 5px into the left end; a 1px yellow outline, along both tails too." light={PROBABLE_CHIP_PAGE_STYLES} title="Built: the flag (web patch 691)" />
          </div>
        </Card>

        {/* 2. The wand: its tip now names the model */}
        <Card marker="note-chips-wand" title="2. The wand's hover names the model">
          <div className={LAYOUT_STYLES.wandRow}>
            <button aria-label="Tidy with AI" className={STYLES.wand} data-kr-element="note-chips-wand-sample" title={tip} type="button">
              <KRHomebaseIcon className={STYLES.wandIcon} name="wand" />
            </button>
            <span className={STYLES.hint}>Rest the pointer on the wand: this is the real tip, with your model as KR Homebase would choose it.</span>
          </div>
          <div className={`${LAYOUT_STYLES.tip} ${STYLES.tip}`} data-kr-element="note-chips-wand-tip">
            {tip}
          </div>
          <div className={LAYOUT_STYLES.cases}>
            <span className={STYLES.label}>The model line in each case (sample models)</span>
            <p className={STYLES.hint}>
              <span className={STYLES.tipStrong}>No model of your own:</span> {modelInUseLine(chooseGptModel([SAMPLE_FIRM, SAMPLE_OWN], null))}
            </p>
            <p className={STYLES.hint}>
              <span className={STYLES.tipStrong}>Your own model in Preferences → AI model:</span> {modelInUseLine(chooseGptModel([SAMPLE_FIRM, SAMPLE_OWN], 'OWN0002'))}
            </p>
            <p className={STYLES.hint}>
              <span className={STYLES.tipStrong}>No model ready:</span> {modelInUseLine(chooseGptModel([], null))}
            </p>
            <p className={STYLES.hint}>The same line is on Suggest billing note, Read with AI, both Test dialogs&apos; Send, and Check GPT Readiness (the connection being edited).</p>
          </div>
        </Card>
      </main>
    </div>
  )
}
