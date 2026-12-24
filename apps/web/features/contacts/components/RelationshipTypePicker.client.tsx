'use client'
// file: apps/web/features/contacts/components/RelationshipTypePicker.client.tsx
/**
 * The relationship picker (docs/28, section 6.4; web patch 723): what one contact is to another, grouped as the card
 * groups them, then for an advisor the occupation, and for Other a box to name it. Only the types that fit the two
 * kinds of contact are offered. Used by the contact editor and by Sort relationships.
 */

import { ADVISOR_OCCUPATIONS, ADVISOR_OCCUPATION_LABELS, RELATIONSHIP_TYPE_INFO, relationshipTakesOccupation, type AdvisorOccupation, type RelationshipEnds, type RelationshipType } from '@krhomebase/contracts'
import { relationshipChoices } from '../relatedLinks'

/** What the picker holds. */
export interface RelationshipChoice {
  type: RelationshipType
  occupation?: AdvisorOccupation | null
  occupationOther?: string | null
}

export interface RelationshipTypePickerProps {
  /** The other contact's name, for the labels a screen reader says. */
  name: string
  ends: RelationshipEnds
  value: RelationshipChoice
  /** Types the same contact already has on another line. */
  taken?: readonly RelationshipType[]
  disabled?: boolean
  onChange: (value: RelationshipChoice) => void
}

/** Padding, spacing, display, and layout utilities. */
const LAYOUT_STYLES = {
  root: 'gap-[3px] inline-flex min-w-0 flex-wrap items-center',
  select: 'px-[2px] h-[22px] w-[132px]',
  other: 'px-[4px] h-[22px] w-[120px]',
} as const

/** Color, type, border, and general-esthetic utilities. */
const STYLES = {
  field: 'rounded-[2px] border border-[var(--kr-theme-line,#d7dee5)] bg-[var(--kr-theme-card-surface,#fff)] text-[11.5px] text-[var(--kr-theme-text,#243142)] outline-none focus:border-[var(--kr-theme-brand-primary-active,#0a4f9c)] disabled:opacity-60',
} as const

/** Draws the type list, and the occupation for an advisor link. */
export default function RelationshipTypePicker({ disabled = false, ends, name, onChange, taken = [], value }: RelationshipTypePickerProps) {
  const takesOccupation = relationshipTakesOccupation(value.type)
  return (
    <span className={LAYOUT_STYLES.root} data-kr-element="relationship-type-picker">
      <select
        aria-label={`What ${name} is to them`}
        className={`${LAYOUT_STYLES.select} ${STYLES.field}`}
        data-kr-element="relationship-type"
        disabled={disabled}
        value={value.type}
        onChange={(event) => {
          const type = event.target.value as RelationshipType
          onChange(relationshipTakesOccupation(type) ? { type, occupation: value.occupation ?? null, occupationOther: value.occupationOther ?? null } : { type })
        }}
      >
        {relationshipChoices(ends).map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.types.map((type) => <option disabled={taken.includes(type)} key={type} value={type}>{RELATIONSHIP_TYPE_INFO[type].label}</option>)}
          </optgroup>
        ))}
      </select>
      {takesOccupation ? (
        <select aria-label={`Occupation of the advisor (${name})`} className={`${LAYOUT_STYLES.select} ${STYLES.field}`} data-kr-element="relationship-occupation" disabled={disabled} value={value.occupation ?? ''} onChange={(event) => onChange({ type: value.type, occupation: (event.target.value || null) as AdvisorOccupation | null, occupationOther: null })}>
          <option value="">Occupation...</option>
          {ADVISOR_OCCUPATIONS.map((occupation) => <option key={occupation} value={occupation}>{ADVISOR_OCCUPATION_LABELS[occupation]}</option>)}
        </select>
      ) : null}
      {takesOccupation && value.occupation === 'other' ? (
        <input aria-label={`Name the occupation (${name})`} className={`${LAYOUT_STYLES.other} ${STYLES.field}`} data-kr-element="relationship-occupation-other" disabled={disabled} maxLength={80} placeholder="Occupation" value={value.occupationOther ?? ''} onChange={(event) => onChange({ ...value, occupationOther: event.target.value })} />
      ) : null}
    </span>
  )
}
