// file: docs/Training/_build/build-slides.mjs
/**
 * Builds the PowerPoints of docs/Training from the Markdown of each module. The Markdown is the source: change the
 * words there, never in the PowerPoint. Three files for each module, all with a recorded voice and able to play by
 * themselves:
 *
 *   <code>_Slides.pptx           the lesson            from 01_Trainer.md, "Slides"
 *   <code>_Test.pptx             the test              from 03_Test.md and 04_Answer-Key.md
 *   <code>_Lesson-and-Test.pptx  both, one after the other, with "Test time" between them
 *
 * The rules, the slide forms and the commands are in docs/Training/AGENTS.md, section 7.
 *
 *   node docs/Training/_build/build-slides.mjs --modules <folder that holds pptxgenjs> [--voice auto|windows|firm] [--key-file <path>] [codes...]
 *
 * The certificate template is built only when it is named: `CERTIFICATE`.
 * `pptxgenjs` is not a dependency of this repository. JSZip comes with it and is used here to write what pptxgenjs
 * cannot: the theme colors, the voice of each slide and the automatic timing.
 */
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { recordings, spoken } from './speech.mjs'

const TRAINING = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const modulesAt = args.indexOf('--modules')
if (modulesAt < 0 || !args[modulesAt + 1]) {
  console.error('Name the folder that holds pptxgenjs: --modules <folder>\\node_modules (docs/Training/AGENTS.md, section 7).')
  process.exit(1)
}
const modulesFolder = resolve(args[modulesAt + 1])
const voiceAt = args.indexOf('--voice')
const wantedVoice = voiceAt < 0 ? 'auto' : args[voiceAt + 1]
if (!['auto', 'windows', 'firm'].includes(wantedVoice)) {
  console.error('--voice is auto, windows or firm.')
  process.exit(1)
}
const keyFileAt = args.indexOf('--key-file')
if (keyFileAt >= 0) process.env.KR_OPENAI_TTS_KEY_FILE = args[keyFileAt + 1]
const used = new Set([modulesAt, voiceAt, keyFileAt].filter((at) => at >= 0).flatMap((at) => [at, at + 1]))
const only = args.filter((_, index) => !used.has(index)).map((code) => code.toUpperCase())
const PptxGenJS = createRequire(join(modulesFolder, 'pptxgenjs', 'package.json'))('pptxgenjs')
const JSZip = createRequire(join(modulesFolder, 'pptxgenjs', 'package.json'))('jszip')

/* ------------------------------------------------------------------ Look: the firm colors of apps/web/styles/theme.css */

const THEME = {
  name: 'KR University',
  colors: {
    dk1: '243142', lt1: 'FFFFFF', dk2: '00305B', lt2: 'EEF3F7',
    accent1: '00305B', accent2: '4E998A', accent3: 'E45E25', accent4: '8A715C', accent5: 'D7DEE5', accent6: '5A6775',
    hlink: '0066CC', folHlink: '8A715C',
  },
}
// Scheme color names, as pptxgenjs writes them.
const C = { text: 'tx1', white: 'bg1', navy: 'tx2', pale: 'bg2', teal: 'accent2', orange: 'accent3', taupe: 'accent4', line: 'accent5', muted: 'accent6' }
const W = 13.333
const MARGIN = 0.6
const BODY_TOP = 1.75
const BODY_HEIGHT = 4.85

/* ------------------------------------------------------------------ Reading 01_Trainer.md */

/** Turns **bold**, *italic* and `code` into text runs. */
function runs(text, base = {}) {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/).filter(Boolean)
  return parts.map((part) => {
    if (part.startsWith('**')) return { text: part.slice(2, -2), options: { ...base, bold: true } }
    if (part.startsWith('*') && part.length > 2) return { text: part.slice(1, -1), options: { ...base, italic: true } }
    if (part.startsWith('`')) return { text: part.slice(1, -1), options: { ...base } }
    return { text: part, options: { ...base } }
  })
}
const plain = (text) => text.replace(/\*\*|`/g, '').replace(/\*([^*]+)\*/g, '$1')

function readSlides(markdown) {
  const section = markdown.replace(/\r\n/g, '\n').split('\n## Slides\n')[1]
  if (!section) throw new Error('No "## Slides" section')
  return section.split(/\n### Slide \d+: /).slice(1).map((block) => {
    const [title, ...lines] = block.split('\n')
    const slide = { title: title.trim(), bullets: [], steps: [], table: [], picture: null, notes: '', narration: '' }
    for (const line of lines) {
      const picture = /^\*\*Picture:\*\* `([^`]+)` · (.+)$/.exec(line)
      if (picture) slide.picture = { path: picture[1], caption: picture[2] }
      else if (line.startsWith('**Narration:** ')) slide.narration = plain(line.slice(15))
      else if (line.startsWith('**Say:** ')) slide.notes = plain(line.slice(9))
      else if (line.startsWith('- ')) slide.bullets.push(line.slice(2))
      else if (/^\d+\. /.test(line)) slide.steps.push(line.replace(/^\d+\. /, ''))
      else if (line.startsWith('|') && !/^\|[-| ]+\|$/.test(line)) slide.table.push(line.split('|').slice(1, -1).map((cell) => cell.trim()))
      else if (line.trim() && slide.notes && !slide.narration) slide.notes += `\n${plain(line)}`
    }
    return slide
  })
}

/**
 * The test: questions 1 to 4 with their options, and the two rounds of question 5, each with its answer and its reason
 * from the answer key. Stops when the two files do not agree, so a wrong answer is never shown.
 */
