// file: apps/web/features/gpt/gptGatewayRows.ts
/**
 * Display helpers for the GPT Model Gateway page (Settings plan, stage 7), moved out of the old `GptModelsPanel`
 * (`modelFromConnection`, `defaultSettings`, `defaultCredential`, `providerLabel`, the credential lookup and the
 * readiness copy text). No API calls and no rules: the API and the Worker decide everything.
 *
 * Changed from the old panel: the ledger State shows the connection's own word (configured or unconfigured) instead
 * of "prototype"; the credential editor no longer keeps a second copy of the key name (`credential`), only `keyName`;
 * a key saved in the old form is described as such (new `keyFormat`).
 */

import {
  GPT_CONNECTION_LABELS,
  GPT_DEFAULT_GENERATION_SETTINGS,
  GPT_DEFAULT_RATE_SETTINGS,
  GPT_GEMINI_37_FLASH_RATE_SETTINGS,
  type GptConnectionType,
  type GptCredentialStatus,
  type GptGatewayData,
  type GptModelConnection,
  type GptModelSettings,
  type GptProvider,
  type GptReadinessData,
} from '@krhomebase/contracts'
import { diagnosisLabel, diagnosisLines, type GptProblem } from '@/features/gpt/gptDiagnosis'

/** A row of the "Models in use" ledger: a saved connection whose type has an editor. */
export interface GptModelRow {
  /** The connection's row id. */
  id: string
  krGptConnectionId: string
  provider: GptProvider
  model: string
  displayName: string
  state: 'configured' | 'unconfigured'
  enabled: boolean
  /** Web patch 607 (migration GPT004): the seven-character code, or null before the migration. */
  gptCode: string | null
  /** Web patch 607: true on the firm's default model connection. */
  isDefault: boolean
}

/** The credential fields the editors hold; `key` is sent once by Update API Credential and then cleared. */
export interface GptCredentialDraft {
  keyName: string
  key: string
  config1: string
  config2: string
  config3: string
}

/** Busy states shared by the editors (old `GptSelectedConnectionBusy`). */
export type GptEditorBusy = 'readiness' | 'save' | 'credential' | 'remove-key' | 'report' | 'delete' | null

/**
 * What an editor's form holds that Save Settings saves (web patch 606): the model id, the settings and the non-secret
 * credential values. The key is not part of it (it has its own save).
 */
export interface GptFormSnapshot {
  model: string
  settings: GptModelSettings
  credential: Omit<GptCredentialDraft, 'key'>
  /** Web patch 607: "Set as default" is part of the form. */
  isDefault: boolean
}

/** A value as JSON with its object keys sorted, so two snapshots compare by content, not by key order. */
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>).sort().map((key) => `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`).join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

/**
 * True when the form differs from what was saved (the Unsaved Changes Standard, rule 1, web patch 606): a field
 * changed back to its saved value makes the form clean again.
 */
export function formChanged(current: GptFormSnapshot, saved: GptFormSnapshot): boolean {
  return stableJson(current) !== stableJson(saved)
}

/** The snapshot of a form: its model, settings, credential values without the key, and the default box. */
export function formSnapshot(model: string, settings: GptModelSettings, credential: GptCredentialDraft, isDefault = false): GptFormSnapshot {
  const { key: _key, ...rest } = credential
  return { model, settings, credential: rest, isDefault }
}

/** The old ledger's Connection column. */
export function providerLabel(provider: string): string {
  if (provider === 'cloudflare-ai-gateway') return 'Cloudflare Gateway'
  if (provider === 'openai') return 'OpenAI Direct'
  return 'Gemini Direct'
}

/** The old dialog's label for a connection type. */
export const connectionLabel = (value: GptConnectionType): string => GPT_CONNECTION_LABELS[value] ?? value

/** The old display name: "Gemini 3.7 Flash" for that model, otherwise "{provider} · {model}". */
export function modelDisplayName(provider: string, model: string): string {
  return model === 'gemini-3.7-flash' ? 'Gemini 3.7 Flash' : `${provider} · ${model}`
}

/**
 * The name of a row whose model was changed with the editor's pencil (web patch 604). It keeps the row's own provider
 * part ("Cloudflare AI Gateway · openai/gpt-6.2-sol"); a Gemini row ("Gemini 3.7 Flash", no provider part) becomes
 * "Gemini · <model>" as before. Until web patch 604 every changed model was named "Gemini · <model>", which the save
 * then stored for a Cloudflare or OpenAI connection too.
 */
export function renamedModelDisplayName(row: Pick<GptModelRow, 'displayName' | 'provider'>, model: string): string {
  if (model === 'gemini-3.7-flash') return 'Gemini 3.7 Flash'
  const cut = row.displayName.indexOf(' · ')
  const prefix = cut > 0 ? row.displayName.slice(0, cut) : row.provider === 'gemini' ? 'Gemini' : providerLabel(row.provider)
  return `${prefix} · ${model}`
}

/** One saved connection as a ledger row, or null for Anthropic-Claude and Other (no editor yet). */
export function modelFromConnection(connection: GptModelConnection): GptModelRow | null {
  const type = connection.connection
  if (type !== 'gemini' && type !== 'openai' && type !== 'cloudflare-ai-gateway') return null
  return {
    id: connection.id,
    krGptConnectionId: connection.krGptConnectionId || connection.id,
    provider: type,
    model: connection.model,
    displayName: modelDisplayName(connection.provider, connection.model),
    state: connection.state,
    enabled: connection.enabled,
    gptCode: connection.gptCode ?? null,
    isDefault: connection.isDefault === true,
  }
}

