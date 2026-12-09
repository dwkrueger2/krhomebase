// file: apps/web/features/communications/workstreamTagAhead.test.ts
/**
 * Tests for the tag rematch (web patch 687; voice notes stage V3b, `docs/20_Voice_Notes_Plan.md`; the requester, Dec 8,
 * 2026: "add a marker (@@) before a word and that should attempt a rematch with the next two words. Make sure you edge
 * case test this because this could be buggy real fast."). Each note is written with `|` for the caret; the text before
 * it goes to `findWorkstreamTagTrigger`, the text after it to `workstreamTagAhead`, as the editor does with the caret's
 * text node. A chip or a link is a node of its own, so the caret's text ends where one starts.
 *
 * The editor's half (the pick taking the words, Escape, Undo, the caret moving away) is checked in the browser; these
 * tests hold the rules it relies on.
 */

import { DEFAULT_WORKSTREAM_TAGS, type WorkstreamTags } from '@krhomebase/contracts'
import { describe, expect, it } from 'vitest'
import { findWorkstreamTagTrigger, newContactShortcut, scoreTagMatch, workstreamTagAhead } from './workstreamTags'

/** Every tag on, with the defaults (`@@` client, `##` matter, `!!` lead, `$$` business, `++` any contact, `+++` new contact). */
const prefixes: WorkstreamTags = { ...DEFAULT_WORKSTREAM_TAGS, contact: '++', newContact: '+++' }

/** The readings for a note with `|` at the caret. */
function readings(note: string, tags: WorkstreamTags = prefixes) {
  const at = note.indexOf('|')
  const before = note.slice(0, at)
  const after = note.slice(at + 1)
  const trigger = findWorkstreamTagTrigger(before, tags)
  return { trigger, ahead: workstreamTagAhead(trigger, after) }
}

/** The queries tried, longest first. */
const queries = (note: string, tags?: WorkstreamTags) => readings(note, tags).ahead.map((reading) => reading.query)

describe('the tag rematch: where the prefix is', () => {
  it('at the start of the note', () => {
    expect(queries('@@|Bob Smith called')).toEqual(['Bob Smith', 'Bob'])
  })

  it('in the middle of a line', () => {
    expect(queries('Today @@|Bob Smith called about funding')).toEqual(['Bob Smith', 'Bob'])
    expect(readings('Today @@|Bob Smith called').ahead[0]).toEqual({ query: 'Bob Smith', length: 9 })
  })

  it('at the end of the note: no words after it, the usual list', () => {
    expect(queries('Called @@|')).toEqual([])
    expect(readings('Called @@|').trigger?.query).toBe('')
  })

  it('not at the start of a word: no tag at all', () => {
    expect(readings('mail@@|Bob').trigger).toBeNull()
    expect(queries('mail@@|Bob')).toEqual([])
  })
})

describe('the tag rematch: the words it takes', () => {
  it('one word after the prefix', () => {
    expect(readings('@@|Bob').ahead).toEqual([{ query: 'Bob', length: 3 }])
  })

  it('three words: two are taken, then one', () => {
    expect(readings('@@|Bob Smith Jones').ahead).toEqual([{ query: 'Bob Smith', length: 9 }, { query: 'Bob', length: 3 }])
  })

  it('punctuation straight after a word ends it', () => {
    expect(readings('@@|Bob, then Ann').ahead).toEqual([{ query: 'Bob', length: 3 }])
    expect(readings('@@|Bob Smith. Then').ahead).toEqual([{ query: 'Bob Smith', length: 9 }, { query: 'Bob', length: 3 }])
    expect(readings('@@|Bob; Smith').ahead).toEqual([{ query: 'Bob', length: 3 }])
  })

  it("an apostrophe or hyphen inside a name stays in the word", () => {
    expect(queries("@@|O'Brien called")).toEqual(["O'Brien called", "O'Brien"])
    expect(queries('@@|Mary-Jane Fox')).toEqual(['Mary-Jane Fox', 'Mary-Jane'])
    expect(queries("@@|Bob's file")).toEqual(["Bob's file", "Bob's"])
  })

  it('a line break after the first word: one word', () => {
    expect(readings('@@|Bob\nSmith').ahead).toEqual([{ query: 'Bob', length: 3 }])
    expect(readings('@@|Bob\r\nSmith').ahead).toEqual([{ query: 'Bob', length: 3 }])
  })

  it('a no-break space between the words counts as a space, and the query has a plain one', () => {
    expect(readings('@@|Bob\xa0Smith').ahead).toEqual([{ query: 'Bob Smith', length: 9 }, { query: 'Bob', length: 3 }])
    expect(readings('@@|Bob  Smith').ahead[0]).toEqual({ query: 'Bob Smith', length: 10 })
  })

  it('a space straight after the prefix: no rematch (ordinary text, as before)', () => {
    expect(readings('@@| Bob').ahead).toEqual([])
  })

  it('punctuation straight after the prefix: no rematch', () => {
    expect(queries('@@|(Bob)')).toEqual([])
    expect(queries('@@|"Bob"')).toEqual([])
  })

  it('a chip or a link after the prefix: the caret text ends there, so nothing is taken', () => {
    // The chip is its own node; the caret's text node ends at the prefix.
    expect(queries('Called @@|')).toEqual([])
  })

  it('a second word too long for a query: only the first', () => {
    const long = 'A'.repeat(39)
    expect(queries(`@@|Bob ${long}`)).toEqual(['Bob'])
    expect(queries(`@@|${'B'.repeat(41)}`)).toEqual([])
  })

  it('names in other alphabets and with digits', () => {
    expect(queries('@@|José Núñez')).toEqual(['José Núñez', 'José'])
    expect(queries('$$|3M Company')).toEqual(['3M Company', '3M'])
  })
})