function readTest(testMarkdown, keyMarkdown, code) {
  const test = testMarkdown.replace(/\r\n/g, '\n')
  const key = keyMarkdown.replace(/\r\n/g, '\n').split('\n').filter((line) => /^\| (\d|5, Round [AB]) \|/.test(line))
    .map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
  const keyOf = (name) => key.find((row) => row[0] === name) ?? fail(`${code}: the answer key has no row "${name}"`)
  const blocks = test.split(/\n## \d\. /).slice(1)
  if (blocks.length !== 5) fail(`${code}: the test has ${blocks.length} questions, not 5`)
  const questions = blocks.slice(0, 4).map((block, index) => {
    const options = [...block.matchAll(/^- \[ \] ([A-D])\. (.+)$/gm)].map(([, letter, words]) => ({ letter, words }))
    const [, answer, why, section] = keyOf(String(index + 1))
    const right = options.find((option) => answer === `${option.letter}. ${option.words}`)
    if (options.length !== 4 || !right) fail(`${code}, question ${index + 1}: the answer key does not match one of four options`)
    return { number: index + 1, text: block.split('\n')[0].trim(), options, right: right.letter, why, section }
  })
  const [head, ...roundBlocks] = blocks[4].split(/\n### Round [AB]\n/)
  const scenario = head.split('\n').find((line) => line.includes('Name the field to fix')).split(' Name the field to fix')[0].trim()
  const rounds = roundBlocks.map((block, index) => {
    const name = 'AB'[index]
    const fields = block.split('\n').filter((line) => /^\| (?!Field |---)/.test(line)).map((line) => line.split('|').slice(1, -1).map((cell) => cell.trim()))
    const answer = keyOf(`5, Round ${name}`)[2]
    const field = /\*\*([^*]+)\*\* is wrong/.exec(answer)?.[1] ?? null
    // "The last Out" is the last field of that name.
    const wrong = field ? fields.map((row) => row[0]).lastIndexOf(field) : -1
    if (field ? wrong < 0 : !answer.startsWith('**Nothing to fix.**')) fail(`${code}, round ${name}: the answer key names no field of the entry`)
    return { name, fields, wrong, field, answer }
  })
  if (rounds.length !== 2) fail(`${code}: question 5 needs two rounds`)
  return { questions, scenario, rounds }
}
const fail = (message) => { throw new Error(message) }

/* ------------------------------------------------------------------ Layouts */

function defineLayouts(pres, footer) {
  const number = { x: 12.1, y: 6.95, w: 0.65, h: 0.3, fontSize: 10, color: C.muted, align: 'right' }
  const foot = { text: { text: footer, options: { x: MARGIN, y: 6.95, w: 9, h: 0.3, margin: 0, fontSize: 10, color: C.muted } } }
  const title = { placeholder: { options: { name: 'title', type: 'title', x: MARGIN, y: 0.5, w: W - 2 * MARGIN, h: 0.9, margin: 0, fontSize: 36, bold: true, color: C.navy, align: 'left', valign: 'middle' }, text: '' } }
  pres.defineSlideMaster({
    title: 'Opening', background: { color: C.navy },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: MARGIN, y: 2.0, w: 8.2, h: 1.9, margin: 0, fontSize: 44, bold: true, color: C.white, align: 'left', valign: 'bottom' }, text: '' } },
      { placeholder: { options: { name: 'body', type: 'body', x: MARGIN, y: 4.1, w: 8.2, h: 1.5, margin: 0, fontSize: 20, color: C.line, align: 'left', valign: 'top' }, text: '' } },
    ],
  })
  pres.defineSlideMaster({ title: 'Title only', background: { color: C.white }, objects: [title, foot], slideNumber: { ...number } })
  pres.defineSlideMaster({
    title: 'List and picture', background: { color: C.white },
    objects: [title, { placeholder: { options: { name: 'body', type: 'body', x: MARGIN, y: BODY_TOP, w: 3.9, h: BODY_HEIGHT, margin: 0, fontSize: 20, color: C.text, align: 'left', valign: 'top' }, text: '' } }, foot],
    slideNumber: { ...number },
  })
  pres.defineSlideMaster({
    title: 'Question', background: { color: C.white },
    objects: [
      { placeholder: { options: { name: 'kicker', type: 'body', x: MARGIN, y: 0.42, w: 9, h: 0.35, margin: 0, fontSize: 16, bold: true, color: C.muted, align: 'left', valign: 'middle' }, text: '' } },
      { placeholder: { options: { name: 'title', type: 'title', x: MARGIN, y: 0.82, w: W - 2 * MARGIN, h: 1.2, margin: 0, fontSize: 26, bold: true, color: C.navy, align: 'left', valign: 'top' }, text: '' } },
      foot,
    ],
    slideNumber: { ...number },
  })
  pres.defineSlideMaster({
    title: 'Closing', background: { color: C.navy },
    objects: [
      { placeholder: { options: { name: 'title', type: 'title', x: MARGIN, y: 0.9, w: W - 2 * MARGIN, h: 0.8, margin: 0, fontSize: 24, bold: true, color: C.line, align: 'left', valign: 'middle' }, text: '' } },
      { placeholder: { options: { name: 'body', type: 'body', x: MARGIN, y: 1.9, w: W - 2 * MARGIN, h: 2.6, margin: 0, fontSize: 40, bold: true, color: C.white, align: 'left', valign: 'middle' }, text: '' } },
    ],
  })
}

/* ------------------------------------------------------------------ Slide forms */

