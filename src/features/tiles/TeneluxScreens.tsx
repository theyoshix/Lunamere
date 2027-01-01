// Tenelux's see-through screens: code on one, a spreadsheet on the
// other, hanging between you and Lunaris. She reads them from her side, so
// from yours everything on them is mirrored.
//
// The code retypes itself line by line and the sheet's cells fill in turn,
// all in CSS: it pauses with the hidden window and, under reduced motion,
// settles on the finished screens (theme/base.css).
import type { CSSProperties } from 'react'
import styles from './TeneluxScreens.module.css'

/** Text and its colour: keyword, name, string, comment, or plain. */
type Token = [text: string, kind?: 'key' | 'name' | 'string' | 'note']

const CODE: Token[][] = [
  [['async fn ', 'key'], ['night_shift', 'name'], ['(&self) {']],
  [['  let ', 'key'], ['sky = '], ['Window', 'name'], ['::look_out();']],
  [['  while ', 'key'], ['sky.'], ['is_dark', 'name'], ['() {']],
  [['    let ', 'key'], ['idea = self.'], ['think', 'name'], ['().'], ['await', 'key'], [';']],
  [['    self.'], ['write', 'name'], ['(idea, '], ['"tenelux.rs"', 'string'], [')?;']],
  [['  }']],
  [['  // one more, then bed', 'note']],
  [['  self.'], ['night_shift', 'name'], ['().'], ['await', 'key']],
  [['}']],
]

const SHEET = [
  ['Night', 'Lines', 'Bugs', 'Naps'],
  ['Mon', '412', '7', '3'],
  ['Tue', '388', '4', '5'],
  ['Wed', '640', '12', '1'],
  ['Thu', '291', '2', '6'],
  ['Fri', '777', '9', '2'],
  ['Σ', '2508', '34', '17'],
]

const at = (i: number) => ({ '--i': i }) as CSSProperties

export function TeneluxScreens() {
  return (
    <div className={styles.screens} aria-hidden>
      <div className={styles.pane} data-pane="code">
        <div className={styles.bar}>
          <i />
          <span>tenelux.rs</span>
        </div>
        <div className={styles.code}>
          {CODE.map((line, i) => (
            <div key={i} className={styles.line} style={at(i)}>
              {line.map(([text, kind], j) => (
                <span key={j} data-kind={kind}>
                  {text}
                </span>
              ))}
            </div>
          ))}
          <b className={styles.caret} />
        </div>
      </div>
      <div className={styles.pane} data-pane="sheet">
        <div className={styles.bar}>
          <i />
          <span>nights.xlsx</span>
        </div>
        <div className={styles.sheet}>
          {SHEET.flatMap((row, r) =>
            row.map((cell, c) => (
              <span key={`${r}-${c}`} data-edge={r === 0 || c === 0 || undefined} data-sum={r === SHEET.length - 1 || undefined}>
                <em style={at(r * 4 + c)}>{cell}</em>
              </span>
            )),
          )}
          <b className={styles.selected} />
        </div>
      </div>
    </div>
  )
}
