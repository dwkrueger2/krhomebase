'use client'
// file: apps/web/components/ui/photoThumbs.client.ts
/**
 * Small pictures of people, made once and kept (web patch 631, the requester, Dec 2, 2026: "this type of image is something
 * that should be cached").
 *
 * The stored photo is up to 1200 pixels. The first time a person's small picture is wanted, the photo is read once, its
 * circle is cut to 144 pixels (a few kilobytes), and that is kept: in memory for this page, and in the browser's own cache
 * (Cache Storage) for the next ones. After that nothing is asked of the server. A new photo or a moved circle has another
 * key, so it is made again and the person's old one is dropped. Everything fails quietly: no small picture means initials.
 */

import { useEffect, useState } from 'react'
import { L } from '@/lib/KRUtilities'
import { photoPlacement, type KRPhotoCrop } from './KRPhotoCircle.client'

/** A photo and its circle. */
export interface ThumbSource {
  /** The photo's address; it changes with every new photo. */
  src: string
  crop: KRPhotoCrop
}

/** Enough for the 72 pixel picture of the hover card on a sharp screen. */
const THUMB_PIXELS = 144
const CACHE_NAME = 'kr-user-thumbs-2'

const made = new Map<string, Promise<string | null>>()
const ready = new Map<string, string>()

/** The key of one small picture: the person's photo address and its circle. */
export function thumbKey({ crop, src }: ThumbSource): string {
  return `${src}?thumb=${[crop.cropX, crop.cropY, crop.cropSize].map((part) => part.toFixed(4)).join('_')}`
}

/** Everything before the photo's own id: the person. */
function personPart(address: string): string {
  return address.split('?')[0]!.split('/').slice(0, -1).join('/')
}

async function draw({ crop, src }: ThumbSource): Promise<Blob | null> {
  const reply = await fetch(src, { credentials: 'same-origin' })
  if (!reply.ok) return null
  const image = await createImageBitmap(await reply.blob())
  const canvas = document.createElement('canvas')
  canvas.width = THUMB_PIXELS
  canvas.height = THUMB_PIXELS
  const pen = canvas.getContext('2d')
  if (!pen) return null
  const at = photoPlacement(crop, THUMB_PIXELS)
  pen.drawImage(image, at.left, at.top, at.width, at.height)
  image.close()
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85))
}

async function make(source: ThumbSource, key: string): Promise<string | null> {
  try {
    const store = 'caches' in globalThis ? await caches.open(CACHE_NAME).catch(() => null) : null
    const kept = await store?.match(key)
    let blob = kept ? await kept.blob() : null
    if (!blob) {
      blob = await draw(source)
      if (!blob) return null
      if (store) {
        // The person's older pictures go.
        const person = personPart(new URL(key, location.origin).pathname)
        for (const old of await store.keys()) if (personPart(new URL(old.url).pathname) === person) await store.delete(old)
        await store.put(key, new Response(blob, { headers: { 'content-type': blob.type } }))
      }
    }
    const url = URL.createObjectURL(blob)
    ready.set(key, url)
    return url
  } catch (error) {
    L(`[PHOTO_THUMBS:78] not made error=${error instanceof Error ? error.message.slice(0, 80) : 'unknown'}`)
    return null
  }
}

/** The person's small picture, or null while it is made (and when there is none). */
export function useThumb(source: ThumbSource | null): string | null {
  const key = source ? thumbKey(source) : null
  const [url, setUrl] = useState<string | null>(() => (key ? (ready.get(key) ?? null) : null))
  useEffect(() => {
    if (!source || !key) {
      setUrl(null)
      return undefined
    }
    const known = ready.get(key)
    if (known) {
      setUrl(known)
      return undefined
    }
    let cancelled = false
    const going = made.get(key) ?? make(source, key)
    made.set(key, going)
    void going.then((result) => {
      // A failure is tried again the next time the page is opened, not for every row.
      if (!cancelled) setUrl(result)
    })
    return () => {
      cancelled = true
    }
    // The key names the source.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return url
}
