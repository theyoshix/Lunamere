// What an app keeps on this PC, and three ways to shrink it:
//   Cache      WebView2's caches. Safe any time the app is closed; it
//              rebuilds what it needs.
//   Data       its settings and everything else (to the Recycle Bin), as
//              uninstalling with "Also delete its data" would. Two clicks.
//   Old data   folders left by earlier versions under old identifiers. Two
//              clicks when one holds things you made, and not at all while the
//              app it replaced is still installed.
// Nothing can be cleared while the app is open.
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Brush, Check, History, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { clearCache, dataReport, deleteData, type DataReport } from '@/lib/native'
import { describe } from '@/lib/errors'
import { formatBytes } from '@/lib/format'
import { appKicker, Modal, ModalHeading } from '@/ui/Modal'
import { useHeldRoom } from '@/features/ambient/ambient'
import settings from '@/features/settings/Settings.module.css'
import { closeStorage, usePendingStorage } from './actions'
import { DataFolders, total } from './DataFolders'
import { useAppStatus } from './status'
import confirm from './UninstallConfirm.module.css'
import styles from './StorageDialog.module.css'

type Action = 'cache' | 'data' | 'legacy'

export function StorageDialog() {
  const app = usePendingStorage()
  useHeldRoom(app)
  const status = useAppStatus(app?.id ?? '')
  const [report, setReport] = useState<DataReport | null>(null)
  const [working, setWorking] = useState<Action | null>(null)
  /** The delete that's been clicked once and is waiting for its second click. */
  const [armed, setArmed] = useState<Action | null>(null)
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(() => {
    if (!app) return
    dataReport(app.id).then(setReport, (e) => setResult({ ok: false, text: describe(e).message }))
  }, [app])

  useEffect(() => {
    setReport(null)
    setArmed(null)
    setResult(null)
    load()
  }, [load])

  // The app opening or closing changes what can be cleared.
  useEffect(() => {
    if (app) load()
  }, [status.kind, app, load])

  if (!app) return <Modal open={false} labelledBy="storage-title">{null}</Modal>

  const current = report?.folders.filter((f) => !f.legacy) ?? []
  const legacy = report?.folders.filter((f) => f.legacy) ?? []
  const legacyInUse = report?.legacyInUse ?? null
  const legacyContent = legacy.some((f) => f.hasContent)
  const cache = current.reduce((n, f) => n + f.cacheBytes, 0)
  const installed = status.kind !== 'notInstalled' && status.kind !== 'installing'
  const locked = report?.running || working !== null || status.kind === 'installing' || status.kind === 'updating' || status.kind === 'uninstalling'

  const run = async (action: Action) => {
    setWorking(action)
    setResult(null)
    setArmed(null)
    try {
      const freed = action === 'cache' ? await clearCache(app.id) : await deleteData(app.id, action === 'legacy')
      setResult({
        ok: true,
        text: action === 'cache' ? `Freed ${formatBytes(freed)}.` : `Freed ${formatBytes(freed)}. Anything kept is in the Recycle Bin.`,
      })
    } catch (e) {
      setResult({ ok: false, text: describe(e).message })
    }
    setWorking(null)
    load()
  }

  return (
    <Modal open onClose={closeStorage} labelledBy="storage-title" wide accent={app.accent}>
      <div>
        <button className={settings.dismiss} data-tip="Close" aria-label="Close" onClick={closeStorage}>
          <X size={18} />
        </button>
        <ModalHeading id="storage-title" kicker={appKicker(app, 'Storage')}>
          {app.name} on this PC
        </ModalHeading>
        <p className={settings.lead}>
          {report
            ? report.folders.length
              ? `${formatBytes(total(report.folders))} of data, outside its install folder.`
              : `${app.name} has no data on this PC.`
            : 'Measuring…'}
        </p>

        {report?.running && (
          <p className={styles.notice}>
            <AlertTriangle size={15} />
            {app.name} is open. Close it to clear anything: it's using this data.
          </p>
        )}

        <AnimatePresence>
          {result && (
            <motion.p
              key={result.text}
              className={styles.result}
              data-ok={result.ok || undefined}
              role="status"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
            >
              {result.ok ? <Check size={15} /> : <AlertTriangle size={15} />}
              {result.text}
            </motion.p>
          )}
        </AnimatePresence>

        {cache > 0 && (
          <section className={styles.row}>
            <div>
              <h3 className={settings.section}>Cache</h3>
              <p className={styles.explain}>
                Copies of things {app.name} has loaded before, kept by its browser engine. Safe to clear: it rebuilds
                what it needs, and nothing of yours is in it.
              </p>
            </div>
            <span className={styles.big}>{formatBytes(cache)}</span>
            <button className={confirm.button} disabled={locked} onClick={() => void run('cache')}>
              <Brush size={15} />
              {working === 'cache' ? 'Clearing…' : 'Clear cache'}
            </button>
          </section>
        )}

        {current.length > 0 && (
          <section className={styles.block}>
            <div className={styles.row}>
              <div>
                <h3 className={settings.section}>{installed ? 'Its data' : 'Left after uninstalling'}</h3>
                <p className={styles.explain}>
                  {installed
                    ? `Deleting this resets ${app.name} to how it was when first installed.`
                    : `${app.name} isn't installed, but kept this in case you reinstall it.`}
                </p>
              </div>
              <span className={styles.big}>{formatBytes(total(current))}</span>
              <button
                className={`${confirm.button} ${armed === 'data' ? confirm.danger : ''}`}
                disabled={locked}
                onClick={() => (armed === 'data' ? void run('data') : setArmed('data'))}
                onBlur={() => setArmed(null)}
              >
                <Trash2 size={15} />
                {working === 'data' ? 'Deleting…' : armed === 'data' ? 'Click again to delete' : 'Delete data'}
              </button>
            </div>
            <DataFolders folders={current} />
            {current.some((f) => f.hasContent) && (
              <p className={confirm.warning}>
                {app.dataWarning ?? `One of these holds things you made in ${app.name} and haven't saved as files.`} Deleting
                moves them to the Recycle Bin.
              </p>
            )}
          </section>
        )}

        {legacy.length > 0 && (
          <section className={styles.block}>
            <div className={styles.row}>
              <div>
                <h3 className={settings.section}>From earlier versions</h3>
                <p className={styles.explain}>
                  {legacyInUse
                    ? `${legacyInUse} is still on this PC and uses these. Uninstall it in Windows Settings > Apps first.`
                    : `Left by older versions of ${app.name} under names it no longer uses. Nothing reads these any more.`}
                </p>
              </div>
              <span className={styles.big}>{formatBytes(total(legacy))}</span>
              <button
                className={`${confirm.button} ${armed === 'legacy' ? confirm.danger : ''}`}
                disabled={locked || legacyInUse !== null}
                onClick={() => (legacyContent && armed !== 'legacy' ? setArmed('legacy') : void run('legacy'))}
                onBlur={() => setArmed(null)}
              >
                <History size={15} />
                {working === 'legacy' ? 'Cleaning up…' : armed === 'legacy' ? 'Click again to delete' : 'Clean up'}
              </button>
            </div>
            <DataFolders folders={legacy} />
            {legacyContent && !legacyInUse && (
              <p className={confirm.warning}>
                One of these holds things you made and may not have saved as files. {app.name} doesn't bring them over.
                Cleaning up moves them to the Recycle Bin.
              </p>
            )}
          </section>
        )}
      </div>
    </Modal>
  )
}
