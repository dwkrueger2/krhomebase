// file: apps/api/test/narrationAudio.test.ts
/**
 * The MP3 joiner of `pnpm narrations:record` (`scripts/narrationAudio.ts`), on made-up frames.
 * Run: `pnpm --dir apps/api exec vitest run test/narrationAudio.test.ts`.
 */

import { describe, expect, it } from 'vitest'
import { joinMp3, mp3Frames, withoutId3 } from '../scripts/narrationAudio.ts'

/** One MPEG-1 Layer III frame at 128 kbps and 44.1 kHz: 417 bytes, 1,152 samples. */
function frame(fill = 0, text = ''): Uint8Array {
  const bytes = new Uint8Array(417).fill(fill)
  bytes.set([0xff, 0xfb, 0x90, 0x00])
  bytes.set(new TextEncoder().encode(text), 36)
  return bytes
}

function file(...pieces: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.length, 0))
  let at = 0
  for (const piece of pieces) {
    out.set(piece, at)
    at += piece.length
  }
  return out
}

/** An ID3v2 tag holding `size` bytes. */
function id3(size: number): Uint8Array {
  return file(new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, (size >> 7) & 0x7f, size & 0x7f]), new Uint8Array(size))
}

describe('the MP3 joiner', () => {
  it('finds the frames after a tag and skips bytes that are not one', () => {
    const bytes = file(id3(20), frame(1), new Uint8Array([7, 7]), frame(2))
    expect(withoutId3(bytes)[0]).toBe(0xff)
    expect(mp3Frames(withoutId3(bytes)).map((found) => found.length)).toEqual([417, 417])
  })

  it('joins parts, drops each Info header and says where each part starts', () => {
    const one = file(id3(5), frame(0, 'Info'), ...Array.from({ length: 50 }, () => frame(1)))
    const two = file(frame(0, 'Xing'), ...Array.from({ length: 25 }, () => frame(2)))
    const joined = joinMp3([one, two])
    expect(mp3Frames(joined.bytes)).toHaveLength(75)
    // 50 frames of 1,152 samples at 44,100 a second.
    expect(joined.starts).toEqual([0, 1.31])
    expect(joined.seconds).toBe(1.96)
  })

  it('refuses a part with no sound', () => {
    expect(() => joinMp3([file(frame(1)), new Uint8Array(100)])).toThrow('Part 2 holds no MP3 sound.')
  })
})
