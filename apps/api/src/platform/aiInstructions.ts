// file: apps/api/src/platform/aiInstructions.ts
/**
 * The firm's GPT instruction files (the AI billing note, API patch 72; the requester, Nov 30 and Dec 1, 2026): Markdown
 * a super admin uploads, kept in R2 and sent to the AI model with each request of its kind. The only code that reads or
 * writes them.
 *
 * Storage: the R2 bucket `krhomebase-media-dev`, binding `DOCUMENTS` (the firm's documents bucket, `"remote": true`, so
 * `pnpm dev` reads and writes the real files). Keys, fixed by name (never built from request text):
 *   firm-settings/ai-instructions/<name>.md                          the file in use
 *   firm-settings/ai-instructions/history/<name>/<time>-<id>.md       each earlier copy, kept when a new one is uploaded
 * Who uploaded it and when are the object's own custom metadata (`updatedAt`, `updatedByName`, `updatedByUserId`).
 *
 * The names are listed in `AI_INSTRUCTION_NAMES`: `billing-note`, and `workstream-note` (Tidy with AI's part 2, API patch
 * 123). A file holds firm instructions only,
 * never client text, so it may be shown to every staff member.
 */

/** The instruction files there may be (one per kind of request). */
export const AI_INSTRUCTION_NAMES = ['billing-note', 'workstream-note'] as const
export type AiInstructionName = (typeof AI_INSTRUCTION_NAMES)[number]

const FOLDER = 'firm-settings/ai-instructions'

/** The key of the file in use. */
export const aiInstructionKey = (name: AiInstructionName) => `${FOLDER}/${name}.md`

/** One instruction file as stored. */
export interface AiInstructionFile {
  markdown: string
  updatedAt: string | null
  updatedByName: string | null
}

/** An R2 call failed. */
export class AiInstructionStorageError extends Error {
  constructor(operation: string, cause: unknown) {
    super(`AI_INSTRUCTIONS_${operation}_FAILED: ${cause instanceof Error ? cause.message : String(cause)}`)
    this.name = 'AiInstructionStorageError'
  }
}

export interface AiInstructionStorage {
  /** The file, or null when none was uploaded yet. */
  read(name: AiInstructionName): Promise<AiInstructionFile | null>
  /** Stores a new file; the earlier one (if any) is copied to the history folder first. Returns the history key. */
  write(name: AiInstructionName, markdown: string, by: { userId: string; name: string }, now: string): Promise<{ historyKey: string | null }>
}

/** The bucket methods used (a subset of `R2Bucket`, so a test can pass a stand-in). */
export type AiInstructionBucket = Pick<R2Bucket, 'put' | 'get'>

export function aiInstructionStorage(bucket: AiInstructionBucket): AiInstructionStorage {
  return {
    async read(name) {
      try {
        const object = await bucket.get(aiInstructionKey(name))
        if (!object) return null
        const meta = object.customMetadata ?? {}
        return { markdown: await object.text(), updatedAt: meta.updatedAt || object.uploaded?.toISOString?.() || null, updatedByName: meta.updatedByName || null }
      } catch (error) {
        throw new AiInstructionStorageError('GET', error)
      }
    },
    async write(name, markdown, by, now) {
      let historyKey: string | null = null
      try {
        const earlier = await bucket.get(aiInstructionKey(name))
        if (earlier) {
          historyKey = `${FOLDER}/history/${name}/${now.replace(/[:.]/g, '')}-${crypto.randomUUID().slice(0, 8)}.md`
          await bucket.put(historyKey, await earlier.text(), { httpMetadata: { contentType: 'text/markdown; charset=utf-8' }, customMetadata: earlier.customMetadata ?? {} })
        }
        await bucket.put(aiInstructionKey(name), markdown, {
          httpMetadata: { contentType: 'text/markdown; charset=utf-8' },
          customMetadata: { updatedAt: now, updatedByName: by.name.slice(0, 200), updatedByUserId: by.userId.slice(0, 120) },
        })
      } catch (error) {
        throw new AiInstructionStorageError('PUT', error)
      }
      return { historyKey }
    },
  }
}

/** The storage for this request, or null when the `DOCUMENTS` binding is missing. */
export function aiInstructionStorageFor(env: { DOCUMENTS?: AiInstructionBucket } | undefined): AiInstructionStorage | null {
  return env?.DOCUMENTS ? aiInstructionStorage(env.DOCUMENTS) : null
}
