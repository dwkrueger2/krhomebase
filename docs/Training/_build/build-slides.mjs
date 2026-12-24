// file: docs/Training/_build/build-slides.mjs
/**
 * Builds the trainer PowerPoints of docs/Training from the "Slides" section of each module's 01_Trainer.md, and the
 * certificate template. The Markdown is the source: change the words there, never in the PowerPoint.
 *
 * The rules, the slide forms and the commands are in docs/Training/AGENTS.md, section 7.
 *
 *   node docs/Training/_build/build-slides.mjs --modules <folder that holds pptxgenjs> [module codes...]
 *
 * `pptxgenjs` is not a dependency of this repository. JSZip comes with it and is used here to write the theme colors,
 * which pptxgenjs cannot do itself.
 */
import { createRequire } from 'node:module'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const TRAINING = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const modulesAt = args.indexOf('--modules')
if (modulesAt < 0 || !args[modulesAt + 1]) {
  console.error('Name the folder that holds pptxgenjs: --modules <folder>\\node_modules (docs/Training/AGENTS.md, section 7).')
  process.exit(1)
}
const modulesFolder = resolve(args[modulesAt + 1])
const only = args.filter((_, index) => index !== modulesAt && index !== modulesAt + 1).map((code) => code.toUpperCase())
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
    const slide = { title: title.trim(), bullets: [], steps: [], table: [], picture: null, notes: '' }
    for (const line of lines) {
      const picture = /^\*\*Picture:\*\* `([^`]+)` · (.+)$/.exec(line)
      if (picture) slide.picture = { path: picture[1], caption: picture[2] }
      else if (line.startsWith('**Say:** ')) slide.notes = plain(line.slice(9))
      else if (line.startsWith('- ')) slide.bullets.push(line.slice(2))
      else if (/^\d+\. /.test(line)) slide.steps.push(line.replace(/^\d+\. /, ''))
      else if (line.startsWith('|') && !/^\|[-| ]+\|$/.test(line)) slide.table.push(line.split('|').slice(1, -1).map((cell) => cell.trim()))
      else if (line.trim() && slide.notes) slide.notes += `\n${plain(line)}`
    }
    return slide
  })
}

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

/* ------------------------------------------------------------------ Writing */

/** Writes the theme's colors and name into the saved file. */
async function writeWithTheme(pres, file) {
  const zip = await JSZip.loadAsync(await pres.write({ outputType: 'nodebuffer' }))
  for (const name of Object.keys(zip.files).filter((entry) => /^ppt\/theme\/theme\d+\.xml$/.test(entry))) {
    const colors = Object.entries(THEME.colors).map(([key, value]) => `<a:${key}><a:srgbClr val="${value}"/></a:${key}>`).join('')
    const xml = await zip.file(name).async('string')
    zip.file(name, xml.replace(/<a:clrScheme name="[^"]*">.*?<\/a:clrScheme>/s, `<a:clrScheme name="${THEME.name}">${colors}</a:clrScheme>`).replace(/(<a:theme [^>]*name=")[^"]*"/, `$1${THEME.name}"`))
  }
  // Folder entries in the ZIP have stopped such files from opening through a cloud drive.
  for (const name of Object.keys(zip.files).filter((entry) => entry.endsWith('/'))) delete zip.files[name]
  writeFileSync(file, await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
}

function newDeck(title) {
  const pres = new PptxGenJS()
  pres.theme = { headFontFace: 'Cambria', bodyFontFace: 'Calibri' }
  pres.title = title
  pres.author = 'KR University'
  pres.company = 'Krueger &amp; Richard'
  return pres
}

async function buildModule(folder, code) {
  const overview = readFileSync(join(folder, '00_Overview.md'), 'utf8')
  const version = /<small>Version ([\d.]+)<\/small>/.exec(overview)[1]
  const checked = /\| Checked against \| (.+?) \|/.exec(overview)[1]
  const minutes = /\| Lesson \| (\d+) minutes \|/.exec(overview)[1]
  const slides = readSlides(readFileSync(join(folder, '01_Trainer.md'), 'utf8'))
  const pres = newDeck(`${code} ${slides[0].title}`)
  pres.layout = 'LAYOUT_WIDE'
  defineLayouts(pres, `${code} · ${slides[0].title} · Module ${version}`)
  pres.addSection({ title: 'Lesson' })
  const missing = []
  slides.forEach((spec, index) => {
    const last = index === slides.length - 1
    const masterName = index === 0 ? 'Opening' : last ? 'Closing' : spec.picture ? 'List and picture' : 'Title only'
    const slide = pres.addSlide({ masterName, sectionTitle: 'Lesson' })
    if (index === 0) drawOpening(pres, slide, spec, { code, minutes, checked: `Module ${version} · ${checked.split(' · ')[0]}` })
    else if (last) drawClosing(slide, spec)
    else {
      slide.addText(plain(spec.title), { placeholder: 'title' })
      if (spec.picture) drawPicture(slide, spec, folder, missing)
      else if (spec.table.length) drawTable(slide, spec.table)
      else if (spec.steps.length) drawSteps(slide, spec.steps)
      else drawCards(slide, spec.bullets)
    }
    if (!spec.notes) throw new Error(`${code}, slide ${index + 1}: no **Say:** line`)
    slide.addNotes(spec.notes)
  })
  await writeWithTheme(pres, join(folder, `${code}_Slides.pptx`))
  console.log(`${code}: ${slides.length} slides${missing.length ? `; pictures to add: ${missing.join(', ')}` : ''}`)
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
if (!only.length || only.includes('CERTIFICATE')) await buildCertificate()
