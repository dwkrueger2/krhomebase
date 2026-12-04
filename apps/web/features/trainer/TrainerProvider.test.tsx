// file: apps/web/features/trainer/TrainerProvider.test.tsx
/**
 * The help tours as Preferences and the Feedback window draw them.
 * Run: pnpm --dir apps/web exec vitest run features/trainer
 */

import { DEFAULT_USER_PREFERENCES, type TrainerPreference } from '@krhomebase/contracts'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { TRAINER_TOURS } from '@/app/trainerTours'
import FeedbackRequestForm from '@/features/homebase-feedback/components/FeedbackRequestForm.client'
import HomebaseFeedbackPanel from '@/features/homebase-feedback/components/HomebaseFeedbackPanel.client'
import TrainerPreferencesCard, { tourStateWords } from '@/features/preferences/components/TrainerPreferencesCard.client'
import { PreferencesProvider } from '@/features/preferences/PreferencesProvider.client'
import TrainerProvider from './TrainerProvider.client'

const draw = (children: React.ReactNode, isSuperAdmin = false, trainer: Partial<TrainerPreference> = {}) =>
  renderToStaticMarkup(
    <PreferencesProvider initial={{ preferences: { ...DEFAULT_USER_PREFERENCES, trainer: { ...DEFAULT_USER_PREFERENCES.trainer, ...trainer } }, updatedAt: null }}>
      <TrainerProvider isSuperAdmin={isSuperAdmin} tours={TRAINER_TOURS}>
        {children}
      </TrainerProvider>
    </PreferencesProvider>,
  )
const doc = { querySelector: () => null, querySelectorAll: () => [], documentElement: { getAttribute: () => 'light' } }
const source = { document: doc, location: { href: 'https://krhomebase.com/?section=tasks' }, innerWidth: 1280, innerHeight: 820 } as unknown as Window
const boxes = (html: string) => [...html.matchAll(/<input[^>]*type="checkbox"[^>]*>/g)].map((match) => match[0].includes('checked'))

describe('Help tours in Preferences', () => {
  it('is on for everyone but a Super Admin until the person chooses', () => {
    expect(boxes(draw(<TrainerPreferencesCard />))).toEqual([true])
    expect(boxes(draw(<TrainerPreferencesCard />, true))).toEqual([false])
    expect(boxes(draw(<TrainerPreferencesCard />, true, { enabled: true }))).toEqual([true])
  })

  it('folds the list, and shows each tour with its status and its own box', () => {
    expect(draw(<TrainerPreferencesCard />)).not.toContain('trainer-tour-row')
    const html = draw(<TrainerPreferencesCard startOpen />, false, { tours: { 'homebase-feedback': { state: 'off', version: 1 } } })
    expect(html).toContain('Sending feedback')
    expect(html).toContain('>Off</td>')
    // The switch for all tours, then one box for each tour; only Feedback is off.
    expect(boxes(html)).toEqual([true, ...TRAINER_TOURS.map((tour) => tour.id !== 'homebase-feedback')])
    expect(html).toContain('trainer-show-all-again')
  })

  it('words each state', () => {
    expect(tourStateWords(undefined, 1)).toBe('Not seen')
    expect(tourStateWords({ state: 'done', version: 1 }, 1)).toBe('Seen')
    expect(tourStateWords({ state: 'skipped', version: 1 }, 1)).toBe('Skipped')
    expect(tourStateWords({ state: 'done', version: 1 }, 2)).toBe('Updated since you saw it')
    expect(tourStateWords({ state: 'off', version: 1 }, 2)).toBe('Off')
  })
})

describe('the Feedback window', () => {
  const form = (isDeveloper: boolean) => renderToStaticMarkup(<FeedbackRequestForm disabledReason={null} isDeveloper={isDeveloper} onSent={() => undefined} sourceWindow={source} />)

  it('has the ? button, and no open tour before it has read who the person is', () => {
    const html = draw(<HomebaseFeedbackPanel sourceWindow={source} />)
    expect(html).toContain('Help tour: Sending feedback')
    expect(html).not.toContain('KRTrainer')
  })

  it('shows markers to Internal Developers only', () => {
    expect(form(true)).toContain('feedback-marker-chips')
    expect(form(true)).toContain('feedback-pick-row')
    expect(form(false)).not.toMatch(/marker|data-kr-id=&quot;/i)
  })
})
