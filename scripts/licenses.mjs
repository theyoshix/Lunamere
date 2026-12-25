// Collects the license of everything that ships inside Lunamere (npm packages,
// fonts, and the Rust crates in the Windows build) into
// src/features/licenses/licenses.json, for Settings > Open-source licenses.
//
//   npm run licenses     rebuild the list, after adding or updating a dependency
//   npm run lint         fails if the list no longer matches the lockfiles
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const OUT = 'src/features/licenses/licenses.json'
const TARGET = 'x86_64-pc-windows-msvc'

/** The lockfiles' dependencies, without Lunamere's own version, so a release doesn't change it. */
function fingerprint() {
  const npm = Object.entries(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages)
    .filter(([path, p]) => path && !p.dev)
    .map(([path, p]) => `${path}@${p.version}`)
  const cargo = readFileSync('src-tauri/Cargo.lock', 'utf8')
    .replaceAll('\r\n', '\n')
    .split('\n[[package]]\n')
    .filter((p) => p.includes('\nsource = '))
    .map((p) => p.trim())
  return createHash('sha256').update([...npm, ...cargo].join('\n')).digest('hex').slice(0, 16)
}

if (process.argv.includes('--check')) {
  const saved = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).lock : null
  if (saved !== fingerprint()) {
    console.error('The open-source licenses are out of date. Run: npm run licenses')
    process.exit(1)
  }
  console.log('The open-source licenses match the lockfiles.')
  process.exit(0)
}

/** A package's license and notice files, joined. */
function textIn(dir) {
  const files = readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && /^(un)?(licen[sc]e|copying|copyright|notice)/i.test(f.name) && !/\.(rs|js|json|toml|spdx)$/i.test(f.name))
    .map((f) => f.name)
    .sort()
  return files.map((f) => readFileSync(join(dir, f), 'utf8').replaceAll('\r\n', '\n').trim()).join('\n\n----------\n\n')
}
const site = (url) => (url ? url.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/\.git$/, '') : null)

const items = []

for (const [path, p] of Object.entries(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages)) {
  if (!path || p.dev) continue
  const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'))
  if (pkg.name.startsWith('@types/') || pkg.name === 'csstype') continue // types only: nothing of it ships
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url
  items.push({
    kind: pkg.name.startsWith('@fontsource/') ? 'font' : 'web',
    // '@fontsource/chakra-petch' is Chakra Petch.
    name: pkg.name.startsWith('@fontsource/')
      ? pkg.name.slice(12).replace(/(^|-)(\w)/g, (_, dash, c) => (dash && ' ') + c.toUpperCase())
      : pkg.name,
    version: pkg.version,
    license: pkg.license,
    source: site(repo ?? pkg.homepage),
    text: textIn(path),
  })
}

const cargo = (...args) =>
  execFileSync('cargo', [...args, '--manifest-path', 'src-tauri/Cargo.toml', '--locked'], { encoding: 'utf8', maxBuffer: 1 << 28 })
// `normal` edges only: build scripts and tests don't ship.
const shipped = new Set(
  cargo('tree', '-e', 'normal', '--target', TARGET, '--prefix', 'none', '-f', '{p}')
    .split('\n')
    .map((l) => l.trim().split(' '))
    .filter((p) => p.length > 1)
    .map(([name, version]) => `${name}@${version.slice(1)}`),
)
for (const c of JSON.parse(cargo('metadata', '--format-version', '1', '--filter-platform', TARGET)).packages) {
  if (!c.source || !shipped.has(`${c.name}@${c.version}`)) continue
  items.push({
    kind: 'rust',
    name: c.name,
    version: c.version,
    license: c.license?.replaceAll('/', ' OR ').replace(/\s+/g, ' ') ?? 'See text',
    source: site(c.repository) ?? `https://crates.io/crates/${c.name}`,
    authors: c.authors.map((a) => a.replace(/\s*<.*>/, '')).join(', '),
    text: textIn(dirname(c.manifest_path)),
  })
}

// Two things that ship without being packages of their own.
const sysroot = execFileSync('rustc', ['--print', 'sysroot'], { encoding: 'utf8' }).trim()
items.push({
  kind: 'rust',
  name: 'Rust standard library',
  version: execFileSync('rustc', ['--version'], { encoding: 'utf8' }).split(' ')[1],
  license: 'Apache-2.0 OR MIT',
  source: 'https://github.com/rust-lang/rust',
  text: readFileSync(join(sysroot, 'share/doc/rust/COPYRIGHT-library.html'), 'utf8')
    .replace(/<head>[\s\S]*?<\/head>|<h2>Table of Contents<\/h2>\s*<ul>[\s\S]*?<\/ul>/g, '')
    .replace(/<[a-z/!][^>]*>/gi, '')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/[ \t\r]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim(),
})
items.push({
  kind: 'rust',
  name: 'Microsoft WebView2 loader',
  version: '',
  license: 'BSD-3-Clause',
  source: 'https://www.nuget.org/packages/Microsoft.Web.WebView2',
  text: readFileSync('scripts/webview2-loader-license.txt', 'utf8').replaceAll('\r\n', '\n').trim(),
})

// Some packages name a license but leave out its file. Often another package
// from the same project has it.
const without = items.filter((i) => !i.text)
const project = (i) => i.source?.toLowerCase().replace(/\/tree\/.*$/, '')
for (const i of without) {
  i.text = items.find((o) => o.text && !without.includes(o) && o.license === i.license && project(o) === project(i))?.text ?? ''
}
// Otherwise they get its standard text, with their own authors.
const missing = items.filter((i) => !i.text)
const standard = (test) => items.find((i) => i.text && test(i))?.text
const mit = `Permission is hereby granted${standard((i) => i.license === 'MIT' && i.text.includes('Permission is hereby granted')).split('Permission is hereby granted')[1]}`
const apache = items.map((i) => i.text.match(/ *Apache License\n[\s\S]*?END OF TERMS AND CONDITIONS/)?.[0]).find(Boolean)
const mpl = items.map((i) => i.text.match(/Mozilla Public License Version 2\.0[\s\S]*/i)?.[0]).find(Boolean)
for (const i of missing) {
  const who = `Copyright (c) ${i.authors || `the ${i.name} authors`}`
  if (/\bMIT\b/.test(i.license)) i.text = `MIT License\n\n${who}\n\n${mit}`
  else if (/Apache-2\.0/.test(i.license)) i.text = `${who}\n\n${apache}`
  else if (/MPL-2\.0/.test(i.license) && mpl) i.text = `${who}\n\n${mpl}`
}
const bare = items.filter((i) => !i.text)
if (bare.length) {
  console.error(`No license text for: ${bare.map((i) => `${i.name} (${i.license})`).join(', ')}`)
  process.exit(1)
}

// The same text is stored once.
const texts = []
const index = new Map()
const ref = (text) => {
  if (!index.has(text)) index.set(text, texts.push(text) - 1)
  return index.get(text)
}
const order = { font: 0, web: 1, rust: 2 }
items.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en'))
const list = items.map(({ kind, name, version, license, source, text }) => ({ kind, name, version, license, source, text: ref(text) }))
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, `${JSON.stringify({ lock: fingerprint(), items: list, texts }, null, 1)}\n`)
console.log(`${list.length} packages, ${texts.length} texts; ${without.length - missing.length} from a sibling package; standard text used for ${missing.length}: ${missing.map((i) => `${i.name} (${i.license})`).join(', ')}`)
