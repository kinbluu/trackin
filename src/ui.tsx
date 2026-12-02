import type { ComponentProps, ReactNode } from 'react'
import { Glass, Progress } from 'glisse'
import {
  Select as SelectPrimitive,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'

const ICONS = {
  home: (
    <>
      <path d="M4 10.2 12 3.5l8 6.7" />
      <path d="M6 9.5V20h5v-5.5h2V20h5V9.5" />
    </>
  ),
  ledger: (
    <>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" />
    </>
  ),
  budget: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  import: (
    <>
      <path d="M12 3v12" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  left: <path d="m14.5 5-7 7 7 7" />,
  right: <path d="m9.5 5 7 7-7 7" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4" />
    </>
  ),
  moon: <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
}

export type IconName = keyof typeof ICONS

/** Drawn in currentColor and left unsized: the component that holds it sizes it. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  )
}

/** Two letters of a category, as the mark a transaction row leads with. */
export function CategoryMark({ label }: { label: string }) {
  const head = label.split(' ')[0]
  return (
    <span className="tx-icon" aria-hidden="true">
      {head.slice(0, 2)}
    </span>
  )
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <Glass className={'card ' + className}>{children}</Glass>
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="section-title">
      <h2>{children}</h2>
      {action}
    </div>
  )
}

/** A 0 to 100 bar. Its value is written beside it wherever it is used, so it reads as decoration. */
export function Bar({ value, tone = 'ok' }: { value: number; tone?: 'ok' | 'warn' | 'over' | 'neutral' }) {
  return (
    <Progress
      className={'bar ' + tone}
      value={Math.max(0, Math.min(100, value))}
      max={100}
      aria-hidden="true"
    />
  )
}

export function Tone({ value, limit }: { value: number; limit: number }) {
  const ratio = limit > 0 ? value / limit : 0
  if (ratio > 1) return <span className="pill over">lewat</span>
  if (ratio >= 0.8) return <span className="pill warn">hampir penuh</span>
  return <span className="pill ok">aman</span>
}

/** One choice: Glisse's pop-up button, with ui-sdk's list under it instead of
 *  the system's, so the glass and the rows are the app's own. */
export function Select({
  items,
  value,
  onValueChange,
  size = 'lg',
  disabled,
  ...trigger
}: {
  items: { value: string; label: string; disabled?: boolean }[]
  value?: string
  onValueChange?: (value: string) => void
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
} & Omit<ComponentProps<'button'>, 'value' | 'onChange' | 'children' | 'type' | 'disabled'>) {
  return (
    <SelectPrimitive
      items={items}
      value={value}
      onValueChange={(next) => {
        if (typeof next === 'string') onValueChange?.(next)
      }}
      disabled={disabled}
    >
      <Glass className="lg-select" data-size={size}>
        <SelectTrigger className="lg-select-trigger" disabled={disabled} data-lg-no-drag="" {...trigger}>
          <SelectValue />
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3" />
          </svg>
        </SelectTrigger>
      </Glass>
      <SelectContent className="lg-select-list" align="start">
        <Glass className="lg-select-menu" data-lg-no-drag="">
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value} disabled={item.disabled} className="lg-menu-item">
              {item.label}
              <SelectItemIndicator className="lg-select-check">
                <Icon name="check" />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </Glass>
      </SelectContent>
    </SelectPrimitive>
  )
}

export function Empty({ title, hint, children }: { title: string; hint: string; children?: ReactNode }) {
  return (
    <Glass className="empty">
      <p className="empty-title">{title}</p>
      <p className="empty-hint">{hint}</p>
      {children}
    </Glass>
  )
}
