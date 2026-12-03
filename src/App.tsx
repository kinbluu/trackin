import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  Button,
  Glass,
  ScrollArea,
  TabBar,
  Toolbar,
  ToolbarTitle,
  type TabBarItem,
} from "glisse";
import { GooeyToaster } from "goey-toast";
import { Logo } from "./components/Logo.tsx";
import Budget from "./screens/Budget.tsx";
import Home from "./screens/Home.tsx";
import Import from "./screens/Import.tsx";
import Ledger from "./screens/Ledger.tsx";
import QuickAdd from "./screens/QuickAdd.tsx";
import { startGmailImport } from "./lib/gmailAuto.ts";
import {
  ArrowDownToLine,
  House,
  Moon,
  Plus,
  ReceiptText,
  Sun,
  Target,
} from "lucide-react";

type Tab = "home" | "ledger" | "budget" | "import";
type Theme = "light" | "dark";

const NAV: { label: string; items: TabBarItem[] }[] = [
  {
    label: "Ringkasan dan Transaksi",
    items: [
      { value: "home", label: "Ringkasan", icon: <House /> },
      { value: "ledger", label: "Transaksi", icon: <ReceiptText /> },
    ],
  },
  {
    label: "Anggaran dan Impor",
    items: [
      { value: "budget", label: "Anggaran", icon: <Target /> },
      { value: "import", label: "Impor", icon: <ArrowDownToLine /> },
    ],
  },
];

const THEME_COLOUR = { light: "#f7f6f2", dark: "#0a0e14" };

function moveBetweenTabGroups(event: KeyboardEvent<HTMLDivElement>) {
  const { key, currentTarget, target } = event;
  if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;

  const tabs = Array.from(
    currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button[role="tab"]') ?? [],
  );
  const index = tabs.indexOf(target as HTMLButtonElement);
  if (index < 0) return;

  const offset = key === "ArrowLeft" ? -1 : 1;
  const next = key === "Home" ? tabs[0]
    : key === "End" ? tabs[tabs.length - 1]
    : tabs[(index + tabs.length + offset) % tabs.length];
  if (currentTarget.contains(next)) return;

  event.preventDefault();
  event.stopPropagation();
  next.click();
  next.focus();
}

export default function App() {
  useEffect(startGmailImport, []);
  const [tab, setTab] = useState<Tab>("home");
  const [quickAdd, setQuickAdd] = useState(false);
  const [focusTx, setFocusTx] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );
  const quickAddButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!quickAdd) return;
    const button = quickAddButton.current;
    return () => button?.focus({ preventScroll: true });
  }, [quickAdd]);

  function selectTab(value: string) {
    setTab(value as Tab);
    setFocusTx(null);
  }

  function applyTheme(next: Theme) {
    document.documentElement.dataset.theme = next;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", THEME_COLOUR[next]);
    setTheme(next);
  }

  function toggleTheme() {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const system: Theme = matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
    // Landing back on the system's own choice drops the override, so the app
    // follows the system again instead of pinning it.
    try {
      if (next === system) localStorage.removeItem("trackin.theme");
      else localStorage.setItem("trackin.theme", next);
    } catch {}
    applyTheme(next);
  }

  // With no override stored the page follows the system as it changes, and it
  // takes a choice made in another tab, so neither needs a reload.
  useEffect(() => {
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    const stored = () => {
      const saved = localStorage.getItem("trackin.theme");
      return saved === "light" || saved === "dark" ? saved : null;
    };
    const system = () => (scheme.matches ? "dark" : "light");
    const followSystem = () => {
      if (!stored()) applyTheme(system());
    };
    const followTab = (event: StorageEvent) => {
      if (event.key && event.key !== "trackin.theme") return;
      applyTheme(stored() ?? system());
    };
    scheme.addEventListener("change", followSystem);
    window.addEventListener("storage", followTab);
    return () => {
      scheme.removeEventListener("change", followSystem);
      window.removeEventListener("storage", followTab);
    };
  }, []);

  return (
    <div className="app">
      <header className="app-bar">
        <Toolbar
          aria-label="trackin"
          items={[
            <ToolbarTitle key="title" title={<Logo />} />,
            "spacer",
            <Button
              key="theme"
              className="tap"
              icon={theme === "dark" ? <Sun /> : <Moon />}
              aria-label={
                theme === "dark"
                  ? "Ganti ke tema terang"
                  : "Ganti ke tema gelap"
              }
              onClick={toggleTheme}
            />,
          ]}
        />
      </header>

      <ScrollArea
        className="app-scroll"
        bar="var(--bar-h)"
        foot="var(--foot-h)"
      >
        <main className="flex flex-col gap-4 p-4" data-glisse-backdrop="">
          {tab === "home" && (
            <Home
              onGoImport={() => setTab("import")}
              onOpenTx={(id) => {
                setFocusTx(id);
                setTab("ledger");
              }}
            />
          )}
          {tab === "ledger" && (
            <Ledger
              focusId={focusTx}
              onSelect={setFocusTx}
              onGoImport={() => setTab("import")}
            />
          )}
          {tab === "budget" && <Budget />}
          {tab === "import" && <Import />}
        </main>
      </ScrollArea>

      <div className="app-foot">
        <nav className="app-foot-tabs" aria-label="Navigasi utama">
          <Glass className="app-foot-glass" aria-hidden="true" />
          {NAV.map(({ label, items }) => (
            <TabBar
              key={label}
              aria-label={label}
              items={items}
              value={tab}
              onValueChange={selectTab}
              onKeyDownCapture={moveBetweenTabGroups}
            />
          ))}
        </nav>
        <Button
          ref={quickAddButton}
          className="tap app-quick-add"
          aria-label="Catat cepat"
          aria-haspopup="dialog"
          icon={<Plus />}
          size="lg"
          variant="filled"
          onClick={() => setQuickAdd(true)}
        >
          <span className="app-quick-add-label">Catat</span>
        </Button>
      </div>

      {quickAdd && <QuickAdd onClose={() => setQuickAdd(false)} />}
      <GooeyToaster
        position="top-center"
        theme={theme}
        preset="subtle"
        sound={false}
        showTimestamp={false}
        closeOnEscape={false}
      />
    </div>
  );
}
