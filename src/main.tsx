import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "goey-toast/styles.css";
import "./index.css";
import App from "./App.tsx";
import { clearStoredGmailToken } from "./lib/gmail.ts";
import { initSync } from "./lib/sync.ts";

clearStoredGmailToken();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

void initSync();

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
  });
}