describe('the tag rematch: once something is typed after the prefix', () => {
  it('uses what is typed, as before', () => {
    expect(readings('@@bo|b Smith').trigger?.query).toBe('bo')
    expect(queries('@@bo|b Smith')).toEqual([])
  })

  it('two prefixes in a row: the tag reads the second as typed, so no rematch', () => {
    expect(readings('@@@@|Bob').trigger?.query).toBe('@@')
    expect(queries('@@@@|Bob')).toEqual([])
  })

  it('a half-typed prefix is not a tag', () => {
    expect(readings('@|Bob').trigger).toBeNull()
  })

  it('Backspace over the prefix leaves no tag, so the list closes', () => {
    expect(readings('Called @|Bob').trigger).toBeNull()
    expect(readings('Called |Bob').trigger).toBeNull()
  })
})

describe('the tag rematch: each tag', () => {
  it('client, lead and business take the next words', () => {
    expect(readings('@@|Ann Lee').trigger?.kind).toBe('client')
    expect(queries('!!|Dee Lane')).toEqual(['Dee Lane', 'Dee'])
    expect(readings('!!|Dee Lane').trigger?.kind).toBe('person')
    expect(queries('$$|Acme Trust LLC')).toEqual(['Acme Trust', 'Acme'])
    expect(readings('$$|Acme').trigger?.kind).toBe('entity')
  })

  it('any contact (`++`) takes the next words', () => {
    expect(readings('++|Ann Example').trigger?.kind).toBe('contact')
    expect(queries('++|Ann Example')).toEqual(['Ann Example', 'Ann'])
  })

  it('the matter tag takes one number only', () => {
    expect(readings('##|077.1 deed').ahead).toEqual([{ query: '077.1', length: 5 }])
    expect(readings('##|077.1. Then').ahead).toEqual([{ query: '077.1', length: 5 }])
    expect(readings('##|307 and 308').ahead).toEqual([{ query: '307', length: 3 }])
  })

  it('the matter tag takes no word, and no number that runs into letters', () => {
    expect(queries('##|deed for 077')).toEqual([])
    expect(queries('##|3pm call')).toEqual([])
    expect(queries('##|2nd')).toEqual([])
  })

  it('New contact (`+++`) has no list: no rematch, and its shortcut is unchanged', () => {
    const { trigger, ahead } = readings('+++|Ann Example')
    expect(trigger?.kind).toBe('newContact')
    expect(ahead).toEqual([])
    expect(newContactShortcut(trigger, prefixes)).toEqual({ name: '', extra: 0 })
  })

  it("`++` before words is not New contact's shortcut", () => {
    const { trigger } = readings('++|Ann Example')
    expect(newContactShortcut(trigger, prefixes)).toBeNull()
  })

  it('a tag the person switched off (empty) is not found', () => {
    expect(readings('++|Ann', { ...prefixes, contact: '' }).trigger).toBeNull()
  })

  it("the person's own prefixes", () => {
    const own = { ...prefixes, client: '@', matter: '#', person: '!', entity: '$' }
    expect(queries('Call @|Bob Smith', own)).toEqual(['Bob Smith', 'Bob'])
    expect(queries('#|12.3 x', own)).toEqual(['12.3'])
  })
})

describe('the tag rematch: lengths match the note', () => {
  it('each reading covers exactly its words in the text after the caret', () => {
    for (const note of ['@@|Bob Smith called', '@@|Bob\xa0\xa0Smith.', '++|Ann Example, Jr', '##|077.1 deed']) {
      const after = note.slice(note.indexOf('|') + 1)
      for (const reading of readings(note).ahead) {
        expect(after.slice(0, reading.length).replace(/\s+/g, ' ')).toBe(reading.query)
      }
    }
  })
})

describe('the tag rematch: two words find a name in any order', () => {
  it('finds a name whose words each start with one of the two, in either order', () => {
    expect(scoreTagMatch('goldie yates', 'Yates, Goldie', '098', 'yates, goldie')).toBeGreaterThan(0)
    expect(scoreTagMatch('goldie yates', 'Estate of Goldie Fay Yates, Deceased', '091', 'estate of goldie fay yates, deceased')).toBeGreaterThan(0)
  })

  it('ranks the words together above the words apart', () => {
    const together = scoreTagMatch('goldie yates', 'Goldie Yates Trust', null, 'goldie yates trust')
    const apart = scoreTagMatch('goldie yates', 'Yates, Goldie', null, 'yates, goldie')
    expect(together).toBeGreaterThan(apart)
  })

  it('finds nothing when one word is in no name', () => {
    expect(scoreTagMatch('goldie smith', 'Yates, Goldie', '098', 'yates, goldie')).toBe(0)
  })

  it('leaves a one-word search as before', () => {
    expect(scoreTagMatch('oldie', 'Yates, Goldie', null, 'yates, goldie')).toBe(600)
    expect(scoreTagMatch('zed', 'Yates, Goldie', null, 'yates, goldie')).toBe(0)
  })
})
