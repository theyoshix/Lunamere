// Before anything downloads: which version, how big, and where it goes.
// The folder is a library (D:\Games); the app gets its own subfolder in it,
// and the hub remembers the library for next time, as game launchers do.
// Choosing a folder uses Windows' own picker, on purpose.
import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, Download, FolderOpen, HardDrive, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { installPlan, pickLibrary, type InstallPlan } from '@/lib/native'
import { describe } from '@/lib/errors'
import { formatBytes } from '@/lib/format'
import { appKicker, Modal, ModalHeading } from '@/ui/Modal'
import { useHeldRoom } from '@/features/ambient/ambient'
import { Toggle } from '@/ui/Toggle'
import settings from '@/features/settings/Settings.module.css'
import { cancelInstallDialog, confirmInstall, usePendingInstall } from './actions'
import confirm from './UninstallConfirm.module.css'
import styles from './InstallDialog.module.css'

/** Where to try: the saved library, Windows' default, or a folder you picked. */
type Choice = { kind: 'saved' } | { kind: 'default' } | { kind: 'folder'; path: string }

type Plan = { state: 'loading' } | { state: 'ready'; plan: InstallPlan } | { state: 'failed'; message: string }

export function InstallDialog() {
  const app = usePendingInstall()
  useHeldRoom(app)
  const [choice, setChoice] = useState<Choice>({ kind: 'saved' })
  const [plan, setPlan] = useState<Plan>({ state: 'loading' })
  const [shortcuts, setShortcuts] = useState(true)
  const [attempt, setAttempt] = useState(0)

  // A fresh dialog starts from the saved library.
  useEffect(() => {
    setChoice({ kind: 'saved' })
    setShortcuts(true)
    setPlan({ state: 'loading' })
  }, [app])

  useEffect(() => {
    if (!app) return
    let live = true
    setPlan((p) => (p.state === 'ready' ? p : { state: 'loading' }))
    installPlan(app.id, choice.kind === 'folder' ? choice.path : undefined, choice.kind === 'default').then(
      (plan) => live && setPlan({ state: 'ready', plan }),
      (e) => live && setPlan({ state: 'failed', message: describe(e).message }),
    )
    return () => {
      live = false
    }
  }, [app, choice, attempt])

  const ready = plan.state === 'ready' ? plan.plan : null
  const tooBig = ready && ready.freeBytes !== null && ready.downloadBytes !== null && ready.freeBytes < ready.downloadBytes * 3
  const problem = ready?.problem ?? (tooBig ? `There isn't enough free space there.` : null)

  const change = async () => {
    const picked = await pickLibrary(ready?.library)
    if (picked) setChoice({ kind: 'folder', path: picked })
  }

  return (
    <Modal open={app !== null} onClose={cancelInstallDialog} labelledBy="install-title" accent={app?.accent}>
      {app && (
        <div>
          <ModalHeading id="install-title" kicker={appKicker(app, 'Install')}>
            {app.name}
          </ModalHeading>

          <div className={styles.facts} aria-busy={plan.state === 'loading' || undefined}>
            <Fact label="Version" value={ready ? ready.version : null} />
            <Fact label="Download" value={ready ? (ready.downloadBytes ? formatBytes(ready.downloadBytes) : 'Unknown') : null} />
          </div>

          {plan.state === 'failed' ? (
            <p className={styles.problem} role="alert">
              <AlertTriangle size={16} />
              <span>
                {plan.message}{' '}
                <button className={styles.link} onClick={() => setAttempt((n) => n + 1)}>
                  Try again
                </button>
              </span>
            </p>
          ) : (
            <>
              <h3 className={settings.section}>Install to</h3>
              <div className={styles.folder} data-problem={problem ? true : undefined}>
                <FolderOpen size={18} className={styles.folderIcon} />
                <span className={styles.path} data-tip={ready?.target}>
                  {ready ? <Path target={ready.target} /> : <span className={styles.skeleton} />}
                </span>
                <button className={confirm.button} onClick={() => void change()} disabled={!ready}>
                  Change…
                </button>
              </div>
              <div className={styles.under}>
                <AnimatePresence mode="wait" initial={false}>
                  {problem ? (
                    <motion.p key="problem" className={styles.problem} role="alert" {...fade}>
                      <AlertTriangle size={15} />
                      {problem}
                    </motion.p>
                  ) : ready ? (
                    <motion.p key={ready.library} className={styles.space} {...fade}>
                      <HardDrive size={14} />
                      {ready.freeBytes !== null ? `${formatBytes(ready.freeBytes)} free there` : 'Free space unknown'}
                    </motion.p>
                  ) : null}
                </AnimatePresence>
                {ready && !ready.isDefault && (
                  <button className={styles.link} onClick={() => setChoice({ kind: 'default' })}>
                    <RotateCcw size={13} />
                    Use the default
                  </button>
                )}
              </div>
              <p className={styles.note}>
                {app.hubUpdates ? 'Its updates come through Lunamere, and install here too.' : 'Its own updates install here too.'}
              </p>

              <Toggle
                label="Shortcuts"
                description={shortcuts ? 'On the desktop and in the Start menu' : 'None: open it from here, or find it in its folder'}
                checked={shortcuts}
                onChange={setShortcuts}
              />
            </>
          )}

          <div className={`${confirm.actions} ${styles.actions}`}>
            <button className={confirm.button} onClick={cancelInstallDialog}>
              Not now
            </button>
            <button
              className={`${confirm.button} ${confirm.primary} ${styles.go}`}
              disabled={!ready || problem !== null}
              autoFocus
              onClick={() => ready && void confirmInstall(ready.library, shortcuts)}
            >
              <Download size={15} />
              Install
            </button>
          </div>
        </div>
      )}
    </Modal>
  )
}

const fade = {
  initial: { opacity: 0, y: -3 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: 3 },
  transition: { duration: 0.15 },
}

function Fact({ label, value }: { label: string; value: string | null }) {
  return (
    <div className={styles.fact}>
      <span className={styles.factLabel}>{label}</span>
      <span className={styles.factValue}>{value ?? <span className={styles.skeleton} />}</span>
    </div>
  )
}

/** The library dimmed, the app's own folder bright: it's the part that's new. */
function Path({ target }: { target: string }) {
  const cut = target.lastIndexOf('\\')
  return (
    <bdi dir="ltr">
      <span className={styles.pathLibrary}>{target.slice(0, cut + 1)}</span>
      <span className={styles.pathApp}>{target.slice(cut + 1)}</span>
    </bdi>
  )
}