/** The ledger rows, sorted by display name (the old default sort). */
export function modelRows(connections: GptModelConnection[]): GptModelRow[] {
  return connections
    .map(modelFromConnection)
    .filter((row): row is GptModelRow => row !== null)
    .sort((a, b) => a.displayName.localeCompare(b.displayName))
}

/** A complete editor state for one model (old `defaultSettings`). */
export function defaultSettings(model: Pick<GptModelRow, 'provider' | 'model' | 'enabled'>): GptModelSettings {
  return {
    ...GPT_DEFAULT_GENERATION_SETTINGS,
    ...(model.provider === 'gemini' ? { maxOutputTokens: 65536, thinkingLevel: 'medium' as const } : {}),
    ...(model.model === 'gemini-3.7-flash' ? GPT_GEMINI_37_FLASH_RATE_SETTINGS : GPT_DEFAULT_RATE_SETTINGS),
    approvedApiKey: `${model.provider}-primary`,
    enabled: model.enabled,
    storePromptAndResponse: false,
  }
}

/** The stored key that belongs to a row and key name (old lookup: the name first, then any key for the model). */
export function credentialStatusFor(gateway: Pick<GptGatewayData, 'credentials'> | null, row: Pick<GptModelRow, 'provider' | 'model'>, keyName: string | undefined): GptCredentialStatus | null {
  const forModel = (gateway?.credentials ?? []).filter((item) => item.provider === row.provider && item.llmModel === row.model)
  return forModel.find((item) => !keyName || item.credential === keyName) ?? forModel[0] ?? null
}

/**
 * The settings saved for a row (web patch 609, migration GPT005): the connection's own, else the application's one
 * saved row when it was saved for this model (before GPT005 every model shared that row).
 */
export function savedSettingsFor(gateway: GptGatewayData | null, row: GptModelRow): GptGatewayData['savedSettings'] {
  const own = gateway?.connections.find((connection) => connection.id === row.id)?.savedSettings
  if (own) return own
  const shared = gateway?.savedSettings
  return shared && shared.model.provider === row.provider && shared.model.model === row.model ? shared : null
}

/** The editor's credential fields from the saved connection, the saved settings and the stored key (old load). */
export function credentialDraftFor(gateway: GptGatewayData | null, connection: GptModelConnection | undefined, row: GptModelRow): GptCredentialDraft {
  const saved = savedSettingsFor(gateway, row)
  const metadata = saved && saved.model.provider === row.provider && saved.model.model === row.model ? saved.credentialMetadata : undefined
  const stored = credentialStatusFor(gateway, row, connection?.credentialName)
  const keyName = connection?.credentialName || metadata?.keyName || metadata?.credential || stored?.credential || 'api-key'
  return {
    keyName,
    key: '',
    config1: connection?.config1 || metadata?.config1 || stored?.config1 || '',
    config2: connection?.config2 || metadata?.config2 || stored?.config2 || 'krhomebase',
    config3: connection?.config3 || metadata?.config3 || stored?.config3 || '',
  }
}

/** The editor's settings for a row: defaults, then the settings saved for this model (`savedSettingsFor`). */
export function settingsFor(gateway: GptGatewayData | null, row: GptModelRow): { settings: GptModelSettings; saved: boolean } {
  const saved = savedSettingsFor(gateway, row)
  const defaults = defaultSettings(row)
  if (!saved) return { settings: defaults, saved: false }
  return { settings: { ...defaults, ...saved.settings }, saved: true }
}

/** The old "Credential status" words. */
export function credentialStatusText(status: GptCredentialStatus | null): string {
  if (!status?.hasKey) return 'not configured'
  if (!status.isKeyEncrypted) return 'configured; plaintext legacy row'
  if (status.keyFormat === 'legacy') return 'configured with the old key form; save the key again'
  return 'configured and Worker-encrypted'
}

/** A sentence in quotes for the readiness result, or "No text returned" when the model sent none (web patch 611). */
export function readinessQuote(text: string): string {
  return text.trim() ? `"${text.trim()}"` : 'No text returned'
}

/** The readiness reply (or why it failed) as JSON for "Copy JSON response" (web patch 611): what was sent, the reply, tokens and cost; never a key. */
export function readinessJson(readiness: GptReadinessData | GptProblem): string {
  return JSON.stringify(readiness, null, 2)
}

/** The text Copy puts on the clipboard (old `copyReadiness`; never a key). */
export function readinessCopyText(status: string, readiness: GptReadinessData | null, problem: GptProblem | null = null): string {
  const lines = [status]
  if (problem) lines.push(diagnosisLabel(problem.kind), ...diagnosisLines(problem))
  if (readiness) {
    lines.push(
      `Sent: ${readinessQuote(readiness.sent)}`,
      `Readiness Response: ${readinessQuote(readiness.text)}`,
      `Provider: ${readiness.provider || '—'}`,
      `Model: ${readiness.model || '—'}`,
      `Latency: ${readiness.latencyMs ?? '—'} ms`,
      `Total tokens: ${readiness.usage.totalTokens ?? 0}`,
      `Cost: $${Number(readiness.cost.total || 0).toFixed(6)}`,
    )
  }
  return lines.filter(Boolean).join('\n')
}

/** A number as an input's value ('' when not a number). */
export function numericInput(value: number | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : ''
}
