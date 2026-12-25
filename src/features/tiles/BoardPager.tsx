// The board's page controls, under the cards: an arrow each way and a dot per
// page. Only there when the apps need more than one page (layout.ts).
import { ChevronLeft, ChevronRight } from 'lucide-react'
import styles from './BoardPager.module.css'

interface Props {
  page: number
  /** The names of the apps on each page. */
  pages: string[][]
  onGo: (page: number) => void
}

export function BoardPager({ page, pages, onGo }: Props) {
  // aria-disabled, not disabled: a disabled button would drop keyboard focus
  // on reaching the last page.
  const arrow = (to: number, label: string, Icon: typeof ChevronLeft) => (
    <button
      className={styles.arrow}
      aria-label={label}
      aria-disabled={to < 0 || to >= pages.length || undefined}
      onClick={() => onGo(to)}
    >
      <Icon size={16} strokeWidth={2.4} />
    </button>
  )
  return (
    <nav className={styles.pager} aria-label="Pages of apps">
      {arrow(page - 1, 'Previous page', ChevronLeft)}
      {pages.map((names, i) => (
        <button
          key={i}
          className={styles.dot}
          aria-label={`Page ${i + 1} of ${pages.length}: ${names.join(', ')}`}
          aria-current={i === page ? 'page' : undefined}
          data-tip={names.join(' · ')}
          onClick={() => onGo(i)}
        />
      ))}
      {arrow(page + 1, 'Next page', ChevronRight)}
    </nav>
  )
}
