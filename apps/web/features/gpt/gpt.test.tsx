// file: apps/web/features/gpt/gpt.test.tsx
/**
 * GPT Model Gateway (Settings plan, stage 7): the display helpers (ledger rows, defaults, credential words, editor
 * drafts, copy text), the browser client's error handling (the "cannot be reached" state, Worker codes), and first
 * draws rendered to text: the page with connections, the empty card, the loading state, the cannot-be-reached
 * notice, the Edit Model Connection dialog (add and edit) and both editors. Made-up values only.
 *
 * Run: pnpm --dir apps/web exec vitest run features/gpt/gpt.test.tsx
 */

import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GptGatewayData, GptModelConnection } from '@krhomebase/contracts'
import { fetchGptGateway, GptApiError, gptErrorSentence, GPT_UNAVAILABLE_SENTENCE, saveGptCredential } from '@/features/gpt/api.client'
import GptConnectionDialog from '@/features/gpt/components/GptConnectionDialog.client'
import GptConnectionEditor from '@/features/gpt/components/GptConnectionEditor.client'
import GptConnectionEditorV2 from '@/features/gpt/components/GptConnectionEditor_v2.client'
import GptModelsLedger from '@/features/gpt/components/GptModelsLedger.client'
import GptGeminiEditorV2 from '@/features/gpt/components/GptGeminiEditor_v2.client'
import GptGatewayInfoDialog, { modelDocLinks } from '@/features/gpt/components/GptGatewayInfoDialog.client'
import { readDiagnosis } from '@/features/gpt/gptDiagnosis'
import { GptReadinessPanel, type GptEditorProps } from '@/features/gpt/components/GptEditorParts.client'
import GptGeminiEditor from '@/features/gpt/components/GptGeminiEditor.client'
import GptModelGatewayPage, { GptUnavailableNotice } from '@/features/gpt/components/GptModelGatewayPage.client'
import { credentialDraftFor, credentialStatusText, defaultSettings, formChanged, formSnapshot, modelFromConnection, modelRows, providerLabel, readinessCopyText, readinessJson, renamedModelDisplayName, settingsFor, type GptModelRow } from '@/features/gpt/gptGatewayRows'

const connection = (id: string, type: GptModelConnection['connection'], provider: string, model: string, extra: Partial<GptModelConnection> = {}): GptModelConnection => ({
  id,
  krGptConnectionId: `kr-gpt-${id}`,
  connection: type,
  provider,
  model,
  credentialName: 'api-key',
  config1: null,
  config2: null,
  config3: null,
  state: 'unconfigured',
  enabled: true,
  ...extra,
})

const GATEWAY: GptGatewayData = {
  applicationId: 'krhomebase',
  connections: [
    connection('c-gem', 'gemini', 'Gemini', 'gemini-3.7-flash', { state: 'configured', credentialName: 'krhomebase-gemini-key', config1: 'project-id-1' }),
    connection('c-oai', 'openai', 'Open AI', 'gpt-4.1'),
    connection('c-other', 'other', 'Mistral', 'm-1'),
  ],
  credentials: [{ provider: 'gemini', llmModel: 'gemini-3.7-flash', credential: 'krhomebase-gemini-key', hasKey: true, isKeyEncrypted: true, keyFormat: 'current', config1: 'project-id-1', config2: 'krhomebase', config3: null }],
  savedSettings: { model: { provider: 'gemini', model: 'gemini-3.7-flash' }, settings: { maxOutputTokens: 4096, thinkingLevel: 'high' }, credentialMetadata: { keyName: 'krhomebase-gemini-key' } },
  usage: {
    applicationId: 'krhomebase',
    rows: [{ modelProvider: 'gemini', modelName: 'gemini-3.7-flash', krGptConnectionId: 'kr-gpt-c-gem', requestCount: 2, inputTokens: 40, cachedTokens: 0, outputTokens: 2, totalTokens: 42, totalCost: 0.0000375, lastRequestedAt: '2026-11-12T10:00:00Z' }],
    totals: { requestCount: 2, inputTokens: 40, cachedTokens: 0, outputTokens: 2, totalTokens: 42, totalCost: 0.0000375 },
  },
}

afterEach(() => vi.unstubAllGlobals())

