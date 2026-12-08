'use client'
// file: apps/web/features/note-cleanup/components/NoteCleanupCard.client.tsx
/**
 * Firm Settings → Billing Rates → Tidy with AI (web patch 685; voice notes stage V3, `docs/20_Voice_Notes_Plan.md`), under
 * Read with AI: On and the hourly limit per person (lookup row `lk_kr_note_cleanup`). Everyone may read them; a super admin
 * changes them. Save Changes follows the Unsaved Changes Standard. Made from Read with AI's card without its Test (a Test
 * for Tidy is a later step, V3c).
 *
 * @returns The card (`data-kr-id="note-cleanup-KRModuleCard"`).
 */

import { useEffect, useState } from 'react'
import { DEFAULT_NOTE_CLEANUP_SETTINGS, type NoteCleanupSettings, type NoteCleanupSettingsData } from '@krhomebase/contracts'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { L } from '@/lib/KRUtilities'
import { fetchNoteCleanupSettings, saveNoteCleanupSettings } from '../api.client'

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  label: 'text-[12px] font-semibold text-(color:--kr-theme-text)',
  number: 'h-[24px] w-[64px] px-[4px] rounded-[2px] border border-(--kr-theme-line) bg-(--kr-theme-card-surface) text-right text-[12.5px] tabular-nums text-(color:--kr-theme-text) read-only:border-transparent read-only:bg-transparent',
  error: 'm-0 text-[12px] font-semibold text-(color:--kr-theme-danger)',
  saved: 'm-0 text-[12px] font-semibold text-(color:--kr-theme-success)',
  ghostButton:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-line) bg-transparent px-[8px] py-[2px] text-[12px] font-extrabold text-(color:--kr-theme-text) disabled:cursor-not-allowed disabled:opacity-[0.56] hover:enabled:border-(--kr-theme-brand-primary)',
  // Unsaved Changes Standard: Signal Orange with white text, the brightest button on the card.
  saveChanges:
    'inline-flex min-h-[24px] cursor-pointer items-center rounded-[2px] border border-(--kr-theme-orange) bg-(--kr-theme-orange) px-[8px] py-[2px] text-[12px] font-extrabold text-white disabled:cursor-not-allowed disabled:opacity-[0.56]',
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
  body: 'gap-[6px] grid',
  row: 'gap-x-[8px] gap-y-[3px] flex flex-wrap items-center',
  field: 'gap-x-[3px] inline-flex items-center',
  actions: 'gap-[6px] flex flex-wrap items-center justify-end',
} as const

/** The Tidy with AI card. */
export default function NoteCleanupCard() {
  const [data, setData] = useState<NoteCleanupSettingsData | null>(null)
  const [draft, setDraft] = useState<NoteCleanupSettings>(DEFAULT_NOTE_CLEANUP_SETTINGS)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null)

  // Read once.
  useEffect(() => {
    let cancelled = false
    fetchNoteCleanupSettings()
      .then((found) => {
        if (cancelled) return
        setData(found)
        setDraft(found.settings)
      })
      .catch((caught: unknown) => {
        L('[NOTE_CLEANUP_CARD:70] settings not read')
        if (!cancelled) setLoadError(caught instanceof Error ? caught.message : 'The settings could not be read.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const canEdit = data?.canEdit === true
  const dirty = !!data && (draft.enabled !== data.settings.enabled || draft.hourlyLimit !== data.settings.hourlyLimit)
  useReportUnsavedChanges('note-cleanup', dirty)

  async function save(): Promise<void> {
    setBusy(true)
    setStatus(null)
    try {
      const saved = await saveNoteCleanupSettings(draft)
      setData(saved)
      setDraft(saved.settings)
      setStatus({ kind: 'saved', text: 'Settings saved.' })
    } catch (caught) {
      setStatus({ kind: 'error', text: caught instanceof Error ? caught.message : 'The settings were not saved.' })
    } finally {
      setBusy(false)
    }
  }

  const actions = canEdit ? (
    <div className={LAYOUT_STYLES.actions}>
      {dirty ? (
        <button className={STYLES.ghostButton} disabled={busy} onClick={() => data && setDraft(data.settings)} type="button">
          Undo changes
        </button>
      ) : null}
      {/* The place is kept; the button shows only while the settings differ from what is saved. */}
      <button aria-hidden={!dirty} className={`${STYLES.saveChanges}${dirty ? '' : ' invisible'}`} data-kr-element="save-note-cleanup" disabled={!dirty || busy} onClick={() => void save()} type="button">
        {busy ? 'Saving...' : 'Save Changes'}
      </button>
    </div>
  ) : null

  return (
    <KRModuleCard
      actions={actions}
      component="NoteCleanupCard"
      krId="note-cleanup"
      note={canEdit ? 'The wand in every note editor: the AI model tidies a note, tags and links kept; the person sees it before it changes.' : 'Only Super Admin can change Tidy with AI.'}
      title="Tidy with AI"
    >
      <div className={LAYOUT_STYLES.body} data-kr-element="note-cleanup-card">
        {!data ? loadError ? <p className={STYLES.error} role="alert">{loadError}</p> : <RainbowBusySpinner busy hideWhenIdle={false} label="Loading Tidy with AI..." size={16} /> : null}
        {data ? (
          <>
            {/* Settings: on, hourly limit */}
            <div className={LAYOUT_STYLES.row} data-kr-element="note-cleanup-settings-row">
              <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`}>
                <input checked={draft.enabled} disabled={!canEdit || busy} onChange={(event) => setDraft((current) => ({ ...current, enabled: event.target.checked }))} type="checkbox" />
                On
              </label>
              <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`} title="Most notes one person may have tidied in an hour">
                Limit an hour
                <input className={STYLES.number} disabled={busy} max={300} min={1} onChange={(event) => setDraft((current) => ({ ...current, hourlyLimit: Math.min(300, Math.max(1, Math.round(Number(event.target.value) || 0))) }))} readOnly={!canEdit} type="number" value={draft.hourlyLimit} />
              </label>
            </div>
            {status ? <p className={status.kind === 'saved' ? STYLES.saved : STYLES.error} role={status.kind === 'error' ? 'alert' : 'status'}>{status.text}</p> : null}
          </>
        ) : null}
      </div>
    </KRModuleCard>
  )
}
