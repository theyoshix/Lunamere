// Menus: the right-click menu in the hub and the tray menu share this panel.
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import { AnimatePresence, motion } from 'motion/react'
import styles from './Menu.module.css'

export type MenuItem =
  | {
      label: string
      onSelect?: () => void
      icon?: ReactNode
      hint?: string
      disabled?: boolean
      danger?: boolean
    }
  | 'separator'

/** What a menu is about: its colour (an app's accent; the hub's when omitted) and a heading. */
export interface MenuLook {
  accent?: string
  heading?: ReactNode
}

/** The menu's contents, with arrow-key, Home/End and Enter handling. */
export function MenuPanel({
  items,
  onDone,
  autoFocus = true,
  accent,
  heading,
}: { items: MenuItem[]; onDone?: () => void; autoFocus?: boolean } & MenuLook) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (autoFocus) ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }, [autoFocus, items])

  const onKeyDown = (e: React.KeyboardEvent) => {
    const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])]
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const go = (n: number) => buttons[(n + buttons.length) % buttons.length]?.focus()
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(buttons.length - 1)
    else return
    e.preventDefault()
  }

  return (
    <div
      ref={ref}
      role="menu"
      className={styles.panel}
      style={{ ['--tile-accent' as string]: accent ?? 'var(--hub-accent)' } as CSSProperties}
      onKeyDown={onKeyDown}
    >
      {heading && (
        <div className={styles.heading} aria-hidden>
          {heading}
        </div>
      )}
      {items.map((item, i) =>
        item === 'separator' ? (
          <div key={i} role="separator" className={styles.separator} />
        ) : (
          <button
            key={i}
            role="menuitem"
            className={styles.item}
            data-danger={item.danger || undefined}
            disabled={item.disabled}
            onClick={() => {
              onDone?.()
              item.onSelect?.()
            }}
          >
            <span className={styles.icon}>{item.icon}</span>
            <span className={styles.label}>{item.label}</span>
            {item.hint && <span className={styles.hint}>{item.hint}</span>}
          </button>
        ),
      )}
    </div>
  )
}

type Open = (e: ReactMouseEvent | MouseEvent, items: MenuItem[], look?: MenuLook & { onClose?: () => void }) => void
const MenuContext = createContext<Open>(() => {})

/** Opens the right-click menu: `onContextMenu={(e) => openMenu(e, items)}`. */
export const useContextMenu = () => useContext(MenuContext)

export function ContextMenuProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[]; look?: Parameters<Open>[2] } | null>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const close = useCallback(() => setMenu(null), [])

  const open = useCallback<Open>((e, items, look) => {
    e.preventDefault()
    e.stopPropagation()
    setPos(null)
    setMenu({ x: e.clientX, y: e.clientY, items, look })
  }, [])

  // Tells the opener when this menu goes, whether closed or replaced by another.
  const onClose = menu?.look?.onClose
  useEffect(() => onClose, [onClose])

  // Kept on screen: flips left or up at the edges.
  useLayoutEffect(() => {
    if (!menu || !ref.current) return
    const { width, height } = ref.current.getBoundingClientRect()
    const x = menu.x + width > window.innerWidth - 6 ? Math.max(6, menu.x - width) : menu.x
    const y = menu.y + height > window.innerHeight - 6 ? Math.max(6, menu.y - height) : menu.y
    setPos({ x, y })
  }, [menu])

  useEffect(() => {
    if (!menu) return
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
    window.addEventListener('scroll', close, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', close)
      window.removeEventListener('resize', close)
      window.removeEventListener('scroll', close, true)
    }
  }, [menu, close])

  return (
    <MenuContext.Provider value={open}>
      {children}
      <AnimatePresence>
        {menu && (
          <motion.div
            key={`${menu.x},${menu.y}`}
            ref={ref}
            className={styles.floating}
            style={{ left: pos?.x ?? menu.x, top: pos?.y ?? menu.y, visibility: pos ? 'visible' : 'hidden' }}
            initial={{ opacity: 0, scale: 0.9, filter: 'blur(4px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.1 } }}
            transition={{ type: 'spring', stiffness: 600, damping: 32 }}
          >
            <MenuPanel items={menu.items} onDone={close} accent={menu.look?.accent} heading={menu.look?.heading} />
          </motion.div>
        )}
      </AnimatePresence>
    </MenuContext.Provider>
  )
}
