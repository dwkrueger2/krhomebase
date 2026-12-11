'use client'
// file: apps/web/features/contact-reading/components/ContactReadingCard.client.tsx
/**
 * Firm Settings → Billing Rates → Read with AI (web patch 636; the requester, Dec 2, 2026), under AI billing note: On and the
 * hourly limit per person (lookup row `lk_kr_contact_reading`). Everyone may read them; a super admin changes them and may
 * open **Test** (`ContactReadingTestDialog`). Save Changes follows the Unsaved Changes Standard.
 *
 * @returns The card (`data-kr-id="contact-reading-KRModuleCard"`).
 */

import { useEffect, useState } from 'react'
import { DEFAULT_CONTACT_READING_SETTINGS, type ContactReadingSettings, type ContactReadingSettingsData } from '@krhomebase/contracts'
import { KRModuleCard } from '@/components/ui/KRModuleCard.client'
import RainbowBusySpinner from '@/components/ui/RainbowBusySpinner.client'
import { useReportUnsavedChanges } from '@/components/ui/unsavedChanges.client'
import { L } from '@/lib/KRUtilities'
import { fetchContactReadingSettings, saveContactReadingSettings } from '../api.client'
import ContactReadingTestDialog from './ContactReadingTestDialog.client'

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

/** The Read with AI card. */
export default function ContactReadingCard() {
  const [data, setData] = useState<ContactReadingSettingsData | null>(null)
  const [draft, setDraft] = useState<ContactReadingSettings>(DEFAULT_CONTACT_READING_SETTINGS)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ kind: 'saved' | 'error'; text: string } | null>(null)
  const [testOpen, setTestOpen] = useState(false)

  // Read once.
  useEffect(() => {
    let cancelled = false
    fetchContactReadingSettings()
      .then((found) => {
        if (cancelled) return
        setData(found)
        setDraft(found.settings)
      })
      .catch((caught: unknown) => {
        L('[CONTACT_READING_CARD:73] settings not read')
        if (!cancelled) setLoadError(caught instanceof Error ? caught.message : 'The settings could not be read.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const canEdit = data?.canEdit === true
  const dirty = !!data && (draft.enabled !== data.settings.enabled || draft.hourlyLimit !== data.settings.hourlyLimit)
  useReportUnsavedChanges('contact-reading', dirty)

  async function save(): Promise<void> {
    setBusy(true)
    setStatus(null)
    try {
      const saved = await saveContactReadingSettings(draft)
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
      <button aria-hidden={!dirty} className={`${STYLES.saveChanges}${dirty ? '' : ' invisible'}`} data-kr-element="save-contact-reading" disabled={!dirty || busy} onClick={() => void save()} type="button">
        {busy ? 'Saving...' : 'Save Changes'}
      </button>
    </div>
  ) : null

  return (
    <KRModuleCard
      actions={actions}
      component="ContactReadingCard"
      krId="contact-reading"
      note={canEdit ? 'In a WorkStream note, ++ and New contact: the AI model reads pasted text into the fields.' : 'Only Super Admin can change Read with AI.'}
      title="Read with AI"
    >
      <div className={LAYOUT_STYLES.body} data-kr-element="contact-reading-card">
        {!data ? loadError ? <p className={STYLES.error} role="alert">{loadError}</p> : <RainbowBusySpinner busy hideWhenIdle={false} label="Loading Read with AI..." size={16} /> : null}
        {data ? (
          <>
            {/* Settings: on, hourly limit, Test */}
            <div className={LAYOUT_STYLES.row} data-kr-element="contact-reading-settings-row">
              <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`}>
                <input checked={draft.enabled} disabled={!canEdit || busy} onChange={(event) => setDraft((current) => ({ ...current, enabled: event.target.checked }))} type="checkbox" />
                On
              </label>
              <label className={`${LAYOUT_STYLES.field} ${STYLES.label}`} title="Most texts one person may have read in an hour">
                Limit an hour
                <input className={STYLES.number} disabled={busy} max={1000} min={1} onChange={(event) => setDraft((current) => ({ ...current, hourlyLimit: Math.min(1000, Math.max(1, Math.round(Number(event.target.value) || 0))) }))} readOnly={!canEdit} type="number" value={draft.hourlyLimit} />
              </label>
              {canEdit ? (
                <button className={STYLES.ghostButton} data-kr-element="contact-reading-test" disabled={busy} onClick={() => setTestOpen(true)} title="Send a made-up sample to a model of your choice and see its answer" type="button">
                  Test
                </button>
              ) : null}
            </div>
            {status ? <p className={status.kind === 'saved' ? STYLES.saved : STYLES.error} role={status.kind === 'error' ? 'alert' : 'status'}>{status.text}</p> : null}
          </>
        ) : null}
      </div>
      {canEdit ? <ContactReadingTestDialog onClose={() => setTestOpen(false)} open={testOpen} /> : null}
    </KRModuleCard>
  )
}
