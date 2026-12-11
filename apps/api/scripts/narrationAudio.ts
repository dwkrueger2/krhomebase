// file: apps/api/scripts/narrationAudio.ts
/**
 * Joins the MP3 of each step of a spoken guide into one file and says the second each step starts at (API patch
 * 136; used by `record-narrations.ts`). Pure: bytes in, bytes out; no file, network or clock.
 *
 * MP3 files can be joined frame by frame: each frame is whole on its own. The joiner
 *   - drops ID3 tags (ID3v2 at the start, ID3v1 "TAG" at the end), which belong to one file only;
 *   - drops a first frame that is a Xing, Info or VBRI header (it holds the length of its own file, and a player
 *     would believe it for the joined file);
 *   - counts each frame's samples, so the length is exact (MPEG-1 Layer III: 1,152 samples a frame; MPEG-2 and 2.5:
 *     576), never guessed from the size.
 * Every part must share one sample rate (OpenAI's speech replies do), else the times would be wrong.
 */

/** One MP3 frame found in a file. */
export interface Mp3Frame {
  offset: number
  length: number
  samples: number
  sampleRate: number
}

const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]
const SAMPLE_RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] }

/** The bytes after an ID3v2 tag at the start and before an ID3v1 tag at the end. */
export function withoutId3(bytes: Uint8Array): Uint8Array {
  let start = 0
  if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    // The size is four 7-bit bytes; a footer (flag 0x10) adds ten more.
    const size = ((bytes[6]! & 0x7f) << 21) | ((bytes[7]! & 0x7f) << 14) | ((bytes[8]! & 0x7f) << 7) | (bytes[9]! & 0x7f)
    start = 10 + size + (bytes[5]! & 0x10 ? 10 : 0)
  }
  let end = bytes.length
  if (end - start >= 128 && bytes[end - 128] === 0x54 && bytes[end - 127] === 0x41 && bytes[end - 126] === 0x47) end -= 128
  return bytes.subarray(start, end)
}

/** The Layer III frame that starts at `offset`, or null when no frame header is there. */
function frameAt(bytes: Uint8Array, offset: number): Mp3Frame | null {
  if (offset + 4 > bytes.length) return null
  const b1 = bytes[offset + 1]!
  const b2 = bytes[offset + 2]!
  if (bytes[offset] !== 0xff || (b1 & 0xe0) !== 0xe0) return null
  const version = (b1 >> 3) & 0x03 // 3 MPEG-1, 2 MPEG-2, 0 MPEG-2.5, 1 reserved
  const layer = (b1 >> 1) & 0x03 // 1 is Layer III
  if (version === 1 || layer !== 1) return null
  const bitrateIndex = b2 >> 4
  const rateIndex = (b2 >> 2) & 0x03
  if (bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return null
  const sampleRate = SAMPLE_RATES[version]![rateIndex]!
  const bitrate = (version === 3 ? BITRATES_V1 : BITRATES_V2)[bitrateIndex]! * 1000
  const padding = (b2 >> 1) & 0x01
  const length = Math.floor(((version === 3 ? 144 : 72) * bitrate) / sampleRate) + padding
  return { offset, length, samples: version === 3 ? 1152 : 576, sampleRate }
}

/** Every frame of an MP3 (tags removed first), skipping any bytes between frames that are not one. */
export function mp3Frames(bytes: Uint8Array): Mp3Frame[] {
  const frames: Mp3Frame[] = []
  let offset = 0
  while (offset + 4 <= bytes.length) {
    const frame = frameAt(bytes, offset)
    if (frame && offset + frame.length <= bytes.length) {
      frames.push(frame)
      offset += frame.length
    } else {
      offset += 1
    }
  }
  return frames
}

/** True when the frame is a Xing, Info or VBRI header rather than sound. */
function isHeaderFrame(bytes: Uint8Array, frame: Mp3Frame): boolean {
  const text = new TextDecoder('latin1').decode(bytes.subarray(frame.offset, frame.offset + Math.min(frame.length, 64)))
  return text.includes('Xing') || text.includes('Info') || text.includes('VBRI')
}

/** One joined recording: the MP3, its length and the second each part starts at. */
export interface JoinedMp3 {
  bytes: Uint8Array
  seconds: number
  starts: number[]
}

/**
 * Joins the parts in order.
 *
 * @throws Error when a part holds no frames or the parts' sample rates differ.
 */
export function joinMp3(parts: readonly Uint8Array[]): JoinedMp3 {
  const chunks: Uint8Array[] = []
  const starts: number[] = []
  let samples = 0
  let sampleRate = 0
  parts.forEach((part, index) => {
    const clean = withoutId3(part)
    const frames = mp3Frames(clean)
    if (frames[0] && isHeaderFrame(clean, frames[0])) frames.shift()
    if (frames.length === 0) throw new Error(`Part ${index + 1} holds no MP3 sound.`)
    for (const frame of frames) {
      if (sampleRate && frame.sampleRate !== sampleRate) throw new Error(`Part ${index + 1} has another sample rate (${frame.sampleRate} Hz, not ${sampleRate} Hz).`)
      sampleRate = frame.sampleRate
    }
    starts.push(Math.round((samples / sampleRate) * 100) / 100)
    for (const frame of frames) {
      chunks.push(clean.subarray(frame.offset, frame.offset + frame.length))
      samples += frame.samples
    }
  })
  const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0))
  let at = 0
  for (const chunk of chunks) {
    bytes.set(chunk, at)
    at += chunk.length
  }
  return { bytes, seconds: Math.round((samples / sampleRate) * 100) / 100, starts }
}
