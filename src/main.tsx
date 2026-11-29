import React from "react"
import ReactDOM from "react-dom/client"
import { App } from "@/App"
import "@/styles.css"

if (import.meta.env.DEV && import.meta.env.VITE_MCP) {
  // `make dev-mcp` only: lets AI agents inspect and drive the window.
  void import("tauri-plugin-mcp").then((m) => m.setupPluginListeners())
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