describe('display helpers', () => {
  it('lists only connections with an editor, sorted by name, with the old labels', () => {
    expect(modelFromConnection(GATEWAY.connections[2]!)).toBeNull()
    expect(modelRows(GATEWAY.connections).map((row) => [row.displayName, providerLabel(row.provider), row.state])).toEqual([
      ['Gemini 3.7 Flash', 'Gemini Direct', 'configured'],
      ['Open AI · gpt-4.1', 'OpenAI Direct', 'unconfigured'],
    ])
    expect(providerLabel('cloudflare-ai-gateway')).toBe('Cloudflare Gateway')
  })

  it('starts Gemini 3.7 Flash with its rates and 65,536 tokens, and reads saved settings for that model only', () => {
    const [gemini, openai] = modelRows(GATEWAY.connections)
    expect(defaultSettings(gemini!)).toMatchObject({ maxOutputTokens: 65536, inputRatePerMillion: 0.75, cachedRatePerMillion: 0.075, outputRatePerMillion: 3.75, approvedApiKey: 'gemini-primary' })
    expect(settingsFor(GATEWAY, gemini!)).toMatchObject({ saved: true, settings: { maxOutputTokens: 4096, thinkingLevel: 'high' } })
    expect(settingsFor(GATEWAY, openai!)).toMatchObject({ saved: false, settings: { maxOutputTokens: 1024, approvedApiKey: 'openai-primary' } })
  })

  it('fills the key fields from the connection, never with a key', () => {
    const [gemini, openai] = modelRows(GATEWAY.connections)
    expect(credentialDraftFor(GATEWAY, GATEWAY.connections[0], gemini!)).toEqual({ keyName: 'krhomebase-gemini-key', key: '', config1: 'project-id-1', config2: 'krhomebase', config3: '' })
    expect(credentialDraftFor(GATEWAY, GATEWAY.connections[1], openai!).keyName).toBe('api-key')
  })

  it('describes what is stored about a key', () => {
    const stored = GATEWAY.credentials[0]!
    expect(credentialStatusText(null)).toBe('not configured')
    expect(credentialStatusText(stored)).toBe('configured and Worker-encrypted')
    expect(credentialStatusText({ ...stored, keyFormat: 'legacy' })).toBe('configured with the old key form; save the key again')
    expect(credentialStatusText({ ...stored, isKeyEncrypted: false, keyFormat: 'plain' })).toBe('configured; plaintext legacy row')
  })

  it('copies the readiness status and reply', () => {
    const text = readinessCopyText('Readiness check succeeded.', { sent: 'Are you there?', text: 'YES', provider: 'gemini', model: 'gemini-3.7-flash', latencyMs: 210, usage: { inputTokens: 20, cachedTokens: 0, outputTokens: 1, totalTokens: 21 }, cost: { input: 0, cached: 0, output: 0, total: 0.0000188 } })
    expect(text.split('\n')).toEqual(['Readiness check succeeded.', 'Sent: "Are you there?"', 'Readiness Response: "YES"', 'Provider: gemini', 'Model: gemini-3.7-flash', 'Latency: 210 ms', 'Total tokens: 21', 'Cost: $0.000019'])
  })
})

describe('readiness result (web patch 611)', () => {
  const readiness = { sent: 'Are you there?', text: 'YES', provider: 'gemini', model: 'gemini-3.7-flash', latencyMs: 210, usage: { inputTokens: 20, cachedTokens: 0, outputTokens: 1, totalTokens: 21 }, cost: { input: 0, cached: 0, output: 0, total: 0.0000188 } }
  const draw = (text: string) => renderToStaticMarkup(<GptReadinessPanel busy={null} copyReadiness={() => undefined} model={modelRows(GATEWAY.connections)[0]!} readiness={{ ...readiness, text }} readinessStatus="" />)

  it('shows what was sent and the reply in quotes, with a JSON copy button', () => {
    const html = draw('YES')
    expect(html).toContain('Sent: &quot;Are you there?&quot;')
    expect(html).toContain('Readiness Response: &quot;YES&quot;')
    expect(html).toContain('title="Copy JSON response"')
    expect(draw('')).toContain('Readiness Response: No text returned')
  })

  it('shows a failed check in the same well: what was sent, the kind of problem, what to do and the provider words', () => {
    const problem = { kind: 'configuration' as const, summary: 'The id has no provider.', nextStep: 'Enter the full id.', code: 'PROVIDER_AI_BINDING_FAILED', providerMessage: '5007: No such model', provider: 'cloudflare-ai-gateway', model: 'gpt-6.2-sol', sent: 'Are you there?', requestId: 'req-9' }
    const html = renderToStaticMarkup(<GptReadinessPanel busy={null} copyReadiness={() => undefined} model={modelRows(GATEWAY.connections)[0]!} readiness={null} readinessProblem={problem} readinessStatus="" />)
    for (const words of ['Sent: &quot;Are you there?&quot;', 'Readiness Response: none. Setup problem', 'What to do: Enter the full id.', '5007: No such model', 'request req-9', 'title="Copy JSON response"']) expect(html).toContain(words)
    expect(readinessCopyText('Failed.', null, problem)).toContain('Setup problem')
    expect(readDiagnosis({ diagnosis: problem })?.kind).toBe('configuration')
    expect(readDiagnosis({ workerError: 'X' })).toBeNull()
  })

  it('copies the whole reply as JSON', () => {
    expect(JSON.parse(readinessJson(readiness))).toEqual(readiness)
  })
})

