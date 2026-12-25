import { ArrowLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ModalHeading } from '@/ui/Modal'
import styles from './Licenses.module.css'

/** Made by scripts/licenses.mjs. */
interface LicenseList {
  items: { kind: string; name: string; version: string; license: string; source: string | null; text: number }[]
  texts: string[]
}

const GROUPS = [
  ['font', 'Fonts'],
  ['web', 'Interface'],
  ['rust', 'Windows app'],
]

/** Settings' second page: everything Lunamere is built with, and its license. */
export function Licenses({ titleId, onBack }: { titleId: string; onBack: () => void }) {
  const [list, setList] = useState<LicenseList | null>(null)
  const [failed, setFailed] = useState(false)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const back = useRef<HTMLButtonElement>(null)

  // The texts are large, so they load only when this page opens.
  useEffect(() => {
    let live = true
    import('./licenses.json').then(
      (m) => live && setList(m.default),
      () => live && setFailed(true),
    )
    return () => void (live = false)
  }, [])

  useEffect(() => back.current?.focus(), [])

  // Escape goes back a page, before the dialog hears it and closes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onBack()
    }
    window.addEventListener('keydown', onKey, { capture: true })
    return () => window.removeEventListener('keydown', onKey, { capture: true })
  }, [onBack])

  const q = query.trim().toLowerCase()
  const found = list?.items.filter((i) => `${i.name} ${i.license}`.toLowerCase().includes(q)) ?? []

  return (
    <>
      <button ref={back} className={styles.back} onClick={onBack}>
        <ArrowLeft size={16} />
        Settings
      </button>
      <ModalHeading id={titleId} kicker="Thank you to everyone who made these">
        Open-source licenses
      </ModalHeading>
      <input
        className={styles.search}
        tabIndex={0}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or license"
        aria-label="Search licenses by name or license"
        spellCheck={false}
        autoComplete="off"
      />
      <div className={styles.list}>
        {failed && <p className={styles.note}>The list couldn't be loaded. Close Settings and try again.</p>}
        {list && !found.length && <p className={styles.note}>Nothing matches "{query.trim()}".</p>}
        {GROUPS.map(([kind, label]) => {
          const items = found.filter((i) => i.kind === kind)
          if (!items.length) return null
          return (
            <section key={kind}>
              <h3 className={styles.group}>
                {label} <span>{items.length}</span>
              </h3>
              {items.map((i) => {
                const id = `${i.name}@${i.version}`
                const isOpen = open === id
                return (
                  <div key={id} className={styles.item} data-open={isOpen || undefined}>
                    <button className={styles.row} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : id)}>
                      <ChevronRight size={15} className={styles.chevron} />
                      <span className={styles.name}>
                        {i.name} <span className={styles.version}>{i.version}</span>
                      </span>
                      <span className={styles.license}>{i.license}</span>
                    </button>
                    {isOpen && (
                      <div className={styles.detail}>
                        {i.source && <p className={styles.source}>{i.source}</p>}
                        <pre className={styles.text} tabIndex={0} aria-label={`${i.name} license`}>
                          {list!.texts[i.text]}
                        </pre>
                      </div>
                    )}
                  </div>
                )
              })}
            </section>
          )
        })}
      </div>
    </>
  )
}
