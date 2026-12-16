// Page structure for the Market view: a sticky row of section links and the
// titled sections they jump to. The cards inside each section are unchanged.
import { useEffect, useRef, useState, type ReactNode } from 'react'

export interface SectionLink {
  id: string
  label: string
}

interface MarketSectionProps {
  id: string
  title?: string
  subtitle?: string
  /** what the section looks at, e.g. "Fundamentals"; explains why sections can disagree */
  lens?: string
  /** lays the section's cards out side by side on wide screens */
  columns?: boolean
  children: ReactNode
}

/** A titled group of cards. Hidden by CSS when none of its cards render. */
export function MarketSection({
  id,
  title,
  subtitle,
  lens,
  columns,
  children,
}: MarketSectionProps) {
  return (
    <section id={`mkt-${id}`} className="mkt-section" aria-label={title ?? id}>
      {title && (
        <div className="mkt-section-head">
          <h2 className="mkt-section-title">{title}</h2>
          {lens && <span className="mkt-lens">{lens}</span>}
          {subtitle && <span className="mkt-section-sub">{subtitle}</span>}
        </div>
      )}
      <div className={columns ? 'mkt-section-body mkt-columns' : 'mkt-section-body'}>
        {children}
      </div>
    </section>
  )
}

/** Sticky chips that scroll the page to each section and mark the one in view. */
export function SectionNav({ sections }: { sections: SectionLink[] }) {
  const [active, setActive] = useState(sections[0]?.id)
  const navRef = useRef<HTMLDivElement>(null)
  const ids = sections.map((s) => s.id).join(',')

  useEffect(() => {
    const root = navRef.current?.closest('.content') ?? null
    if (!root || typeof IntersectionObserver === 'undefined') return
    const els = ids
      .split(',')
      .map((id) => document.getElementById(`mkt-${id}`))
      .filter((el): el is HTMLElement => el != null)
    // a section counts as "in view" once it reaches the band just below the nav
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id.replace(/^mkt-/, ''))
      },
      { root, rootMargin: '-64px 0px -60% 0px' },
    )
    els.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [ids])

  // on phones the chip row scrolls sideways: keep the active chip in view
  useEffect(() => {
    const nav = navRef.current
    const chip = nav?.querySelector<HTMLElement>('.mkt-nav-chip.active')
    if (!nav || !chip || nav.scrollWidth <= nav.clientWidth) return
    const left = chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2
    nav.scrollTo?.({ left, behavior: 'smooth' })
  }, [active])

  const jump = (id: string) => {
    setActive(id)
    document.getElementById(`mkt-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    // a group, not a <nav>: the app's main navigation is the only nav landmark
    <div ref={navRef} className="mkt-nav" role="group" aria-label="Jump to section">
      {sections.map((s) => (
        <button
          key={s.id}
          type="button"
          className={s.id === active ? 'mkt-nav-chip active' : 'mkt-nav-chip'}
          aria-current={s.id === active ? 'true' : undefined}
          onClick={() => jump(s.id)}
        >
          {s.label}
        </button>
      ))}
    </div>
  )
}
