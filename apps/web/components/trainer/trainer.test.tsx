// file: apps/web/components/trainer/trainer.test.tsx
/**
 * The help tour's parts, drawn to text: the card, the pictures, the grey layer, the summary and the message after Skip.
 * Run: pnpm --dir apps/web exec vitest run components/trainer/trainer.test.tsx
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import TrainerBackdrop from './TrainerBackdrop.client'
import TrainerCard, { cardWidth, type TrainerListen } from './TrainerCard.client'
import TrainerHelpButton from './TrainerHelpButton.client'
import TrainerSkipNotice from './TrainerSkipNotice.client'
import TrainerSummary from './TrainerSummary.client'
import type { TrainerStep } from './trainerTypes'

const HOST = { left: 0, top: 0, width: 640, height: 820 }
const nothing = () => undefined
const PLAIN: TrainerStep = { id: 'title', target: ['feedback-title-field'], title: 'Give it a title', body: 'A title is **required**.', summary: { text: 'Required.', place: 'above' } }
const PICTURES: TrainerStep = {
  id: 'details',
  target: ['feedback-request-text'],
  title: 'Tell us, and show us',
  pictures: [
    { id: 'write', title: 'Write the details', text: 'Say what happened.', art: <svg /> },
    { id: 'shot', title: 'Mark up a screenshot', text: 'Draw a rectangle.', art: <svg /> },
  ],
  summary: { text: 'Write it, then show it.', place: 'below' },
}
const card = (step: TrainerStep, index: number, picture = 0) =>
  renderToStaticMarkup(<TrainerCard count={2} index={index} nextLabel="Next" onBack={nothing} onNext={nothing} onPicture={nothing} onSkip={nothing} picture={picture} step={step} tourId="sample" width={cardWidth(step, 640)} />)

describe('TrainerCard', () => {
  it('names its step, counts it, draws bold words, and has no Back on the first', () => {
    const html = card(PLAIN, 0)
    expect(html).toContain('data-kr-element="trainer-step-sample-title"')
    expect(html).toContain('Step 1 of 2')
    expect(html).toContain('<strong>required</strong>')
    expect(html).toContain('Skip tour')
    expect(html).not.toContain('trainer-back')
    expect(card(PLAIN, 1)).toContain('trainer-back')
  })

  it('shows one picture in front, and Back once past the first', () => {
    const html = card(PICTURES, 0, 1)
    expect((html.match(/aria-pressed="true"/g) ?? []).length).toBe(1)
    expect(html).toContain('2 of 2. Mark up a screenshot.')
    expect(html).toContain('trainer-back')
  })

  it('offers Report and Pick only when they are given (Internal Developers)', () => {
    expect(card(PLAIN, 0)).not.toMatch(/trainer-(report|pick)/)
    const html = renderToStaticMarkup(
      <TrainerCard count={2} index={0} nextLabel="Next" onBack={nothing} onNext={nothing} onPick={nothing} onPicture={nothing} onReport={nothing} onSkip={nothing} picture={0} step={PLAIN} tourId="sample" width={340} />,
    )
    expect(html).toContain('trainer-report')
    expect(html).toContain('trainer-pick')
  })

  it('has Listen only for a tour that can be read aloud (web patch 721)', () => {
    expect(card(PLAIN, 0)).not.toContain('trainer-listen')
    const listening = (listen: TrainerListen) =>
      renderToStaticMarkup(<TrainerCard count={2} index={0} listen={listen} nextLabel="Next" onBack={nothing} onNext={nothing} onPicture={nothing} onSkip={nothing} picture={0} step={PLAIN} tourId="sample" width={340} />)
    const html = listening({ label: 'Listen', status: '2:10 · AI-generated voice', playing: false, loading: false, onToggle: nothing })
    expect(html).toContain('data-kr-action="trainer-listen"')
    expect(html).toContain('AI-generated voice')
    expect(html).not.toContain('disabled=""')
    expect((html.match(/<button/g) ?? []).length).toBe((html.match(/type="button"/g) ?? []).length)
    expect(listening({ label: 'Listen', status: 'Loading the recorded tour...', playing: false, loading: true, onToggle: nothing })).toContain('disabled=""')
  })

  it('has only buttons that cannot submit a form', () => {
    const html = card(PICTURES, 1)
    expect((html.match(/<button/g) ?? []).length).toBe((html.match(/type="button"/g) ?? []).length)
  })
})

describe('TrainerBackdrop', () => {
  it('opens once for each bright part and carries no marker of its own, so Pick can look through it', () => {
    const html = renderToStaticMarkup(<TrainerBackdrop host={HOST} parts={[{ left: 10, top: 10, width: 50, height: 20 }, { left: 10, top: 60, width: 50, height: 20 }]} />)
    expect((html.match(/<path/g) ?? []).length).toBe(3)
    expect(html).toContain('data-kr-trainer-backdrop')
    expect(html).not.toMatch(/data-kr-(id|element)=/)
  })
})

describe('TrainerSummary', () => {
  const parts = { title: { left: 100, top: 90, width: 400, height: 30 }, details: { left: 4, top: 180, width: 630, height: 200 } }
  const draw = (layout: Parameters<typeof TrainerSummary>[0]['layout']) =>
    renderToStaticMarkup(<TrainerSummary host={HOST} layout={layout} onBack={nothing} onDone={nothing} parts={parts} steps={[PLAIN, PICTURES]} tourId="sample" />)

  it('draws every note unseen until it has a place, then in its place, with a number on each part', () => {
    expect((draw(null).match(/visibility:hidden/g) ?? []).length).toBe(2)
    const html = draw({ mode: 'notes', notes: { title: { box: { left: 12, top: 20, width: 290, height: 48 }, line: [] }, details: { box: { left: 12, top: 400, width: 500, height: 150 }, line: [] } } })
    expect(html).not.toContain('visibility:hidden')
    expect((html.match(/trainer-summary-number/g) ?? []).length).toBe(2)
    expect(html).toContain('User Settings, Preferences, Help tours')
  })

  it('draws one list when the notes do not fit', () => {
    const html = draw({ mode: 'list' })
    expect(html).toContain('trainer-summary-list')
    expect(html).not.toContain('trainer-note-sample')
    expect((html.match(/<li>/g) ?? []).length).toBe(2)
  })
})

describe('other parts', () => {
  it('says where to turn tours back on, and offers settings only where they can be opened', () => {
    expect(renderToStaticMarkup(<TrainerSkipNotice host={HOST} onClose={nothing} />)).not.toContain('trainer-open-settings')
    const html = renderToStaticMarkup(<TrainerSkipNotice host={HOST} onClose={nothing} onOpenSettings={nothing} />)
    expect(html).toContain('trainer-open-settings')
    expect(html).toContain('Help tours')
    expect(renderToStaticMarkup(<TrainerHelpButton changes={[]} name="Sending feedback" onStart={nothing} />)).toContain('title="Help tour: Sending feedback"')
  })

  it('defines every trainer setting it reads, and reads no fixed state color', () => {
    const read = (name: string) => readFileSync(fileURLToPath(new URL(name, import.meta.url)), 'utf8')
    const css = read('./trainer.css')
    const files = ['TrainerParts', 'TrainerBackdrop', 'TrainerCascade', 'TrainerCard', 'TrainerSummary', 'TrainerSkipNotice', 'TrainerOverlay'].map((name) => read(`./${name}.client.tsx`)).join('\n')
    const used = new Set(files.match(/--kr-trainer-[a-z-]+/g))
    expect([...used].filter((name) => !css.includes(`${name}:`))).toEqual([])
    expect(files).not.toMatch(/kr-theme-(orange|danger|success|warning)/)
  })
})
