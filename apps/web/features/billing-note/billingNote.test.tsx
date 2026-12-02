// file: apps/web/features/billing-note/billingNote.test.tsx
// The AI billing note's screen helpers (web patch 609): the date of the work, the dialog's date form, the matter a new
// entry goes on, the instructions line, the AI model hint, and the block before anything is asked. Web patch 610: the test
// dialog's lines (a failure with the GPT Worker's code and request id, seconds, cost) and that it draws nothing closed.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { GptModelChoicesData } from '@krhomebase/contracts'
import { aiModelHint } from '@/features/preferences/components/AiModelPreferencesCard.client'
import { listPlace, nextOption, withCodeChips } from '@/features/preferences/components/AiModelPicker.client'
import { BillingNoteApiError } from './api.client'
import { instructionsStatus } from './components/BillingNoteAiCard.client'
import { billingNoteOffer, responseTimeText, secondsText } from './billingNoteText'
import BillingNoteTestDialog, { costText, testFailureText } from './components/BillingNoteTestDialog.client'
import { dialogDate, entryMatterNumber, workDateOf } from './components/BillingNoteSuggestBlock.client'

const models: GptModelChoicesData = {
  firmDefaultCode: 'FIRM123',
  models: [
    { gptCode: 'FIRM123', name: 'Gemini · gemini-3.7-flash', connection: 'gemini', model: 'gemini-3.7-flash', isDefault: true, ready: true, usable: true },
    { gptCode: 'MINE456', name: 'Open AI · gpt-6', connection: 'openai', model: 'gpt-6', isDefault: false, ready: true, usable: true },
    { gptCode: 'OTHR789', name: 'Other · x', connection: 'other', model: 'x', isDefault: false, ready: false, usable: false },
  ],
}

describe('the billing note block', () => {
  it('works out the date of the work and the dialog form of it', () => {
    expect(workDateOf(null, new Date(2026, 11, 1, 9))).toBe('2026-12-01')
    expect(workDateOf(new Date(2026, 10, 28, 15).toISOString())).toBe('2026-11-28')
    expect(workDateOf('not a date', new Date(2026, 0, 2))).toBe('2026-01-02')
    expect(dialogDate('2026-11-28')).toBe('11/28/2026')
  })

  it("puts a new entry on the composer's matter, else the General Matter", () => {
    const record = { matters: [{ id: 'm1', matterNumber: '501.1', title: 'Estate' }, { id: 'm0', matterNumber: '501.0', title: 'General' }] }
    expect(entryMatterNumber(record, 'm1')).toBe('501.1')
    expect(entryMatterNumber(record, null)).toBe('501.0')
    expect(entryMatterNumber({ matters: [] }, null)).toBe('')
  })
})

describe('the Billing Rates card and the AI model card', () => {
  it('says who uploaded the instructions, or that there are none', () => {
    expect(instructionsStatus({ exists: false, markdown: '', updatedAt: null, updatedByName: null })).toContain('No GPT instructions uploaded yet')
    expect(instructionsStatus({ exists: true, markdown: '# x', updatedAt: null, updatedByName: 'Pat Sample' })).toBe('Uploaded by Pat Sample.')
  })

  it('names the model in use: the person\'s own, the firm default, or none', () => {
    expect(aiModelHint(models, null)).toBe('Used now: FIRM123 Gemini · gemini-3.7-flash.')
    expect(aiModelHint(models, 'MINE456')).toBe('Used now: MINE456 Open AI · gpt-6.')
    expect(aiModelHint(models, 'GONE000')).toContain('no longer offered, so the firm default is used: FIRM123')
    expect(aiModelHint(models, 'OTHR789')).toContain('firm default is used')
    expect(aiModelHint({ firmDefaultCode: null, models: [] }, null)).toContain('No AI model is set up yet')
  })

  it('renders the AI billing note card loading before its read', async () => {
    const { default: BillingNoteAiCard } = await import('./components/BillingNoteAiCard.client')
    expect(renderToStaticMarkup(<BillingNoteAiCard />)).toContain('data-kr-id="billing-note-ai-KRModuleCard"')
  })
})

describe('the model picker and the response time (web patch 612)', () => {
  it('draws the code as its own chip and keeps the rest of the line', () => {
    const html = renderToStaticMarkup(<>{withCodeChips('Firm default (FIRM123 Gemini)', ['FIRM123'])}</>)
    expect(html).toMatch(/^Firm default \(<code[^>]*font-mono[^>]*>FIRM123<\/code> Gemini\)$/)
    expect(renderToStaticMarkup(<>{withCodeChips('Firm default', [])}</>)).toBe('Firm default')
  })

  it('skips a model that cannot be used, and stays at the ends', () => {
    const options = [{ value: '', text: 'a' }, { value: 'b', text: 'b', disabled: true }, { value: 'c', text: 'c' }]
    expect([nextOption(options, 0, 1), nextOption(options, 2, 1), nextOption(options, 2, -1), nextOption(options, 0, -1)]).toEqual([2, 2, 0, 0])
  })

  it('opens the list under the field, or above it near the bottom of the window', () => {
    expect(listPlace({ top: 100, bottom: 124, left: 10, width: 340 }, 800)).toEqual({ left: 10, width: 340, top: 125 })
    expect(listPlace({ top: 740, bottom: 764, left: 10, width: 340 }, 800)).toEqual({ left: 10, width: 340, bottom: 61 })
  })

  it('keeps the response time, and says when the request failed', () => {
    expect(responseTimeText({ totalMs: 7420, modelMs: 6907 })).toBe('7.4 s (model 6.9 s)')
    expect(responseTimeText({ totalMs: 31000, modelMs: null })).toBe('Failed after 31.0 s')
  })
})

describe('when a WorkStream entry offers the billing note (web patch 615)', () => {
  it('needs a note, and never a billing document KR Homebase sent', () => {
    expect(billingNoteOffer({ documentRecordId: null }, false, 'Called Pat.')).toBe('on')
    expect(billingNoteOffer({ documentRecordId: null }, false, '  ')).toBe('hidden')
    expect(billingNoteOffer({ documentRecordId: 'doc-1' }, false, 'Invoice sent.')).toBe('hidden')
    expect(billingNoteOffer(null, true, '')).toBe('off')
    expect(billingNoteOffer(null, true, 'Called Pat.')).toBe('on')
  })
})

describe('the billing note test dialog', () => {
  it("says a failure with the GPT Worker's code and the request id", () => {
    const timeout = new BillingNoteApiError('BILLING_NOTE_MODEL_UNAVAILABLE', 'The AI model took more than 90 seconds to answer.', 503, 'GPT_WORKER_TIMEOUT', 'req-1')
    expect(testFailureText(timeout)).toBe('The AI model took more than 90 seconds to answer. (BILLING_NOTE_MODEL_UNAVAILABLE · GPT_WORKER_TIMEOUT · request req-1)')
    expect(testFailureText(new BillingNoteApiError('FORBIDDEN', 'You may not do this.', 403))).toBe('You may not do this. (FORBIDDEN)')
    expect(testFailureText('odd')).toBe('The test did not complete.')
  })

  it('writes seconds and a cost of fractions of a cent', () => {
    expect(secondsText(2380)).toBe('2.4 s')
    expect(costText(0.00123)).toBe('$0.0012')
  })

  it('draws nothing while closed', () => {
    expect(renderToStaticMarkup(<BillingNoteTestDialog onClose={() => undefined} open={false} />)).toBe('')
  })
})
