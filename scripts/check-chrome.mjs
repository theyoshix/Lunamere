// Fails when code reaches for native browser chrome the hub replaces:
// native tooltips (title=), <select> popups, native pickers and dialogs.
// Run: npm run lint
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const RULES = [
  [/\stitle=[{"']/, 'native tooltip: use data-tip="…"'],
  [/<select\b/, 'native <select> popup: use a custom picker'],
  [/<datalist\b/, 'native <datalist> popup'],
  [/type=["'](date|time|datetime-local|month|week|color)["']/, 'native picker input'],
  [/\b(window\.)?(alert|confirm|prompt)\(/, 'native dialog: use <Modal>'],
]

const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p)
    else if (/\.(tsx?|jsx?)$/.test(name)) files.push(p)
  }
}
walk('src')

let failures = 0
for (const file of files) {
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      for (const [pattern, why] of RULES) {
        if (pattern.test(line)) {
          console.error(`${file}:${i + 1}  ${why}\n    ${line.trim()}`)
          failures++
        }
      }
    })
}
if (failures) {
  console.error(`\n${failures} use(s) of native chrome.`)
  process.exit(1)
}
console.log(`No native chrome in ${files.length} files.`)
