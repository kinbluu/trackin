import { useState, type ReactNode } from 'react'
import { Button, ScrollArea, TabBar, Toolbar, ToolbarTitle } from 'glisse'
import Budget from './screens/Budget.tsx'
import Home from './screens/Home.tsx'
import Import from './screens/Import.tsx'
import Ledger from './screens/Ledger.tsx'
import QuickAdd from './screens/QuickAdd.tsx'
import { Icon } from './ui.tsx'

type Tab = 'home' | 'ledger' | 'budget' | 'import'

const TABS: { value: Tab; label: string; icon: ReactNode }[] = [
  { value: 'home', label: 'Ringkasan', icon: <Icon name="home" /> },
  { value: 'ledger', label: 'Transaksi', icon: <Icon name="ledger" /> },
  { value: 'budget', label: 'Anggaran', icon: <Icon name="budget" /> },
  { value: 'import', label: 'Impor', icon: <Icon name="import" /> },
]

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [quickAdd, setQuickAdd] = useState(false)
  const [focusTx, setFocusTx] = useState<string | null>(null)

  return (
    <div className="app">
      <header className="app-bar">
        <Toolbar
          aria-label="trackin"
          items={[
            <ToolbarTitle key="title" title="trackin" subtitle="uang pribadi" />,
            'spacer',
            <Button
              key="add"
              variant="filled"
              icon={<Icon name="plus" />}
              aria-label="Catat transaksi cepat"
              onClick={() => setQuickAdd(true)}
            />,
          ]}
        />
      </header>

      <ScrollArea className="app-scroll" bar="var(--bar-h)" foot="var(--foot-h)">
        <main className="content" data-glisse-backdrop="">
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
      </ScrollArea>

      <div className="app-foot">
        <TabBar
          aria-label="Navigasi utama"
          items={TABS}
          value={tab}
          onValueChange={(value) => {
            setTab(value as Tab)
            setFocusTx(null)
          }}
        />
      </div>

      {quickAdd && <QuickAdd onClose={() => setQuickAdd(false)} />}
    </div>
  )
}
