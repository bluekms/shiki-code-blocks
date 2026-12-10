#!/usr/bin/env node
// Replaces source code blocks (<pre data-lang> / <script type="text/plain" data-lang>)
// in an HTML file with Shiki output, and inlines the CSS and copy script.
// The result is a single HTML file with no external references.
import { readFile, writeFile } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { codeToHtml, bundledLanguages } from 'shiki'
import { transformerNotationDiff, transformerNotationHighlight } from '@shikijs/transformers'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const EXT_LANG = {
  cs: 'csharp', md: 'markdown', csv: 'csv', tsv: 'tsv', js: 'javascript', mjs: 'javascript',
  ts: 'typescript', py: 'python', ps1: 'powershell', sh: 'bash', json: 'json', xml: 'xml',
  yml: 'yaml', yaml: 'yaml', sql: 'sql', html: 'html', css: 'css', proto: 'proto', diff: 'diff',
}

function usage() {
  console.error(`usage: node highlight.mjs <input.html> [-o <output.html>] [--theme <name>] [--strict]

  -o, --output   write here instead of overwriting the input
  --theme        Shiki theme (default: light-plus, the VS Code light theme)
  --no-font      do not embed JetBrains Mono (about 28 KB); fall back to installed fonts
  --strict       exit 1 if the result still loads an external resource`)
  process.exit(2)
}

function parseArgs(argv) {
  const a = { input: null, output: null, theme: 'light-plus', strict: false, font: true }
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i]
    if (v === '-o' || v === '--output') a.output = argv[++i]
    else if (v === '--theme') a.theme = argv[++i]
    else if (v === '--strict') a.strict = true
    else if (v === '--no-font') a.font = false
    else if (v.startsWith('-')) usage()
    else if (!a.input) a.input = v
    else usage()
  }
  if (!a.input) usage()
  a.output ??= a.input
  return a
}

const ENT = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ' }
const unescapeHtml = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== '#') return ENT[e.toLowerCase()] ?? m
  const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
  return String.fromCodePoint(cp)
})
const escapeHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function parseAttrs(s) {
  const out = {}
  for (const m of s.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
    out[m[1].toLowerCase()] = unescapeHtml(m[2] ?? m[3] ?? m[4] ?? '')
  }
  return out
}

// "3-5,8" -> Set{3,4,5,8}
function parseRanges(s) {
  const set = new Set()
  for (const part of (s ?? '').split(',')) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(part)
    if (!m) continue
    const a = +m[1], b = +(m[2] ?? m[1])
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) set.add(i)
  }
  return set
}

// Unified diff body -> [{type: 'add'|'del'|'ctx'|'hunk', text, ln}]
function parseUnified(src, start) {
  const hasHunk = /^@@ -\d+/m.test(src)
  const out = []
  let o = start, n = start, inHunk = !hasHunk
  for (const raw of src.split('\n')) {
    if (raw.startsWith('diff --git ')) { inHunk = false; continue }
    const m = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw)
    if (m) { o = +m[1]; n = +m[2]; inHunk = true; out.push({ type: 'hunk', text: raw }); continue }
    if (!inHunk) continue // file headers (index, ---, +++, mode lines)
    if (raw.startsWith('\\ No newline')) continue
    const c = raw[0], text = raw.slice(1)
    if (c === '+') out.push({ type: 'add', text, ln: n++ })
    else if (c === '-') out.push({ type: 'del', text, ln: o++ })
    else { out.push({ type: 'ctx', text, ln: n }); n++; o++ }
  }
  return out
}

const classList = el => [].concat(el.properties.class ?? []).join(' ').split(/\s+/).filter(Boolean)

async function renderBlock(tag, attrs, inner, ctx) {
  let code
  let start = parseInt(attrs['data-start'] ?? '1', 10) || 1
  let lang = attrs['data-lang'] || ''
  let title = attrs['data-title'] ?? ''

  if (attrs['data-src']) {
    const file = path.resolve(ctx.baseDir, attrs['data-src'])
    let lines = (await readFile(file, 'utf8')).replace(/^﻿/, '').replace(/\r\n/g, '\n').split('\n')
    if (lines.at(-1) === '') lines.pop()
    const m = /^(\d+)\s*-\s*(\d+)$/.exec(attrs['data-lines'] ?? '')
    if (m) { lines = lines.slice(+m[1] - 1, +m[2]); if (!attrs['data-start']) start = +m[1] }
    code = lines.join('\n')
    lang ||= EXT_LANG[path.extname(file).slice(1).toLowerCase()] ?? ''
    title ||= path.basename(file)
  } else {
    code = inner.replace(/\r\n/g, '\n')
    if (tag === 'pre') {
      code = code.replace(/^\s*<code\b[^>]*>/i, '').replace(/<\/code>\s*$/i, '')
      code = unescapeHtml(code)
    }
    code = code.replace(/^\n/, '').replace(/\s+$/, '')
  }

  if (!lang) lang = 'text'
  if (lang !== 'text' && !(lang in bundledLanguages)) {
    ctx.warnings.push(`unknown language "${lang}", rendered as plain text`)
    lang = 'text'
  }

  const unified = 'data-diff' in attrs
  const meta = unified ? parseUnified(code, start) : null
  if (unified) code = meta.map(l => (l.type === 'hunk' ? '' : l.text)).join('\n')

  const add = parseRanges(attrs['data-add'])
  const del = parseRanges(attrs['data-del'])
  const hl = parseRanges(attrs['data-hl'])
  const noNum = 'data-nonum' in attrs
  let maxLn = start

  const lineTransformer = {
    name: 'scb-lines',
    code(node) {
      // Lines become blocks in CSS, so the newline text nodes between them must go.
      node.children = node.children.filter(c => c.type === 'element')
      node.children.forEach((el, i) => {
        const m = meta?.[i]
        if (m?.type === 'hunk') {
          this.addClassToHast(el, 'scb-hunk')
          el.children = [{ type: 'text', value: m.text }]
          return
        }
        const ln = m ? m.ln : start + i
        maxLn = Math.max(maxLn, ln)
        el.properties['data-ln'] = String(ln)
        if (m?.type === 'add' || add.has(ln)) this.addClassToHast(el, ['diff', 'add'])
        if (m?.type === 'del' || del.has(ln)) this.addClassToHast(el, ['diff', 'remove'])
        if (hl.has(ln)) this.addClassToHast(el, 'highlighted')
        if (el.children.length === 0) el.children = [{ type: 'text', value: '' }]
      })
      const has = c => node.children.some(el => classList(el).includes(c))
      ctx.blockFlags = { diff: has('diff'), hl: has('highlighted') }
    },
  }

  const transformers = unified ? [lineTransformer]
    : [transformerNotationDiff(), transformerNotationHighlight(), lineTransformer]
  const html = await codeToHtml(code, { lang, theme: ctx.theme, transformers })

  const cls = ['scb']
  if (noNum) cls.push('scb-nonum')
  if (ctx.blockFlags.diff) cls.push('scb-has-diff')
  const id = attrs.id ? ` id="${escapeHtml(attrs.id)}"` : ''
  const head = `<figcaption class="scb-head">`
    + `<span class="scb-title">${escapeHtml(title)}</span>`
    + `<span class="scb-lang">${escapeHtml(lang)}</span>`
    + `<button type="button" class="scb-copy">${ctx.label}</button></figcaption>`
  return `<figure class="${cls.join(' ')}"${id} data-scb-lang="${escapeHtml(lang)}" style="--scb-w:${String(maxLn).length}ch">${head}${html}</figure>`
}