describe('browser client', () => {
  const reply = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))

  it('marks a missing Worker as the cannot-be-reached state', async () => {
    reply(503, { ok: false, error: { code: 'GPT_GATEWAY_UNAVAILABLE', message: 'x' }, requestId: 'r1' })
    const error = await fetchGptGateway().catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(GptApiError)
    expect((error as GptApiError).unavailable).toBe(true)
    expect((error as GptApiError).message).toBe(GPT_UNAVAILABLE_SENTENCE)
  })

  it("passes the Worker's code on, with a sentence when there is one", async () => {
    reply(502, { ok: false, error: { code: 'GPT_WORKER_REQUEST_FAILED', message: 'x', details: { workerError: 'CREDENTIAL_LEGACY_KEY_UNAVAILABLE' } }, requestId: 'r2' })
    const error = await saveGptCredential({ model: { provider: 'gemini', model: 'gemini-3.7-flash' }, credentialName: 'api-key', key: 'made-up-key' }).catch((caught: unknown) => caught)
    expect((error as GptApiError).unavailable).toBe(false)
    expect(gptErrorSentence(error, 'x')).toBe('This key was saved by the old Worker. Save the key again. (CREDENTIAL_LEGACY_KEY_UNAVAILABLE)')
    expect(gptErrorSentence(new GptApiError('GPT_WORKER_REQUEST_FAILED', 'm', 502, null, 'PROVIDER_HTTP_401'), 'x')).toBe('PROVIDER_HTTP_401')
  })
})

