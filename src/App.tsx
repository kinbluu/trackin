import { useState } from 'react'
import Budget from './screens/Budget.tsx'
import Home from './screens/Home.tsx'
import Import from './screens/Import.tsx'
import Ledger from './screens/Ledger.tsx'
import QuickAdd from './screens/QuickAdd.tsx'
import { Icon, type IconName } from './ui.tsx'

type Tab = 'home' | 'ledger' | 'budget' | 'import'

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Ringkasan', icon: 'home' },
  { id: 'ledger', label: 'Transaksi', icon: 'ledger' },
  { id: 'budget', label: 'Anggaran', icon: 'budget' },
  { id: 'import', label: 'Impor', icon: 'import' },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [quickAdd, setQuickAdd] = useState(false)
  const [focusTx, setFocusTx] = useState<string | null>(null)

  function renderTab(item: (typeof TABS)[number]) {
    return (
      <button
        key={item.id}
        type="button"
        className={'nav-btn' + (tab === item.id ? ' active' : '')}
        onClick={() => {
          setTab(item.id)
          setFocusTx(null)
        }}
        aria-current={tab === item.id ? 'page' : undefined}
      >
        <span className="nav-icon">
          <Icon name={item.icon} />
        </span>
        <span className="nav-label">{item.label}</span>
      </button>
    )
  }

  return (
    <div className="app">
      <header className="topbar">
        <span className="brand">trackin</span>
        <span className="topbar-sub">uang pribadi</span>
      </header>

      <main className="content">
        {tab === 'home' && (
          <Home
            onGoImport={() => setTab('import')}
            onOpenTx={(id) => {
              setFocusTx(id)
              setTab('ledger')
            }}
          />
        )}
        {tab === 'ledger' && <Ledger key={focusTx ?? 'all'} focusId={focusTx} />}
        {tab === 'budget' && <Budget />}
        {tab === 'import' && <Import />}
      </main>

      <nav className="nav" aria-label="Navigasi utama">
        {TABS.slice(0, 2).map((item) => renderTab(item))}
        <button
          type="button"
          className="nav-add"
          onClick={() => setQuickAdd(true)}
          aria-label="Catat transaksi cepat"
        >
          <span>
            <Icon name="plus" size={22} />
          </span>
        </button>
        {TABS.slice(2).map((item) => renderTab(item))}
      </nav>

      {quickAdd && <QuickAdd onClose={() => setQuickAdd(false)} />}
    </div>
  )
}
