// file: packages/contracts/src/website.ts
/**
 * A contact's website (API patch 86; the requester, Dec 2, 2026). One rule for the browser and the API, so a saved
 * website is always a plain web address that is safe to open as a link.
 */

/** A host with at least one dot and an ending of letters ("kneeselectric.com"). */
const HOST = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/

/**
 * The website as saved: `https://` is added when it was left out, and a lone closing slash is dropped.
 *
 * @param value - What was typed or read from pasted text.
 * @returns The address; empty text when nothing was given; null when it is not a web address (another scheme, a
 *   sign-in name inside it, no real host, or more than 200 characters).
 */
export function websiteAddress(value: string | null | undefined): string | null {
  const typed = (value ?? '').trim()
  if (!typed) return ''
  if (typed.length > 200 || /[\s\\]/.test(typed)) return null
  const match = /^(?:(https?):\/\/)?([^/?#]+)([/?#].*)?$/i.exec(typed)
  if (!match) return null
  const host = match[2]!.toLowerCase()
  if (!HOST.test(host)) return null
  const rest = match[3] === '/' ? '' : (match[3] ?? '')
  const address = `${(match[1] ?? 'https').toLowerCase()}://${host}${rest}`
  return address.length > 200 ? null : address
}

/** The website as shown: without `https://` and `www.`. */
export function websiteLabel(address: string): string {
  return address.replace(/^https?:\/\//i, '').replace(/^www\./i, '')
}