/** The size of a PNG, from its header. */
function pngSize(file) {
  const bytes = readFileSync(file)
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

function drawOpening(pres, slide, spec, module) {
  slide.addText(spec.title, { placeholder: 'title' })
  slide.addText(runs(spec.bullets[0] ?? ''), { placeholder: 'body' })
  slide.addText(module.code, { isTextBox: true, objectName: 'Module code', x: MARGIN, y: 0.7, w: 5, h: 0.5, margin: 0, fontSize: 20, bold: true, color: C.white })
  slide.addText('KR University', { isTextBox: true, objectName: 'KR University', x: MARGIN, y: 6.6, w: 5, h: 0.35, margin: 0, fontSize: 14, color: C.line })
  // The length of the lesson, as the one picture of the opening slide.
  slide.addShape('ellipse', { objectName: 'Lesson length circle', x: 9.75, y: 2.15, w: 2.9, h: 2.9, fill: { color: C.teal } })
  slide.addText([{ text: String(module.minutes), options: { fontSize: 66, bold: true, breakLine: true } }, { text: 'minutes', options: { fontSize: 18 } }],
    { isTextBox: true, objectName: 'Lesson length', x: 9.75, y: 2.15, w: 2.9, h: 2.9, margin: 0, align: 'center', valign: 'middle', color: C.white })
  slide.addText(module.checked, { isTextBox: true, objectName: 'Versions', x: 6.4, y: 6.6, w: 6.33, h: 0.35, margin: 0, fontSize: 11, color: C.line, align: 'right' })
}

function drawClosing(slide, spec) {
  slide.addText(spec.title, { placeholder: 'title' })
  slide.addText(runs(spec.bullets[0] ?? ''), { placeholder: 'body' })
  const next = [['1', 'Say the rule', 'without looking'], ['2', 'Do the exercise', 'in the Learner Guide'], ['3', 'Take the test', 'four of five is a pass']]
  drawNext(slide, next)
}

/** Three numbered next steps along the foot of a navy slide. */
function drawNext(slide, next) {
  next.forEach(([number, head, words], index) => {
    const x = MARGIN + index * 4.1
    slide.addShape('ellipse', { objectName: `Next ${number} circle`, x, y: 5.25, w: 0.7, h: 0.7, fill: { color: C.teal } })
    slide.addText(number, { isTextBox: true, objectName: `Next ${number}`, x, y: 5.25, w: 0.7, h: 0.7, margin: 0, align: 'center', valign: 'middle', fontSize: 22, bold: true, color: C.white })
    slide.addText([{ text: head, options: { fontSize: 20, bold: true, color: C.white, breakLine: true } }, { text: words, options: { fontSize: 14, color: C.line } }],
      { isTextBox: true, objectName: `Next ${number} words`, x: x + 0.9, y: 5.15, w: 3.0, h: 0.9, margin: 0, valign: 'middle' })
  })
}

/** Numbered steps: cards in one row, split at a colon into a heading and its words. */
function drawSteps(slide, steps) {
  const gap = 0.3
  const width = (W - 2 * MARGIN - gap * (steps.length - 1)) / steps.length
  steps.forEach((step, index) => {
    const x = MARGIN + index * (width + gap)
    const [head, ...rest] = plain(step).split(/: |\? /)
    const question = plain(step).includes('? ')
    slide.addShape('roundRect', { objectName: `Step ${index + 1} card`, x, y: BODY_TOP + 0.2, w: width, h: 3.7, rectRadius: 0.06, fill: { color: C.pale } })
    slide.addShape('ellipse', { objectName: `Step ${index + 1} circle`, x: x + 0.3, y: BODY_TOP + 0.5, w: 0.85, h: 0.85, fill: { color: C.navy } })
    slide.addText(String(index + 1), { isTextBox: true, objectName: `Step ${index + 1} number`, x: x + 0.3, y: BODY_TOP + 0.5, w: 0.85, h: 0.85, margin: 0, align: 'center', valign: 'middle', fontSize: 26, bold: true, color: C.white })
    const words = [{ text: rest.length ? `${head}${question ? '?' : ''}` : head, options: { fontSize: 22, bold: true, color: C.navy, breakLine: rest.length > 0 } }]
    if (rest.length) words.push({ text: rest.join(': ').replace(/^./, (letter) => letter.toUpperCase()), options: { fontSize: 20, color: C.text } })
    slide.addText(words, { isTextBox: true, objectName: `Step ${index + 1} words`, x: x + 0.3, y: BODY_TOP + 1.55, w: width - 0.6, h: 2.1, margin: 0, valign: 'top', paraSpaceAfter: 6 })
  })
}

/** Cards for a list with no picture: "**Head:** words", two in a row. */
function drawCards(slide, bullets) {
  const gap = 0.3
  const width = (W - 2 * MARGIN - gap) / 2
  const height = 2.1
  bullets.forEach((bullet, index) => {
    const [, head, words] = /^\*\*(.+?):?\*\*:? ?(.*)$/.exec(bullet) ?? [null, bullet, '']
    const x = MARGIN + (index % 2) * (width + gap)
    const y = BODY_TOP + Math.floor(index / 2) * (height + gap)
    slide.addShape('roundRect', { objectName: `Card ${index + 1}`, x, y, w: width, h: height, rectRadius: 0.06, fill: { color: C.pale } })
    slide.addText([{ text: head, options: { fontSize: 24, bold: true, color: C.navy, breakLine: true } }, { text: plain(words), options: { fontSize: 18, color: C.text } }],
      { isTextBox: true, objectName: `Card ${index + 1} words`, x: x + 0.35, y: y + 0.2, w: width - 0.7, h: height - 0.4, margin: 0, valign: 'middle', paraSpaceAfter: 6 })
  })
}

function drawTable(slide, table) {
  const [head, ...rows] = table
  const longest = Math.max(...table.flat().map((cell) => plain(cell).length))
  const fontSize = rows.length > 6 || (longest > 60 && rows.length > 3) ? 18 : rows.length > 4 ? 20 : 22
  const line = { type: 'solid', pt: 1, color: C.line }
  const border = [{ type: 'none' }, { type: 'none' }, line, { type: 'none' }]
  const many = head.length > 4
  // Columns by their longest cell, held between a fifth and three fifths of the width.
  const total = W - 2 * MARGIN
  const weights = head.map((_, column) => Math.min(60, Math.max(many ? 8 : 14, ...table.map((row) => plain(row[column] ?? '').length))))
  const sum = weights.reduce((a, b) => a + b, 0)
  const colW = weights.map((weight) => (weight / sum) * total)
  const cells = [
    head.map((cell) => ({ text: plain(cell), options: { bold: true, color: C.white, fill: { color: C.navy }, border } })),
    ...rows.map((row, index) => row.map((cell, column) => ({ text: runs(cell, { color: C.text, bold: column === 0 || undefined }), options: { fill: { color: index % 2 ? C.white : C.pale }, border } }))),
  ]
  const rowH = Math.min(0.85, BODY_HEIGHT / cells.length)
  slide.addTable(cells, { objectName: 'Table', x: MARGIN, y: BODY_TOP, w: total, colW, rowH, fontSize, valign: 'middle', margin: [0.06, 0.15, 0.06, 0.15] })
}

function drawPicture(slide, spec, folder, missing) {
  slide.addText(spec.bullets.flatMap((bullet, index) => {
    const parts = runs(bullet)
    parts[0].options = { ...parts[0].options, bullet: { indent: 16 }, paraSpaceAfter: 12 }
    if (index < spec.bullets.length - 1) parts[parts.length - 1].options.breakLine = true
    return parts
  }), { placeholder: 'body' })
  const box = { x: 4.85, y: BODY_TOP, w: W - MARGIN - 4.85, h: 4.5 }
  const file = resolve(folder, spec.picture.path)
  if (existsSync(file)) {
    const { width, height } = pngSize(file)
    const scale = Math.min(box.w / width, box.h / height)
    const w = width * scale
    const h = height * scale
    slide.addImage({ path: file, altText: spec.picture.caption, objectName: 'Screenshot', x: box.x + (box.w - w) / 2, y: box.y, w, h })
    slide.addShape('rect', { objectName: 'Screenshot frame', x: box.x + (box.w - w) / 2, y: box.y, w, h, line: { color: C.line, width: 1 } })
    slide.addText(spec.picture.caption, { isTextBox: true, objectName: 'Caption', x: box.x, y: box.y + h + 0.08, w: box.w, h: 0.3, margin: 0, fontSize: 12, color: C.muted })
    return
  }
  missing.push(spec.picture.path.split('/').pop())
  slide.addShape('rect', { objectName: 'Screenshot space', ...box, fill: { color: C.pale }, line: { color: C.taupe, width: 1.5, dashType: 'dash' } })
  slide.addText([{ text: 'Screenshot to add', options: { fontSize: 20, bold: true, color: C.navy, breakLine: true } }, { text: spec.picture.caption, options: { fontSize: 16, color: C.text, breakLine: true } }, { text: spec.picture.path.split('/').pop(), options: { fontSize: 12, color: C.muted } }],
    { isTextBox: true, objectName: 'Screenshot to add', ...box, x: box.x + 0.5, w: box.w - 1, margin: 0, align: 'center', valign: 'middle', paraSpaceAfter: 6 })
}

/* ------------------------------------------------------------------ Test slide forms: the answer slide repeats the
   question slide with the answer lit, so the reveal works when the slides play by themselves and on a click. */

function drawTestOpening(slide, title, code, version) {
  slide.addText(title, { placeholder: 'title' })
  slide.addText('Five questions. Four right is a pass. Write down each answer before it is shown.', { placeholder: 'body' })
  slide.addText(code, { isTextBox: true, objectName: 'Module code', x: MARGIN, y: 0.7, w: 5, h: 0.5, margin: 0, fontSize: 20, bold: true, color: C.white })
  slide.addText('KR University', { isTextBox: true, objectName: 'KR University', x: MARGIN, y: 6.6, w: 5, h: 0.35, margin: 0, fontSize: 14, color: C.line })
  slide.addShape('ellipse', { objectName: 'Questions circle', x: 9.75, y: 2.15, w: 2.9, h: 2.9, fill: { color: C.orange } })
  slide.addText([{ text: '5', options: { fontSize: 66, bold: true, breakLine: true } }, { text: 'questions', options: { fontSize: 18 } }],
    { isTextBox: true, objectName: 'Questions', x: 9.75, y: 2.15, w: 2.9, h: 2.9, margin: 0, align: 'center', valign: 'middle', color: C.white })
  slide.addText(`Module ${version}`, { isTextBox: true, objectName: 'Versions', x: 6.4, y: 6.6, w: 6.33, h: 0.35, margin: 0, fontSize: 11, color: C.line, align: 'right' })
}

function drawQuestion(slide, question, shown) {
  slide.addText(`Question ${question.number} of 5`, { placeholder: 'kicker' })
  slide.addText(plain(question.text), { placeholder: 'title' })
  const gap = 0.25
  const width = (W - 2 * MARGIN - gap) / 2
  const height = 1.5
  question.options.forEach((option, index) => {
    const x = MARGIN + (index % 2) * (width + gap)
    const y = 2.2 + Math.floor(index / 2) * (height + gap)
    const right = shown && option.letter === question.right
    const quiet = shown && !right
    slide.addShape('roundRect', { objectName: `Option ${option.letter} card`, x, y, w: width, h: height, rectRadius: 0.06, fill: { color: right ? C.navy : C.pale } })
    slide.addShape('ellipse', { objectName: `Option ${option.letter} circle`, x: x + 0.3, y: y + 0.4, w: 0.7, h: 0.7, fill: { color: right ? C.teal : quiet ? C.muted : C.navy } })
    slide.addText(option.letter, { isTextBox: true, objectName: `Option ${option.letter} letter`, x: x + 0.3, y: y + 0.4, w: 0.7, h: 0.7, margin: 0, align: 'center', valign: 'middle', fontSize: 22, bold: true, color: C.white })
    const words = [{ text: plain(option.words), options: { fontSize: 20, bold: right, color: right ? C.white : quiet ? C.muted : C.text, breakLine: right } }]
    if (right) words.push({ text: 'Correct', options: { fontSize: 14, color: C.white } })
    slide.addText(words, { isTextBox: true, objectName: `Option ${option.letter} words`, x: x + 1.25, y: y + 0.15, w: width - 1.5, h: height - 0.3, margin: 0, valign: 'middle' })
  })
  drawBand(slide, shown, shown ? `${question.right}. ${plain(question.why)}` : 'Answer on Next Slide')
}

function drawBand(slide, shown, words) {
  if (shown) slide.addShape('roundRect', { objectName: 'Reason band', x: MARGIN, y: 5.7, w: W - 2 * MARGIN, h: 0.9, rectRadius: 0.06, line: { color: C.teal, width: 2 }, fill: { color: C.white } })
  slide.addText(words, { isTextBox: true, objectName: shown ? 'Reason' : 'What to do', x: MARGIN + (shown ? 0.3 : 0), y: 5.7, w: W - 2 * MARGIN - (shown ? 0.6 : 0), h: 0.9, margin: 0, valign: 'middle', fontSize: 20, bold: shown, color: shown ? C.navy : C.muted })
}

function drawRound(slide, test, round, shown) {
  slide.addText(`Question 5 of 5 · Is anything wrong?${round.name === 'B' ? ' · Second try' : ''}`, { placeholder: 'kicker' })
  slide.addText(plain(test.scenario), { placeholder: 'title', fontSize: 22 })
  const tableWidth = 7.7
  const line = { type: 'solid', pt: 1, color: C.line }
  const border = [{ type: 'none' }, { type: 'none' }, line, { type: 'none' }]
  const cells = [
    ['Field', 'Entry'].map((text) => ({ text, options: { bold: true, color: C.white, fill: { color: C.navy }, border } })),
    ...round.fields.map((row, index) => row.map((cell, column) => {
      const lit = shown && index === round.wrong
      return { text: plain(cell), options: { bold: column === 0 || lit, color: lit ? C.white : C.text, fill: { color: lit ? C.orange : index % 2 ? C.white : C.pale }, border } }
    })),
  ]
  slide.addTable(cells, { objectName: 'Entry', x: MARGIN, y: 2.3, w: tableWidth, colW: [2.4, tableWidth - 2.4], rowH: 0.55, fontSize: 18, valign: 'middle', margin: [0.05, 0.15, 0.05, 0.15] })
  const x = MARGIN + tableWidth + 0.35
  const width = W - MARGIN - x
  slide.addShape('roundRect', { objectName: 'Answer card', x, y: 2.3, w: width, h: 3.85, rectRadius: 0.06, fill: { color: shown ? C.navy : C.pale } })
  const rest = plain(round.answer).replace(/^Nothing to fix\.\s*/, '')
  const words = shown
    ? [{ text: round.field ? `Fix: ${round.field}` : 'Nothing to fix', options: { fontSize: 24, bold: true, color: C.white, breakLine: true } }, { text: rest || 'Every field is right.', options: { fontSize: 18, color: C.white } }]
    : [{ text: 'What would you fix?', options: { fontSize: 24, bold: true, color: C.navy, breakLine: true } }, { text: 'Name one field, or write "Nothing to fix".', options: { fontSize: 18, color: C.text } }]
  slide.addText(words, { isTextBox: true, objectName: 'Answer', x: x + 0.3, y: 2.5, w: width - 0.6, h: 3.45, margin: 0, valign: 'middle', paraSpaceAfter: 8 })
}

function drawScore(slide) {
  slide.addText('Your score', { placeholder: 'title' })
  slide.addText('Four or five right: you passed.', { placeholder: 'body' })
  const next = [['1', 'Passed?', 'Tell your trainer'], ['2', 'Not yet?', 'Read what you missed'], ['3', 'Second try', 'Click for a new question 5']]
  drawNext(slide, next)
}

/* ------------------------------------------------------------------ Writing */

const SPEAKER = join(TRAINING, '_build', 'speaker.png')

/** The speaker symbol that holds a slide's voice, at the bottom right. A click on it pauses the voice and starts it again. */
function addSpeaker(slide) {
  slide.addImage({ path: SPEAKER, altText: 'Recorded voice for this slide', objectName: 'Narration', x: 11.6, y: 6.94, w: 0.34, h: 0.34 })
}

/**
 * The timing of one slide: the voice starts by itself, and a click on its symbol pauses it. It is marked as a narration,
 * so PowerPoint's own "Play Narrations" switch turns it off for a trainer who speaks.
 */
function timingXml(shape, seconds) {
  const target = `<p:tgtEl><p:spTgt spid="${shape}"/></p:tgtEl>`
  const call = (id, command) => `<p:cmd type="call" cmd="${command}"><p:cBhvr><p:cTn id="${id}" dur="${command === 'togglePause' ? 1 : Math.round(seconds * 1000)}" fill="hold"/>${target}</p:cBhvr></p:cmd>`
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>`
    + `<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>`
    + `<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>`
    + `<p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>`
    + `<p:par><p:cTn id="5" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="afterEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${call(6, 'playFrom(0.0)')}</p:childTnLst></p:cTn></p:par>`
    + `</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn>`
    + `<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>`
    + `<p:audio isNarration="1"><p:cMediaNode vol="100000"><p:cTn id="7" fill="hold" display="0"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:endCondLst><p:cond evt="onStopAudio" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:endCondLst></p:cTn>${target}</p:cMediaNode></p:audio>`
    + `<p:seq concurrent="1" nextAc="seek"><p:cTn id="8" restart="whenNotActive" fill="hold" evtFilter="cancelBubble" nodeType="interactiveSeq"><p:stCondLst><p:cond evt="onClick" delay="0">${target}</p:cond></p:stCondLst><p:endSync evt="end" delay="0"><p:rtn val="all"/></p:endSync><p:childTnLst>`
    + `<p:par><p:cTn id="9" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="10" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>`
    + `<p:par><p:cTn id="11" presetID="2" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${call(12, 'togglePause')}</p:childTnLst></p:cTn></p:par>`
    + `</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn><p:nextCondLst><p:cond evt="onClick" delay="0">${target}</p:cond></p:nextCondLst></p:seq>`
    + `</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>`
}

/** Puts each slide's recording into the file, with the moment the next slide comes. `voices`: one { file, seconds, wait } for each slide; `wait` null stops there until a click. */
async function addVoices(zip, voices) {
  const types = await zip.file('[Content_Types].xml').async('string')
  if (!types.includes('Extension="mp3"')) zip.file('[Content_Types].xml', types.replace(/(<Types[^>]*>)/, '$1<Default Extension="mp3" ContentType="audio/mpeg"/>'))
  for (const [index, voice] of voices.entries()) {
    const name = `ppt/slides/slide${index + 1}.xml`
    const relsName = `ppt/slides/_rels/slide${index + 1}.xml.rels`
    const media = `narration${index + 1}.mp3`
    zip.file(`ppt/media/${media}`, readFileSync(voice.file))
    const rels = await zip.file(relsName).async('string')
    zip.file(relsName, rels.replace('</Relationships>', `<Relationship Id="rIdVoice1" Type="http://schemas.microsoft.com/office/2007/relationships/media" Target="../media/${media}"/><Relationship Id="rIdVoice2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/audio" Target="../media/${media}"/></Relationships>`))
    let xml = await zip.file(name).async('string')
    const picture = /<p:cNvPr id="(\d+)" name="Narration" descr="([^"]*)">.*?<\/p:cNvPr>(.*?)<p:nvPr>.*?<\/p:nvPr>|<p:cNvPr id="(\d+)" name="Narration" descr="([^"]*)"\s*\/>(.*?)<p:nvPr\s*\/>/s.exec(xml)
    if (!picture) fail(`${name}: the speaker symbol was not found`)
    // Its own number: pptxgenjs can give a table and the symbol the same one, and PowerPoint then refuses the file.
    const shape = 900
    xml = xml.replace(picture[0], () => `<p:cNvPr id="${shape}" name="Narration" descr="${picture[2] ?? picture[5]}"><a:hlinkClick r:id="" action="ppaction://media"/></p:cNvPr>${picture[3] ?? picture[6]}<p:nvPr><a:audioFile r:link="rIdVoice2"/><p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="rIdVoice1"/></p:ext></p:extLst></p:nvPr>`)
    const ids = [...xml.matchAll(/<p:cNvPr id="(\d+)"/g)].map(([, id]) => id)
    if (new Set(ids).size !== ids.length) fail(`${name}: two shapes have the same number`)
    const next = voice.wait === null ? '' : ` advTm="${Math.round((voice.seconds + voice.wait) * 1000)}"`
    zip.file(name, xml.replace('</p:sld>', () => `<p:transition spd="med"${next}><p:fade/></p:transition>${timingXml(shape, voice.seconds)}</p:sld>`))
  }
  // The file opens ready to play by itself; the two switches are on PowerPoint's Slide Show tab.
  const properties = await zip.file('ppt/presProps.xml').async('string')
  zip.file('ppt/presProps.xml', /<p:presentationPr[^>]*\/>/.test(properties)
    ? properties.replace(/<p:presentationPr([^>]*)\/>/, '<p:presentationPr$1><p:showPr showNarration="1" useTimings="1"><p:present/><p:sldAll/></p:showPr></p:presentationPr>')
    : properties.replace(/(<p:presentationPr[^>]*>)/, '$1<p:showPr showNarration="1" useTimings="1"><p:present/><p:sldAll/></p:showPr>'))
}

/** Saves a file. One that is open in PowerPoint or LibreOffice cannot be replaced: it goes to dist/training-slides instead, and the build says so. */
function save(file, bytes) {
  try {
    writeFileSync(file, bytes)
  } catch (error) {
    if (!['EBUSY', 'EPERM', 'EACCES'].includes(error.code)) throw error
    const aside = join(TRAINING, '..', '..', 'dist', 'training-slides')
    mkdirSync(aside, { recursive: true })
    writeFileSync(join(aside, basename(file)), bytes)
    openFiles.push(basename(file))
  }
}
const openFiles = []

/** Writes the theme's colors and name, and the voices, into the saved file. */
async function writeWithTheme(pres, file, voices = []) {
  const zip = await JSZip.loadAsync(await pres.write({ outputType: 'nodebuffer' }))
  for (const name of Object.keys(zip.files).filter((entry) => /^ppt\/theme\/theme\d+\.xml$/.test(entry))) {
    const colors = Object.entries(THEME.colors).map(([key, value]) => `<a:${key}><a:srgbClr val="${value}"/></a:${key}>`).join('')
    const xml = await zip.file(name).async('string')
    zip.file(name, xml.replace(/<a:clrScheme name="[^"]*">.*?<\/a:clrScheme>/s, `<a:clrScheme name="${THEME.name}">${colors}</a:clrScheme>`).replace(/(<a:theme [^>]*name=")[^"]*"/, `$1${THEME.name}"`))
  }
  if (voices.length) await addVoices(zip, voices)
  // Folder entries in the ZIP have stopped such files from opening through a cloud drive.
  for (const name of Object.keys(zip.files).filter((entry) => entry.endsWith('/'))) delete zip.files[name]
  save(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
}

function newDeck(title) {
  const pres = new PptxGenJS()
  pres.theme = { headFontFace: 'Cambria', bodyFontFace: 'Calibri' }
  pres.title = title
  pres.author = 'KR University'
  pres.company = 'Krueger &amp; Richard'
  return pres
}

const THINK_SECONDS = 10
const THINK_LONGER_SECONDS = 20
const AFTER_SECONDS = 1.2

/** The lesson, as a list of slides: how to draw each, its notes, its spoken words and the wait after them. */
function lessonSlides(slides, module, folder, missing) {
  return slides.map((spec, index) => {
    if (!spec.notes || !spec.narration) fail(`${module.code}, slide ${index + 1}: needs a **Say:** line and a **Narration:** line`)
    const last = index === slides.length - 1
    return {
      section: 'Lesson',
      masterName: index === 0 ? 'Opening' : last ? 'Closing' : spec.picture ? 'List and picture' : 'Title only',
      notes: `${spec.notes}\n\nThe recorded voice says: ${spec.narration}`,
      say: spec.narration,
      wait: last ? 3 : AFTER_SECONDS,
      draw(pres, slide) {
        if (index === 0) return drawOpening(pres, slide, spec, module)
        if (last) return drawClosing(slide, spec)
        slide.addText(plain(spec.title), { placeholder: 'title' })
        if (spec.picture) return drawPicture(slide, spec, folder, missing)
        if (spec.table.length) return drawTable(slide, spec.table)
        if (spec.steps.length) return drawSteps(slide, spec.steps)
        return drawCards(slide, spec.bullets)
      },
    }
  })
}

/** The test, in the same form. The slides stop at the score; a click goes on to the second round of question 5. */
function testSlides(test, module, opening) {
  const how = `There are five questions, and four right is a pass. After each question you have about ten seconds. Write down your answer. Then it is shown. There is no penalty for trying again.`
  const list = [{
    section: 'Test', masterName: 'Opening', wait: 2,
    say: opening === 'Test time'
      ? `Test time. Have you done the exercise in your Learner Guide? If not, stop here, and do it first. ${how}`
      : spoken(`This is the test for: ${module.title}. ${how}`),
    notes: 'The learner writes down each answer before it is shown. To score a learner formally, use 03_Test.md on paper.',
    draw: (_, slide) => drawTestOpening(slide, opening, module.code, module.version),
  }]
  for (const question of test.questions) {
    const right = question.options.find((option) => option.letter === question.right)
    list.push({
      section: 'Test', masterName: 'Question', wait: THINK_SECONDS,
      say: spoken(`Question ${question.number}. ${question.text} ${question.options.map(({ letter, words }) => `${letter}: ${words.replace(/[.]"?$/, '')}.`).join(' ')}`),
      notes: 'The answer is on the next slide.',
      draw: (_, slide) => drawQuestion(slide, question, false),
    }, {
      section: 'Test', masterName: 'Question', wait: 2,
      say: spoken(`The answer is ${question.right}: ${right.words.replace(/[.]"?$/, '')}. ${question.why}`),
      notes: `If this was missed, read "${question.section}" in 02_Learner.md together.`,
      draw: (_, slide) => drawQuestion(slide, question, true),
    })
  }
  const round = (entry, section) => list.push({
    section, masterName: 'Question', wait: THINK_LONGER_SECONDS,
    say: spoken(`Question 5. Is anything wrong? ${test.scenario} Here is the entry. ${entry.fields.map(([name, words]) => `${name}: ${words.replace(/[.]$/, '')}.`).join(' ')} Name the field to fix, or write: nothing to fix.`),
    notes: 'The answer is on the next slide.',
    draw: (_, slide) => drawRound(slide, test, entry, false),
  }, {
    section, masterName: 'Question', wait: section === 'Test' ? 2 : null,
    say: spoken(`Here is the answer. ${entry.answer}${entry.field ? '' : ' Nothing to fix is a real answer.'}`),
    notes: entry.field ? `The field to fix is ${entry.field}.` : 'Nothing is wrong in this round.',
    draw: (_, slide) => drawRound(slide, test, entry, true),
  })
  round(test.rounds[0], 'Test')
  list.push({
    section: 'Test', masterName: 'Closing', wait: null,
    say: 'Count your right answers. Four or five right: you passed. Tell your trainer, who can give you the certificate. Three or fewer? That is fine. Read what you missed in your Learner Guide, and try again as often as you like. For a second try, click to see a new question five.',
    notes: 'The slides stop here. A click goes on to the second round of question 5.',
    draw: (_, slide) => drawScore(slide),
  })
  round(test.rounds[1], 'Second try')
  return list
}

async function writeDeck(file, title, footer, list, voices) {
  const pres = newDeck(title)
  pres.layout = 'LAYOUT_WIDE'
  defineLayouts(pres, footer)
  let section = ''
  for (const item of list) {
    if (item.section !== section) pres.addSection({ title: (section = item.section) })
    const slide = pres.addSlide({ masterName: item.masterName, sectionTitle: section })
    item.draw(pres, slide)
    addSpeaker(slide)
    slide.addNotes(item.notes)
  }
  await writeWithTheme(pres, file, list.map((item) => ({ ...voices.get(item.say), wait: item.wait })))
}

async function buildModule(folder, code) {
  const read = (name) => readFileSync(join(folder, name), 'utf8')
  const overview = read('00_Overview.md')
  const version = /<small>Version ([\d.]+)<\/small>/.exec(overview)[1]
  const checked = /\| Checked against \| (.+?) \|/.exec(overview)[1]
  const minutes = /\| Lesson \| (\d+) minutes \|/.exec(overview)[1]
  const slides = readSlides(read('01_Trainer.md'))
  const title = slides[0].title
  const module = { code, title, version, minutes, checked: `Module ${version} · ${checked.split(' · ')[0]}` }
  const test = readTest(read('03_Test.md'), read('04_Answer-Key.md'), code)
  const missing = []
  const lesson = lessonSlides(slides, module, folder, missing)
  const alone = testSlides(test, module, `Test: ${title}`)
  const after = testSlides(test, module, 'Test time')
  const { voice, found } = await recordings([...lesson, ...alone, ...after].map((item) => item.say), wantedVoice)
  const footer = (kind) => `${code} · ${title}${kind} · Module ${version}`
  await writeDeck(join(folder, `${code}_Slides.pptx`), `${code} ${title}`, footer(''), lesson, found)
  await writeDeck(join(folder, `${code}_Test.pptx`), `${code} Test: ${title}`, footer(' · Test'), alone, found)
  await writeDeck(join(folder, `${code}_Lesson-and-Test.pptx`), `${code} ${title}, with the test`, footer(''), [...lesson, ...after], found)
  const length = (list) => {
    const seconds = Math.round(list.reduce((sum, item) => sum + found.get(item.say).seconds + (item.wait ?? 0), 0))
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  }
  const untilScore = (list) => list.slice(0, list.findIndex((item) => item.masterName === 'Closing' && item.section === 'Test') + 1)
  const pictures = [...new Set(missing)]
  console.log(`${code}: lesson ${lesson.length} slides, ${length(lesson)}; test ${alone.length} slides, ${length(untilScore(alone))}; ${voice} voice${pictures.length ? `; pictures to add: ${pictures.join(', ')}` : ''}`)
}

/** The certificate: one Letter page, filled in by the trainer and saved as a PDF (02_Trainer-Handbook.md). */
async function buildCertificate() {
  const pres = newDeck('KR University Certificate')
  pres.defineLayout({ name: 'LETTER', width: 11, height: 8.5 })
  pres.layout = 'LETTER'
  const centered = { x: 1, w: 9, margin: 0, align: 'center', valign: 'middle' }
  pres.defineSlideMaster({
    title: 'Certificate', background: { color: C.white },
    objects: [
      { rect: { x: 0.4, y: 0.4, w: 10.2, h: 7.7, line: { color: C.navy, width: 5 } } },
      { rect: { x: 0.55, y: 0.55, w: 9.9, h: 7.4, line: { color: C.taupe, width: 1 } } },
      { placeholder: { options: { name: 'title', type: 'title', ...centered, y: 0.95, h: 0.8, fontSize: 40, bold: true, color: C.navy }, text: '' } },
      { placeholder: { options: { name: 'person', type: 'body', ...centered, y: 2.75, h: 0.8, fontSize: 36, italic: true, color: C.navy, fontFace: 'Cambria' }, text: '' } },
      { placeholder: { options: { name: 'module', type: 'body', ...centered, y: 4.1, h: 0.6, fontSize: 24, bold: true, color: C.text }, text: '' } },
    ],
  })
  const slide = pres.addSlide({ masterName: 'Certificate' })
  const words = (name, text, y, options = {}) => slide.addText(text, { isTextBox: true, objectName: name, ...centered, y, h: 0.4, fontSize: 16, color: C.text, ...options })
  slide.addText('KR University', { placeholder: 'title' })
  words('Firm', 'Krueger & Richard · KR Homebase Training', 1.7, { fontSize: 14, color: C.muted })
  words('Certifies', 'This certifies that', 2.3)
  slide.addText('[Name]', { placeholder: 'person' })
  words('Passed', 'has completed the lesson and the exercise, and passed the test, for', 3.6)
  slide.addText('[Code] [Module title]', { placeholder: 'module' })
  words('Version', 'Module version [1.0]   ·   Score [5] of 5   ·   [Month D, YYYY]', 4.75, { fontSize: 14 })
  // The seal
  slide.addShape('star24', { objectName: 'Seal edge', x: 4.6, y: 5.45, w: 1.8, h: 1.8, fill: { color: C.taupe } })
  slide.addShape('ellipse', { objectName: 'Seal ring', x: 4.85, y: 5.7, w: 1.3, h: 1.3, fill: { color: C.navy }, line: { color: C.white, width: 2 } })
  slide.addText([{ text: 'KRU', options: { fontSize: 24, bold: true, fontFace: 'Cambria', breakLine: true } }, { text: 'PASSED', options: { fontSize: 10, charSpacing: 2 } }],
    { isTextBox: true, objectName: 'Seal words', x: 4.85, y: 5.7, w: 1.3, h: 1.3, margin: 0, align: 'center', valign: 'middle', color: C.white })
  for (const [name, x, text] of [['Trainer', 1.2, '[Trainer]'], ['Date', 7.1, '[Month D, YYYY]']]) {
    slide.addShape('line', { objectName: `${name} line`, x, y: 6.75, w: 2.7, h: 0, line: { color: C.text, width: 1 } })
    slide.addText(text, { isTextBox: true, objectName: `${name} value`, x, y: 6.3, w: 2.7, h: 0.4, margin: 0, align: 'center', valign: 'bottom', fontSize: 14, color: C.text })
    slide.addText(name, { isTextBox: true, objectName: `${name} label`, x, y: 6.82, w: 2.7, h: 0.3, margin: 0, align: 'center', fontSize: 12, color: C.muted })
  }
  slide.addNotes('Fill in every part in square brackets, then File, Export, PDF. Save it outside the repository.')
  await writeWithTheme(pres, join(TRAINING, '_templates', 'KRU-Certificate.pptx'))
  console.log('Certificate template: 1 page')
}

for (const area of readdirSync(TRAINING, { withFileTypes: true }).filter((entry) => entry.isDirectory() && /^\d\d_/.test(entry.name))) {
  for (const entry of readdirSync(join(TRAINING, area.name), { withFileTypes: true }).filter((item) => item.isDirectory())) {
    const code = entry.name.split('_')[0]
    if (!only.length || only.includes(code)) await buildModule(join(TRAINING, area.name, entry.name), code)
  }
}
if (only.includes('CERTIFICATE')) await buildCertificate()
if (openFiles.length) console.log(`NOT REPLACED, because it is open in another program: ${openFiles.join(', ')}. Close it and build again. The new file is in dist/training-slides.`)
