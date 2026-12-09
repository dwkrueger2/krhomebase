// file: apps/web/features/gpt/modelInUse.test.ts
/**
 * Tests for the model line on the hover of every button that sends to AI (web patch 688).
 * Run: `pnpm --dir apps/web exec vitest run features/gpt/modelInUse.test.ts`.
 */

import { describe, expect, it } from 'vitest'
import { chooseGptModel, type GptModelChoice } from '@krhomebase/contracts'
import { modelInUseLine, pickedModelLine, withModelLine } from '@/features/gpt/modelInUse'

const FIRM: GptModelChoice = { gptCode: 'FIRM001', name: 'Gemini · gemini-flash', connection: 'gemini', model: 'gemini-flash', isDefault: true, ready: true, usable: true }
const MINE: GptModelChoice = { gptCode: 'MINE002', name: 'OpenAI · gpt-mini', connection: 'openai', model: 'gpt-mini', isDefault: false, ready: true, usable: true }

describe('model line', () => {
  it('names the firm default when the person has no model of their own', () => {
    expect(modelInUseLine(chooseGptModel([FIRM, MINE], null))).toBe('Model: Gemini · gemini-flash (FIRM001), the firm default.')
  })

  it("names the person's own model and says it is not the firm default", () => {
    expect(modelInUseLine(chooseGptModel([FIRM, MINE], 'MINE002'))).toBe('Model: OpenAI · gpt-mini (MINE002), your own choice (not the firm default).')
  })

  it('says when no model is ready, and nothing while the list is not read', () => {
    expect(modelInUseLine(chooseGptModel([], null))).toContain('none ready')
    expect(modelInUseLine(null)).toBeNull()
    expect(withModelLine('Tip.', null)).toBe('Tip.')
    expect(withModelLine('Tip.', 'Model: X.')).toBe('Tip.\nModel: X.')
  })

  it('names the model picked in a Test dialog, else the firm default', () => {
    expect(pickedModelLine([FIRM, MINE], 'MINE002')).toBe('Model: OpenAI · gpt-mini (MINE002).')
    expect(pickedModelLine([FIRM, MINE], '')).toBe('Model: Gemini · gemini-flash (FIRM001), the firm default.')
    expect(pickedModelLine(null, '')).toBeNull()
  })
})
