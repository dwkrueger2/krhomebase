'use client'
// file: apps/web/features/gpt/useModelInUse.client.ts
/**
 * The model a person's AI request goes to, for the hover of every button that sends to AI (web patch 688): the Tidy
 * with AI wand, Suggest billing note and Read with AI. Reads `GET /v1/gpt/models` once per page (every button shares
 * the one read; a failure is tried again on the next button drawn) and the person's own model from the preferences,
 * and answers the choice (`chooseGptModel`) and its hover line (`modelInUseLine`). Nothing is sent to the AI.
 *
 * @returns The choice and the line, both null until the list is read.
 */

import { useEffect, useMemo, useState } from 'react'
import { chooseGptModel, type GptModelChoicesData, type GptModelChoiceResult } from '@krhomebase/contracts'
import { fetchGptModels } from '@/features/gpt/api.client'
import { modelInUseLine } from '@/features/gpt/modelInUse'
import { usePreferences } from '@/features/preferences/PreferencesProvider.client'
import { L } from '@/lib/KRUtilities'

/** The one read for the page. */
let shared: Promise<GptModelChoicesData> | null = null

/** Reads the model list once per page. */
function readModels(): Promise<GptModelChoicesData> {
  if (!shared) {
    shared = fetchGptModels().catch((caught: unknown) => {
      shared = null
      throw caught
    })
  }
  return shared
}

export interface ModelInUse {
  /** What `chooseGptModel` answers, or null while not read. */
  choice: GptModelChoiceResult | null
  /** The hover line, or null while not read. */
  line: string | null
}

/** See the file comment. */
export function useModelInUse(): ModelInUse {
  const { data } = usePreferences()
  const [models, setModels] = useState<GptModelChoicesData | null>(null)

  useEffect(() => {
    let current = true
    readModels()
      .then((read) => {
        if (current) setModels(read)
      })
      .catch((caught: unknown) => L(`[MODEL_IN_USE:45] models not read error=${caught instanceof Error ? caught.message : 'unknown'}`))
    return () => {
      current = false
    }
  }, [])

  return useMemo(() => {
    const choice = models ? chooseGptModel(models.models, data.preferences.aiModelCode) : null
    return { choice, line: modelInUseLine(choice) }
  }, [data.preferences.aiModelCode, models])
}
