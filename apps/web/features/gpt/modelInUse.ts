// file: apps/web/features/gpt/modelInUse.ts
/**
 * The words that name the AI model a button sends to (web patch 688; the requester, Dec 8, 2026: "anything that is
 * sent to AI that has a button to send make sure the hover on that button tells us the model that is used"). Pure, so
 * the buttons and their tests read the same rule. The model itself is chosen by contracts `chooseGptModel`, as the API
 * chooses it: the person's own model when it can be used, else the firm default.
 */

import type { GptModelChoice, GptModelChoiceResult } from '@krhomebase/contracts'

/**
 * "Gemini · gemini-3.7-flash (ABC1234)": a model's name and its GPT code.
 *
 * @param model - The model.
 */
export function modelName(model: Pick<GptModelChoice, 'name' | 'gptCode'>): string {
  return `${model.name} (${model.gptCode})`
}

/**
 * The hover line for a model chosen for the person: "Model: Gemini · gemini-3.7-flash (ABC1234), the firm default."
 * or "..., your own choice (not the firm default)." Null while the list is not read yet or could not be read.
 *
 * @param choice - What `chooseGptModel` answered, or null when the list is not known.
 */
export function modelInUseLine(choice: GptModelChoiceResult | null): string | null {
  if (!choice) return null
  if (!choice.model) return 'Model: none ready. A super admin sets the firm default in Firm Settings → GPT Model Gateway.'
  return choice.source === 'firm-default'
    ? `Model: ${modelName(choice.model)}, the firm default.`
    : `Model: ${modelName(choice.model)}, your own choice (not the firm default).`
}

/**
 * The hover line for a model picked on the screen (a Test dialog): the picked model, else the firm default.
 *
 * @param models - The gateway's models (null while not read).
 * @param pickedCode - The GPT code picked, or empty for the firm default.
 */
export function pickedModelLine(models: readonly GptModelChoice[] | null, pickedCode: string | null | undefined): string | null {
  if (!models) return null
  const picked = pickedCode ? models.find((model) => model.gptCode === pickedCode) : undefined
  if (picked) return `Model: ${modelName(picked)}${picked.isDefault ? ', the firm default' : ''}.`
  const firm = models.find((model) => model.isDefault)
  return firm ? `Model: ${modelName(firm)}, the firm default.` : 'Model: none ready. A super admin sets the firm default.'
}

/**
 * A tip with its model line after it, on a line of its own.
 *
 * @param tip - The button's own tip.
 * @param line - The model line, or null while not known.
 */
export function withModelLine(tip: string, line: string | null): string {
  return line ? `${tip}\n${line}` : tip
}
