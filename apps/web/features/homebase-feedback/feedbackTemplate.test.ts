// file: apps/web/features/homebase-feedback/feedbackTemplate.test.ts
// The New request starts: the text template (FB-0006) and the default title from the area and its tabs.
import { describe, expect, it } from 'vitest'
import { feedbackDefaultTitle, feedbackInsertPoint, feedbackReady, feedbackTemplate, hasOwnText, hasOwnTitle } from './feedbackTemplate'
import { markerInserted } from './markerInsert'

describe('feedbackDefaultTitle', () => {
  it('writes the area and the open tab, "&" as a hyphen', () => {
    expect(feedbackDefaultTitle({ area: 'Clients & Contacts', tabs: ['WorkStream'] })).toBe('Clients-Contacts>WorkStream: ')
    expect(feedbackDefaultTitle({ area: 'Settings', tabs: ['Firm Settings', 'Users'] })).toBe('Settings>Firm Settings>Users: ')
    expect(feedbackDefaultTitle({ area: 'Dashboard', tabs: [] })).toBe('Dashboard: ')
    expect(feedbackDefaultTitle({ area: '', tabs: [] })).toBe('')
  })

  it('counts only words of the person own as a title', () => {
    expect(hasOwnTitle('Clients-Contacts>WorkStream: ', 'Clients-Contacts>WorkStream: ')).toBe(false)
    expect(hasOwnTitle('Clients-Contacts>WorkStream: rows overlap', 'Clients-Contacts>WorkStream: ')).toBe(true)
    expect(hasOwnTitle('  ', '')).toBe(false)
  })
})

describe('feedbackReady', () => {
  it('sends with the suggested title or a changed one, but not without a title or with the template alone', () => {
    const template = feedbackTemplate('Pat Sample')
    const body = `${template}It fails.`
    expect(feedbackReady('Attendance: ', body, template)).toBe(true)
    expect(feedbackReady('Attendance: printing', body, template)).toBe(true)
    expect(feedbackReady('  ', body, template)).toBe(false)
    expect(feedbackReady('Attendance: ', template, template)).toBe(false)
  })
})

describe('feedbackInsertPoint', () => {
  it('is the line just below Problem Statement, or the end without that heading', () => {
    const template = feedbackTemplate('Pat Sample')
    const at = feedbackInsertPoint(template)
    expect(template.slice(0, at)).toBe('Submitter: Pat Sample\nProblem Statement: \n')
    expect(template.slice(at)).toBe('\nRecommended Solution Details: \n')
    expect(markerInserted(template, at, 'data-kr-id="X"')).toContain('Problem Statement: \ndata-kr-id="X"\nRecommended')
    expect(feedbackInsertPoint('Just words')).toBe(10)
  })
})

describe('feedbackTemplate', () => {
  it('names the sender and is not sendable unchanged', () => {
    const template = feedbackTemplate('Pat Sample')
    expect(template.startsWith('Submitter: Pat Sample\nProblem Statement:')).toBe(true)
    expect(hasOwnText(template, template)).toBe(false)
    expect(hasOwnText(`${template}It fails.`, template)).toBe(true)
  })
})
