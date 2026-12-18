// An app's folders in AppData, with sizes: shown before deleting anything,
// so you see exactly what goes. The folder holding things you made is flagged.
import { AlertTriangle, Folder } from 'lucide-react'
import type { DataFolder } from '@/lib/native'
import { formatBytes } from '@/lib/format'
import styles from './DataFolders.module.css'

export function DataFolders({ folders }: { folders: DataFolder[] }) {
  return (
    <ul className={styles.list}>
      {folders.map((f) => (
        <li key={f.path} className={styles.folder} data-content={f.hasContent || undefined}>
          {f.hasContent ? <AlertTriangle size={15} className={styles.icon} /> : <Folder size={15} className={styles.icon} />}
          <span className={styles.text}>
            <span className={styles.label}>{f.label}</span>
            <span className={styles.path} data-tip={f.path}>
              {shortPath(f.path)}
            </span>
          </span>
          <span className={styles.size}>{formatBytes(f.bytes)}</span>
        </li>
      ))}
    </ul>
  )
}

/** C:\Users\you\AppData\Roaming\x → AppData\Roaming\x: the part that tells them apart. */
function shortPath(path: string) {
  const at = path.toLowerCase().indexOf('\\appdata\\')
  return at >= 0 ? path.slice(at + 1) : path
}

export const total = (folders: DataFolder[]) => folders.reduce((n, f) => n + f.bytes, 0)