describe('first draws', () => {
  it('draws the panel: intro, transport, ledger, usage report, no editor until a row is chosen', () => {
    const html = renderToStaticMarkup(<GptModelGatewayPage initialData={GATEWAY} />)
    expect(html).toContain('data-kr-id="gpt-model-gateway-workspace"')
    expect(html).toContain('data-kr-id="gpt-models-panel"')
    expect(html).toContain('Model connections')
    expect(html).toContain('Service binding')
    expect(html).toContain('Models in use')
    expect(html).toContain('Gemini 3.7 Flash')
    expect(html).not.toContain('Mistral')
    expect(html).toContain('Usage report · krhomebase')
    expect(html).toContain('42 tokens · $0.000037')
    expect(html).toContain('border-l-4')
    expect(html).not.toContain('data-kr-element="gpt-model-editor"')
    expect(html).not.toContain('firm-settings-gpt-connection-dialog')
  })

  it('draws the empty card when nothing is saved, and the loading line before the first read', () => {
    const empty = renderToStaticMarkup(<GptModelGatewayPage initialData={{ ...GATEWAY, connections: [], credentials: [] }} />)
    expect(empty).toContain('data-kr-id="gpt-model-connections-empty"')
    expect(empty).toContain('Add Model Connection')
    expect(empty).toContain('No model connections saved yet.')
    expect(renderToStaticMarkup(<GptModelGatewayPage />)).toContain('Loading saved GPT model connections...')
  })

  it('draws the cannot-be-reached notice', () => {
    const html = renderToStaticMarkup(<GptUnavailableNotice detail="" onRetry={() => undefined} unavailable />)
    expect(html).toContain('GPT Model Gateway cannot be reached right now.')
    expect(html).toContain('Try again')
  })

  it('draws the Edit Model Connection dialog with its id, for adding and for editing', () => {
    const add = renderToStaticMarkup(<GptConnectionDialog editConnection={null} onClose={() => undefined} onDeleted={() => undefined} onSaved={() => undefined} />)
    expect(add).toContain('data-kr-id="firm-settings-gpt-connection-dialog"')
    expect(add).toContain('MODEL CONNECTION')
    expect(add).toContain('Add a model connection')
    expect(add).toContain('Saved as the connection type: Cloudflare AI Gateway.')
    expect(add).toContain('State: Unconfigured')
    expect(add).toContain('max-w-[520px]')
    expect(add).not.toContain('Delete model')
    const edit = renderToStaticMarkup(<GptConnectionDialog editConnection={GATEWAY.connections[0]!} onClose={() => undefined} onDeleted={() => undefined} onSaved={() => undefined} />)
    expect(edit).toContain('Edit model connection')
    expect(edit).toContain('Delete model')
    expect(edit).toContain('Save changes')
    expect(edit).toContain('value="gemini-3.7-flash"')
  })

  it('draws both editors with the old texts, never a key', () => {
    const [gemini, openai] = modelRows(GATEWAY.connections)
    const props = (row: NonNullable<typeof gemini>): GptEditorProps => ({
      model: row, settings: defaultSettings(row), credential: { keyName: 'api-key', key: '', config1: '', config2: 'krhomebase', config3: '' }, credentialStatus: GATEWAY.credentials[0]!, readiness: null, readinessStatus: '', busy: null, settingsSaved: false,
      updateSetting: () => undefined, updateModel: () => undefined, updateCredential: () => undefined, checkReadiness: () => undefined, saveCredential: () => undefined, saveSettings: () => undefined, loadUsageReport: () => undefined, copyReadiness: () => undefined, onDelete: () => undefined,
    })
    const geminiHtml = renderToStaticMarkup(<GptGeminiEditor {...props(gemini!)} />)
    expect(geminiHtml).toContain('Selected connection · Gemini Direct')
    expect(geminiHtml).toContain('kr-gpt-connection-id:')
    expect(geminiHtml).toContain('Credential status: configured and Worker-encrypted')
    expect(geminiHtml).toContain('Update API Credential')
    expect(geminiHtml).toContain('data-kr-id="gpt-model-editor-gemini-3.7-flash"')
    const openaiHtml = renderToStaticMarkup(<GptConnectionEditor {...props(openai!)} providerKind="openai" />)
    expect(openaiHtml).toContain('OpenAI Direct')
    expect(openaiHtml).toContain('Approved API key reference')
    expect(openaiHtml).toContain('Save Credential')
    expect(openaiHtml).toContain('data-kr-gpt-provider="openai"')
  })

  it('lays the OpenAI and Cloudflare editor out as the Gemini editor, help in info tips (web patch 603)', () => {
    const [, openai] = modelRows(GATEWAY.connections)
    const row = (model: string, provider: GptModelRow['provider']) => ({ ...openai!, model, provider })
    const props = (model: ReturnType<typeof row>): GptEditorProps => ({
      model, settings: defaultSettings(model), credential: { keyName: 'api-key', key: '', config1: '', config2: 'krhomebase', config3: '' }, credentialStatus: null, readiness: null, readinessStatus: '', busy: null, settingsSaved: true,
      updateSetting: () => undefined, updateModel: () => undefined, updateCredential: () => undefined, checkReadiness: () => undefined, saveCredential: () => undefined, saveSettings: () => undefined, loadUsageReport: () => undefined, copyReadiness: () => undefined, onDelete: () => undefined,
    })
    const gateway = renderToStaticMarkup(<GptConnectionEditorV2 {...props(row('openai/gpt-6.2-sol', 'cloudflare-ai-gateway'))} providerKind="cloudflare-ai-gateway" />)
    expect(gateway).toContain('data-kr-element="gpt-model-editor"')
    expect(gateway).toContain('Selected connection · Cloudflare AI Gateway')
    expect(gateway).toContain('data-kr-element="gpt-editor-fields"')
    // Help texts are tips, never lines beside the fields.
    expect(gateway).not.toContain('<small')
    expect(gateway).toContain('aria-label="Optional for a @cf/... model (blank calls Workers AI directly); needed for every other model."')
    expect(gateway).toContain('Gateway ID')
    expect(gateway).toContain('aria-label="Must be exactly the model id Cloudflare lists')
    expect(gateway).toContain('Cloudflare account ID')
    // An outside provider's model: Thinking level shown, Temperature and Top P greyed.
    expect(gateway).toContain('Thinking level')
    expect(gateway).toMatch(/disabled="" id="gpt-v2c-temperature"/)
    // Nothing changed (web patch 606): Save Settings is greyed (disabled), Discard Changes has nothing to do.
    expect(gateway).toMatch(/data-kr-action="gpt-save-settings" disabled=""/)
    expect(gateway).toContain('Save Credential')
    const workersAi = renderToStaticMarkup(<GptConnectionEditorV2 {...props(row('@cf/meta/llama-3.3-70b-instruct-fp8-fast', 'cloudflare-ai-gateway'))} providerKind="cloudflare-ai-gateway" />)
    expect(workersAi).not.toContain('Thinking level')
    expect(workersAi).not.toMatch(/disabled="" id="gpt-v2c-temperature"/)
    const direct = renderToStaticMarkup(<GptConnectionEditorV2 {...props(row('gpt-5', 'openai'))} providerKind="openai" />)
    expect(direct).toContain('Selected connection · OpenAI Direct')
    expect(direct).toContain('Config 1')
    expect(direct).toContain('aria-label="Must be exactly the model id OpenAI lists')
    expect(direct).not.toContain('Thinking level')
  })

  it('greys the key fields while the binding is in use, and shows INFO for a gateway connection (web patch 605)', () => {
    const [, openai] = modelRows(GATEWAY.connections)
    const model = { ...openai!, model: 'openai/gpt-6.2-sol', provider: 'cloudflare-ai-gateway' as GptModelRow['provider'] }
    const base: GptEditorProps = {
      model, settings: defaultSettings(model), credential: { keyName: 'api-key', key: 'typed', config1: '', config2: 'krhomebase', config3: '' }, credentialStatus: null, readiness: null, readinessStatus: '', busy: null, settingsSaved: true,
      updateSetting: () => undefined, updateModel: () => undefined, updateCredential: () => undefined, checkReadiness: () => undefined, saveCredential: () => undefined, saveSettings: () => undefined, loadUsageReport: () => undefined, copyReadiness: () => undefined, onDelete: () => undefined,
    }
    const binding = renderToStaticMarkup(<GptConnectionEditorV2 {...base} providerKind="cloudflare-ai-gateway" />)
    expect(binding).toContain('data-kr-action="gpt-gateway-info"')
    expect(binding).toContain('Off: the Workers AI binding, no key')
    expect(binding).toMatch(/disabled="" id="gpt-v2c-key-name"/)
    expect(binding).toMatch(/disabled="" id="gpt-v2c-key"/)
    expect(binding).toMatch(/disabled="" id="gpt-v2c-config1"/)
    expect(binding).not.toContain('value="typed"')
    // A saved key: the switch is on and locked, the fields open.
    const saved = renderToStaticMarkup(<GptConnectionEditorV2 {...base} credentialStatus={{ ...GATEWAY.credentials[0]!, hasKey: true }} providerKind="cloudflare-ai-gateway" />)
    expect(saved).toMatch(/disabled="" id="gpt-v2c-own-key" type="checkbox" checked=""/)
    expect(saved).not.toMatch(/disabled="" id="gpt-v2c-key-name"/)
    // OpenAI Direct: no INFO, no switch.
    const direct = renderToStaticMarkup(<GptConnectionEditorV2 {...base} model={{ ...model, model: 'gpt-5', provider: 'openai' }} providerKind="openai" />)
    expect(direct).not.toContain('gpt-gateway-info')
    expect(direct).not.toContain('gpt-v2c-own-key')
  })

  it('opens INFO with the docs first and the route in use (web patch 605)', () => {
    const html = renderToStaticMarkup(<GptGatewayInfoDialog hasKey={false} model="openai/gpt-6.2-sol" onClose={() => undefined} open />)
    expect(html.indexOf('gpt-gateway-info-docs')).toBeLessThan(html.indexOf('gpt-gateway-info-route'))
    expect(html).toContain('href="https://developers.cloudflare.com/ai/models/openai/gpt-6.2-sol/"')
    expect(html).toContain('href="https://platform.openai.com/docs/models"')
    expect(html).toContain('This connection uses the Workers AI binding.')
    expect(html).toContain('Credential type')
    expect(renderToStaticMarkup(<GptGatewayInfoDialog hasKey model="openai/gpt-6.2-sol" onClose={() => undefined} open />)).toContain('This connection uses the gateway address with its saved key.')
    expect(modelDocLinks('@cf/meta/llama-3.3-70b-instruct-fp8-fast')[0]!.href).toBe('https://developers.cloudflare.com/workers-ai/models/llama-3.3-70b-instruct-fp8-fast/')
    expect(modelDocLinks('workers-ai/@cf/cloudflare/clairic')[0]!.href).toBe('https://developers.cloudflare.com/workers-ai/models/clairic/')
  })

  it('counts a form as changed only while it differs from what was saved (web patch 606)', () => {
    const [gemini] = modelRows(GATEWAY.connections)
    const credential = { keyName: 'api-key', key: '', config1: '', config2: 'krhomebase', config3: '' }
    const saved = formSnapshot(gemini!.model, defaultSettings(gemini!), credential)
    const changed = formSnapshot(gemini!.model, { ...defaultSettings(gemini!), maxOutputTokens: 2048 }, credential)
    expect(formChanged(changed, saved)).toBe(true)
    // Set back to the saved value: clean again, whatever order the keys were written in.
    const reordered = Object.fromEntries(Object.entries({ ...defaultSettings(gemini!) }).reverse()) as ReturnType<typeof defaultSettings>
    expect(formChanged(formSnapshot(gemini!.model, reordered, credential), saved)).toBe(false)
    // A typed key is not part of the form (it has its own save).
    expect(formChanged(formSnapshot(gemini!.model, defaultSettings(gemini!), { ...credential, key: 'typed' }), saved)).toBe(false)
    expect(formChanged(formSnapshot('openai/gpt-6.2-sol', defaultSettings(gemini!), credential), saved)).toBe(true)
    expect(formChanged(formSnapshot(gemini!.model, defaultSettings(gemini!), { ...credential, config2: 'other' }), saved)).toBe(true)
  })

  it('shows Save in Signal Orange and Discard Changes once the form changed, INFO as the word only, and Remove Saved Key while a key is saved (web patch 606)', () => {
    const [, openai] = modelRows(GATEWAY.connections)
    const model = { ...openai!, model: 'openai/gpt-6.2-sol', provider: 'cloudflare-ai-gateway' as GptModelRow['provider'] }
    const base: GptEditorProps = {
      model, settings: defaultSettings(model), credential: { keyName: 'api-key', key: '', config1: '', config2: 'krhomebase', config3: '' }, credentialStatus: { ...GATEWAY.credentials[0]!, hasKey: true }, readiness: null, readinessStatus: '', busy: null, settingsSaved: false, hasUnsavedWork: true,
      updateSetting: () => undefined, updateModel: () => undefined, updateCredential: () => undefined, checkReadiness: () => undefined, saveCredential: () => undefined, saveSettings: () => undefined, loadUsageReport: () => undefined, copyReadiness: () => undefined, onDelete: () => undefined,
      discardChanges: () => undefined, onRemoveKey: () => undefined,
    }
    const html = renderToStaticMarkup(<GptConnectionEditorV2 {...base} providerKind="cloudflare-ai-gateway" />)
    expect(html).not.toMatch(/data-kr-action="gpt-save-settings" disabled=""/)
    expect(html).toMatch(/data-kr-action="gpt-discard-changes"/)
    expect(html).not.toMatch(/data-kr-action="gpt-discard-changes" disabled=""/)
    expect(html).toContain('data-kr-action="gpt-remove-saved-key"')
    expect(html).toMatch(/data-kr-action="gpt-gateway-info"[^>]*>INFO<\/button>/)
    const clean = renderToStaticMarkup(<GptConnectionEditorV2 {...base} hasUnsavedWork={false} settingsSaved credentialStatus={null} providerKind="cloudflare-ai-gateway" />)
    expect(clean).toMatch(/data-kr-action="gpt-discard-changes" disabled=""/)
    expect(clean).not.toContain('gpt-remove-saved-key')
  })

  it('shows the firm default: a shield in the ledger, the code line and "Set as default" in the editor (web patch 607)', () => {
    const [gemini, openai] = modelRows(GATEWAY.connections)
    const rows = [{ ...gemini!, gptCode: 'K7P2QX4', isDefault: true }, { ...openai!, gptCode: 'M3Z8RT1', isDefault: false }]
    const ledger = renderToStaticMarkup(<GptModelsLedger onEdit={() => undefined} onRowSelect={() => undefined} rows={rows} selectedRowId={null} />)
    expect(ledger.match(/data-kr-element="gpt-models-ledger-default"/g)).toHaveLength(1)
    expect(ledger).toContain('title="Firm default model"')
    const props: GptEditorProps = {
      model: rows[1]!, settings: defaultSettings(rows[1]!), credential: { keyName: 'api-key', key: '', config1: '', config2: 'krhomebase', config3: '' }, credentialStatus: null, readiness: null, readinessStatus: '', busy: null, settingsSaved: false, hasUnsavedWork: true,
      updateSetting: () => undefined, updateModel: () => undefined, updateCredential: () => undefined, checkReadiness: () => undefined, saveCredential: () => undefined, saveSettings: () => undefined, loadUsageReport: () => undefined, copyReadiness: () => undefined, onDelete: () => undefined,
      discardChanges: () => undefined, isDefault: true, updateDefault: () => undefined,
    }
    const editor = renderToStaticMarkup(<GptConnectionEditorV2 {...props} providerKind="openai" />)
    expect(editor).toContain('data-kr-element="gpt-set-default"')
    expect(editor).toMatch(/data-kr-element="gpt-set-default"[^>]*><input[^>]*checked=""/)
    expect(editor).toContain('M3Z8RT1')
    // The Enabled box comes first, then Set as default.
    expect(editor.indexOf('Enabled for application modules')).toBeLessThan(editor.indexOf('Set as default'))
    const gem = renderToStaticMarkup(<GptGeminiEditorV2 {...props} isDefault={false} model={rows[0]!} />)
    expect(gem).toContain('Set as default')
    expect(gem).toContain('· firm default')
  })

  it('counts "Set as default" as part of the form (web patch 607)', () => {
    const [gemini] = modelRows(GATEWAY.connections)
    const credential = { keyName: 'api-key', key: '', config1: '', config2: 'krhomebase', config3: '' }
    expect(formChanged(formSnapshot(gemini!.model, defaultSettings(gemini!), credential, true), formSnapshot(gemini!.model, defaultSettings(gemini!), credential, false))).toBe(true)
  })

  it('draws Close at the top of both editors and the new Edit tip in the ledger (web patch 608)', () => {
    const [gemini, openai] = modelRows(GATEWAY.connections)
    const props: GptEditorProps = {
      model: openai!, settings: defaultSettings(openai!), credential: { keyName: 'api-key', key: '', config1: '', config2: 'krhomebase', config3: '' }, credentialStatus: null, readiness: null, readinessStatus: '', busy: null, settingsSaved: true,
      updateSetting: () => undefined, updateModel: () => undefined, updateCredential: () => undefined, checkReadiness: () => undefined, saveCredential: () => undefined, saveSettings: () => undefined, loadUsageReport: () => undefined, copyReadiness: () => undefined, onDelete: () => undefined,
      onClose: () => undefined,
    }
    const editor = renderToStaticMarkup(<GptConnectionEditorV2 {...props} providerKind="openai" />)
    expect(editor).toContain('data-kr-action="gpt-editor-close"')
    expect(editor.indexOf('gpt-editor-close')).toBeLessThan(editor.indexOf('Enabled for application modules'))
    expect(renderToStaticMarkup(<GptGeminiEditorV2 {...props} model={gemini!} />)).toContain('data-kr-action="gpt-editor-close"')
    const ledger = renderToStaticMarkup(<GptModelsLedger onEdit={() => undefined} onRowSelect={() => undefined} rows={[gemini!]} selectedRowId={null} />)
    expect(ledger).toContain('title="Edit Model Connection (changing the connection type deletes the old connection data)"')
  })

  it('names a model changed with the pencil by its own provider (web patch 604)', () => {
    expect(renamedModelDisplayName({ displayName: 'Cloudflare AI Gateway · gpt-6.2-sol', provider: 'cloudflare-ai-gateway' }, 'openai/gpt-6.2-sol')).toBe('Cloudflare AI Gateway · openai/gpt-6.2-sol')
    expect(renamedModelDisplayName({ displayName: 'Gemini 3.7 Flash', provider: 'gemini' }, 'gemini-3.8-pro')).toBe('Gemini · gemini-3.8-pro')
    expect(renamedModelDisplayName({ displayName: 'Gemini · gemini-3.8-pro', provider: 'gemini' }, 'gemini-3.7-flash')).toBe('Gemini 3.7 Flash')
  })
})
