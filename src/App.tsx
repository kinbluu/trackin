import { useEffect, useState, type CSSProperties } from "react";
import {
  Button,
  ScrollArea,
  TabBar,
  Toolbar,
  ToolbarTitle,
  type TabBarItem,
} from "glisse";
import Budget from "./screens/Budget.tsx";
import Home from "./screens/Home.tsx";
import Import from "./screens/Import.tsx";
import Ledger from "./screens/Ledger.tsx";
import QuickAdd from "./screens/QuickAdd.tsx";
import { Icon } from "./components/Icon.tsx";

type Tab = "home" | "ledger" | "budget" | "import";
type Theme = "light" | "dark";

const NAV_START: TabBarItem[] = [
  { value: "home", label: "Ringkasan", icon: <Icon name="home" /> },
  { value: "ledger", label: "Transaksi", icon: <Icon name="ledger" /> },
];

const NAV_END: TabBarItem[] = [
  { value: "budget", label: "Anggaran", icon: <Icon name="budget" /> },
  { value: "import", label: "Impor", icon: <Icon name="import" /> },
];

// The two bars and the button between them share the row: 24px of foot
// padding, 16px of bar padding, the 44px button and 12px of gap.
const NAV_WIDTH = {
  "--lg-tab-width": "min(72px, calc((100vw - 100px) / 4))",
} as CSSProperties;

const THEME_COLOUR = { light: "#f7f6f2", dark: "#0a0e14" };

export default function App() {
  const [tab, setTab] = useState<Tab>("home");
  const [quickAdd, setQuickAdd] = useState(false);
  const [focusTx, setFocusTx] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark",
  );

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
            <ToolbarTitle
              key="title"
              title="trackin"
              subtitle="uang pribadi"
            />,
            "spacer",
            <Button
              key="theme"
              className="tap"
              icon={<Icon name={theme === "dark" ? "sun" : "moon"} />}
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
            <Ledger key={focusTx ?? "all"} focusId={focusTx} />
          )}
          {tab === "budget" && <Budget />}
          {tab === "import" && <Import />}
        </main>
      </ScrollArea>

      <nav className="app-foot" aria-label="Navigasi utama">
        <TabBar
          aria-label="Ringkasan dan transaksi"
          items={NAV_START}
          value={tab}
          onValueChange={selectTab}
          style={NAV_WIDTH}
        />
        <Button
          className="tap"
          variant="filled"
          icon={<Icon name="plus" />}
          aria-label="Catat transaksi cepat"
          onClick={() => setQuickAdd(true)}
        />
        <TabBar
          aria-label="Anggaran dan impor"
          items={NAV_END}
          value={tab}
          onValueChange={selectTab}
          style={NAV_WIDTH}
        />
      </nav>

      {quickAdd && <QuickAdd onClose={() => setQuickAdd(false)} />}
    </div>
  );
}