function inject(html, tagName, id, body) {
  const block = `<${tagName} id="${id}">\n${body.trim()}\n</${tagName}>`
  const existing = new RegExp(`<${tagName} id="${id}">[\\s\\S]*?</${tagName}>`)
  if (existing.test(html)) return html.replace(existing, () => block)
  const anchor = tagName === 'style' ? /<\/head>/i : /<\/body>/i
  if (anchor.test(html)) return html.replace(anchor, m => `${block}\n${m}`)
  return tagName === 'style' ? `${block}\n${html}` : `${html}\n${block}\n`
}

// JetBrains Mono (SIL OFL 1.1), Latin subset, embedded as a data URI so the file stays offline.
// Hangul and other scripts fall through to the next font in the stack.
function fontFace() {
  const file = path.join(ROOT, 'node_modules', '@fontsource', 'jetbrains-mono', 'files', 'jetbrains-mono-latin-400-normal.woff2')
  if (!existsSync(file)) return ''
  const b64 = readFileSync(file).toString('base64')
  return `@font-face { font-family: "JetBrains Mono"; font-style: normal; font-weight: 100 900; font-display: block; src: url(data:font/woff2;base64,${b64}) format("woff2"); }`
}

// References that make a browser fetch something. Plain <a href> links are fine.
function findExternalRefs(html) {
  const body = html
    .replace(/<figure class="scb[\s\S]*?<\/figure>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
  const pats = [
    /<(?:script|img|iframe|audio|video|source|embed|track)\b[^>]*?\bsrc\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]+/gi,
    /<link\b[^>]*?\bhref\s*=\s*["']?\s*(?:https?:)?\/\/[^\s"'>]+/gi,
    /url\(\s*["']?\s*(?:https?:)?\/\/[^\s"')]+/gi,
    /@import\s+["']\s*(?:https?:)?\/\/[^\s"']+/gi,
  ]
  return pats.flatMap(p => body.match(p) ?? [])
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const inputPath = path.resolve(args.input)
  let html = (await readFile(inputPath, 'utf8')).replace(/^﻿/, '')
  const ko = /<html\b[^>]*\blang\s*=\s*["']?ko/i.test(html)
  const ctx = {
    baseDir: path.dirname(inputPath),
    theme: args.theme,
    warnings: [],
    label: ko ? '복사' : 'Copy',
    blockFlags: {},
  }

  const re = /<(pre|script)\b([^>]*\bdata-(?:lang|src)\b[^>]*)>([\s\S]*?)<\/\1\s*>/gi
  const matches = [...html.matchAll(re)]
  const rendered = []
  for (const m of matches) rendered.push(await renderBlock(m[1].toLowerCase(), parseAttrs(m[2]), m[3], ctx))
  let i = 0
  html = html.replace(re, () => rendered[i++])

  if (matches.length > 0 || html.includes('<figure class="scb')) {
    let css = await readFile(path.join(ROOT, 'assets', 'code.css'), 'utf8')
    css = css.replace('/*@font*/', () => (args.font ? fontFace() : ''))
    html = inject(html, 'style', 'scb-style', css)
    html = inject(html, 'script', 'scb-script', await readFile(path.join(ROOT, 'assets', 'copy.js'), 'utf8'))
  }

  await writeFile(path.resolve(args.output), html, 'utf8') // no BOM
  const refs = findExternalRefs(html)
  for (const w of ctx.warnings) console.error(`warn: ${w}`)
  for (const r of refs) console.error(`external reference: ${r}`)
  console.log(`${matches.length} block(s) highlighted -> ${path.resolve(args.output)}`
    + (refs.length ? ` (${refs.length} external reference(s) remain)` : ' (no external references)'))
  if (refs.length && args.strict) process.exit(1)
}

main().catch(e => { console.error(e.stack ?? String(e)); process.exit(1) })
