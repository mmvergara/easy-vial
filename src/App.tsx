import { useCallback, useEffect, useRef, useState } from "react"
import { open } from "@tauri-apps/plugin-dialog"
import { ClipboardCopy, FileInput, Play, ScanSearch, Square } from "lucide-react"
import { toast, type ExternalToast } from "sonner"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { Toaster } from "@/components/ui/sonner"
import { ChmodDialog } from "@/chmod-dialog"
import { ImportDialog } from "@/import-dialog"
import { KeyPanel } from "@/key-panel"
import { basename, call, copyText, dirname, keyLabel, type Layout, type Config, type Learned, type Slot, type State } from "@/lib/api"
import { KeyList, PadLayout, type Cap } from "@/pad-view"
import { cn } from "@/lib/utils"
import logoMark from "../assets/logo-mark-dark.svg"

/** Fades out the loading screen from index.html once the first state read is done (or failed). */
function hideSplash() {
  const splash = document.getElementById("splash")
  if (!splash || splash.classList.contains("gone")) return
  splash.classList.add("gone")
  setTimeout(() => splash.remove(), 200)
}

export function App() {
  const [state, setState] = useState<State | null>(null)
  /** undefined while reading it; null when the pad's layout can't be read (not a Vial pad). */
  const [layout, setLayout] = useState<Layout | null | undefined>(undefined)
  const [selected, setSelected] = useState<string | null>(null)
  const [learning, setLearning] = useState(false)
  // Script path waiting on the "make it executable?" answer.
  const [chmodPath, setChmodPath] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const learningRef = useRef(learning)
  learningRef.current = learning

  const refresh = useCallback(async () => {
    const next = await call<State>("get_state")
    if (next) setState(next)
    hideSplash()
  }, [])

  useEffect(() => {
    void refresh()
    // Keep connection/daemon status current (plugging the pad in, etc).
    const id = setInterval(() => !learningRef.current && void refresh(), 2000)
    return () => clearInterval(id)
  }, [refresh])

  // A failed re-read (the pad busy for a moment) keeps the layout already shown.
  const loadLayout = useCallback(async () => {
    const next = (await call<Layout | null>("get_layout")) ?? null
    setLayout((prev) => next ?? (prev || null))
  }, [])
  const padReady = state ? state.device_present && state.access_ok : undefined
  useEffect(() => {
    if (padReady === undefined) return
    if (!padReady) return setLayout(null)
    setLayout(undefined)
    void loadLayout()
    // The keymap may have been changed in Vial while the window was in the background.
    window.addEventListener("focus", loadLayout)
    return () => window.removeEventListener("focus", loadLayout)
  }, [padReady, state?.config.device, loadLayout])

  if (!state) return <Toaster position="bottom-center" />

  const slots = state.config.slots
  const slotFor = (code: number | null) => {
    const i = code === null ? -1 : slots.findIndex((s) => s.code === code)
    return { slot: i < 0 ? undefined : slots[i], executable: i >= 0 && state.executable[i] }
  }
  const learnedCaps: Cap[] = slots.map((s, i) => ({ id: `c${s.code}`, code: s.code, name: state.key_names[i] }))
  const hasKnobs = !!layout?.keys.some((k) => k.kind === "knob")
  const layoutCaps: Cap[] = (layout?.keys ?? []).flatMap((k, i) =>
    k.kind === "knob" && !state.config.show_knobs ? [] : [{ id: `k${i}`, code: k.code, name: k.name, key: k }],
  )
  // Scripts on key codes the pad's keymap no longer sends (e.g. remapped in Vial).
  const strayCaps = layout
    ? learnedCaps.filter((c, i) => slots[i].script && !layoutCaps.some((k) => k.code === c.code))
    : []
  const caps = layout ? [...layoutCaps, ...strayCaps] : learnedCaps
  const cap = caps.find((c) => c.id === selected)
  const usable = (layout ? layoutCaps : learnedCaps).filter((c) => c.code !== null)
  const label = (c: Cap | undefined) => (c ? keyLabel(c.name) : "Key")

  const save = async (config: State["config"], msg = "Saved", opts?: ExternalToast) => {
    if ((await call("save_config", { config })) !== undefined) toast.success(msg, opts)
    await refresh()
  }

  const withScript = (code: number, script: string | null) => ({
    ...state.config,
    slots: slots.some((s) => s.code === code)
      ? slots.map((s) => (s.code === code ? { ...s, script } : s))
      : [...slots, { code, script }],
  })

  const lastScriptDir = () => {
    const used = slots.find((s) => s.script)?.script
    return used ? dirname(used) : state.home
  }

  const pickScript = async (c: Cap) => {
    if (c.code === null) return
    const path = await open({
      title: `Script for ${label(c)}`,
      defaultPath: slotFor(c.code).slot?.script ?? lastScriptDir(),
      filters: [
        { name: "Shell script", extensions: ["sh"] },
        { name: "All files", extensions: ["*"] },
      ],
    })
    if (typeof path !== "string") return
    await save(withScript(c.code, path), `${label(c)} → ${basename(path)}`)
    if (!(await call<boolean>("is_executable", { path }))) setChmodPath(path)
  }

  /** Waits for a key press on the pad; null when nothing was pressed. */
  const listen = async (): Promise<Learned | null> => {
    setLearning(true)
    const id = toast.loading("Press a key on your pad…")
    const learned = await call<Learned | null>("learn_key")
    toast.dismiss(id)
    setLearning(false)
    if (learned === null) toast.info("No key pressed, timed out")
    return learned ?? null
  }

  /** Learns a new key, for pads whose layout can't be read. */
  const addKey = async () => {
    const learned = await listen()
    if (!learned) return
    setSelected(`c${learned.code}`)
    if (slots.some((s) => s.code === learned.code)) return void toast.info(`${keyLabel(learned.name)} is already here`)
    await save({ ...state.config, slots: [...slots, { code: learned.code, script: null } satisfies Slot] }, `Added ${keyLabel(learned.name)}`)
  }

  /** Selects the key you press, so you don't have to work out which one is which. */
  const findKey = async () => {
    const learned = await listen()
    if (!learned) return
    const found = caps.find((c) => c.code === learned.code)
    if (found) setSelected(found.id)
    else toast.info(`${keyLabel(learned.name)} isn't on the pad's keymap`)
  }

  const test = async (path: string) => {
    if ((await call("test_script", { path })) !== undefined) toast.success(`Ran ${basename(path)}`)
  }

  const clear = (c: Cap) => {
    const index = slots.findIndex((s) => s.code === c.code)
    if (index < 0) return
    const removed = slots[index]
    return save({ ...state.config, slots: slots.filter((_, i) => i !== index) }, `${label(c)} ${c.key ? "cleared" : "removed"}`, {
      duration: 8000,
      action: { label: "Undo", onClick: () => void undoClear(c, removed, index) },
    })
  }

  /** Puts a cleared slot back where it was, on top of whatever the config is now. */
  const undoClear = async (c: Cap, slot: Slot, index: number) => {
    const now = await call<State>("get_state")
    if (!now) return
    const rest = now.config.slots.filter((s) => s.code !== slot.code)
    const restored = [...rest.slice(0, index), slot, ...rest.slice(index)]
    if ((await call("save_config", { config: { ...now.config, slots: restored } })) !== undefined) {
      toast.success(`${label(c)} restored`)
      setSelected(c.id)
    }
    await refresh()
  }

  const makeExecutable = async (path: string) => {
    if ((await call("make_executable", { path })) !== undefined) toast.success(`${basename(path)} is now executable`)
    await refresh()
  }

  const exportConfig = async () => {
    if (await copyText(JSON.stringify(state.config, null, 2))) toast.success("Config copied to the clipboard")
  }

  /** Replaces the whole Config, keeping the old one for Undo. */
  const importConfig = async (config: Config) => {
    const previous = state.config
    setSelected(null)
    await save(config, "Config imported", {
      duration: 10000,
      action: { label: "Undo", onClick: () => void save(previous, "Previous config restored") },
    })
  }

  const toggleDaemon = async () => {
    const running = state.daemon_running
    if ((await call(running ? "daemon_stop" : "daemon_start")) !== undefined) {
      toast.success(running ? "Daemon stopped" : "Daemon started")
    }
    await refresh()
  }

  const setAutostart = async (enabled: boolean) => {
    if ((await call("set_autostart", { enabled })) !== undefined) {
      toast.success(enabled ? "Daemon will start on login" : "Removed from login")
    }
    await refresh()
  }

  const setShowKnobs = (show: boolean) =>
    save({ ...state.config, show_knobs: show }, show ? "Showing knobs" : "Knobs hidden")

  const setLighting = async (on: boolean) => {
    if ((await call("set_lighting", { on })) !== undefined) toast.success(on ? "Lighting on" : "Lighting off")
    await refresh()
  }

  const grantAccess = async () => {
    if ((await call("grant_access")) !== undefined) toast.success("Access granted")
    await refresh()
  }

  const devices = state.devices.includes(state.config.device)
    ? state.devices
    : [state.config.device, ...state.devices]

  const assigned = usable.filter((c) => slotFor(c.code).slot?.script).length

  return (
    <div className="flex h-full flex-col overflow-y-auto select-none md:overflow-hidden">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
        <img src={logoMark} alt="" className="size-7 shrink-0" />
        <h1 className="font-heading text-[17px] whitespace-nowrap">Easy Vial</h1>

        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-2">
          <Label className="text-xs font-normal whitespace-nowrap text-muted-foreground">
            <Switch size="sm" checked={state.autostart} onCheckedChange={setAutostart} />
            Start on login
          </Label>
          <div className="flex items-center gap-2.5 rounded-lg bg-popover py-1 pr-1 pl-3">
            <span
              aria-hidden
              className={cn("size-2 shrink-0 rounded-full", state.daemon_running ? "bg-success" : "bg-muted-foreground")}
            />
            <span className="text-[13px] font-semibold whitespace-nowrap">
              {state.daemon_running ? "Daemon running" : "Daemon stopped"}
            </span>
            <Button size="sm" variant={state.daemon_running ? "secondary" : "default"} onClick={toggleDaemon}>
              {state.daemon_running ? <Square /> : <Play />}
              {state.daemon_running ? "Stop" : "Start"}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-2 flex shrink-0 flex-col overflow-hidden rounded-2xl bg-card shadow-md md:min-h-0 md:flex-1 md:shrink md:flex-row">
        <section className="flex min-w-0 flex-1 flex-col gap-6 p-5 md:overflow-y-auto">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 className="flex items-center gap-2 font-heading text-lg leading-snug whitespace-nowrap">
                Macro pad
                <span
                  role="img"
                  aria-label={padReady ? "Connected" : "Not connected"}
                  title={padReady ? "Connected" : "Not connected"}
                  className={cn("size-2.5 shrink-0 rounded-full", padReady ? "bg-success" : "bg-destructive")}
                />
              </h2>
              {padReady ? (
                usable.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    {assigned} of {usable.length} keys have a script
                  </p>
                )
              ) : (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  {!state.device_present ? "Not found, plug it in" : "No access to the device."}
                  {state.device_present && (
                    <Button variant="link" size="xs" className="h-auto px-0" onClick={grantAccess}>
                      Grant access
                    </Button>
                  )}
                </p>
              )}
            </div>
            <NativeSelect
              size="sm"
              title="Input device to listen on"
              value={state.config.device}
              onChange={(e) => save({ ...state.config, device: e.target.value }, `Listening on ${e.target.value}`)}
              className="min-w-0 max-w-64"
            >
              {devices.map((n) => (
                <NativeSelectOption key={n} value={n}>
                  {n}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center gap-5">
            {layout === undefined ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Reading the pad…</p>
            ) : layout ? (
              <PadLayout caps={layoutCaps} slotFor={slotFor} selected={selected} disabled={learning} onSelect={setSelected} />
            ) : (
              <KeyList caps={learnedCaps} slotFor={slotFor} selected={selected} disabled={learning} onSelect={setSelected} onAdd={addKey} />
            )}
            {(hasKnobs || state.lighting_on !== null) && (
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                {hasKnobs && (
                  <Label className="text-xs font-normal whitespace-nowrap text-muted-foreground" title="Hide them if your pad has none">
                    <Switch size="sm" checked={state.config.show_knobs} onCheckedChange={setShowKnobs} />
                    Knobs
                  </Label>
                )}
                {state.lighting_on !== null && (
                  <Label className="text-xs font-normal whitespace-nowrap text-muted-foreground">
                    <Switch size="sm" checked={state.lighting_on} onCheckedChange={setLighting} />
                    Lighting
                  </Label>
                )}
              </div>
            )}
          </div>

          {strayCaps.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="text-center text-xs text-muted-foreground">Scripts on keys the pad no longer sends</div>
              <KeyList caps={strayCaps} slotFor={slotFor} selected={selected} disabled={learning} onSelect={setSelected} />
            </div>
          )}
        </section>

        <aside className="flex shrink-0 flex-col gap-4 border-t border-border bg-popover p-5 md:w-80 md:overflow-y-auto md:border-t-0 md:border-l">
          {layout && (
            <Button size="sm" variant="secondary" className="w-full" disabled={learning} onClick={findKey}>
              <ScanSearch />
              Find a key by pressing it
            </Button>
          )}
          <KeyPanel
            cap={cap}
            {...slotFor(cap?.code ?? null)}
            sharedWith={cap?.key && cap.code !== null ? layoutCaps.filter((c) => c.code === cap.code).length - 1 : 0}
            busy={learning}
            onPickScript={() => cap && pickScript(cap)}
            onTest={() => {
              const script = slotFor(cap?.code ?? null).slot?.script
              if (script) void test(script)
            }}
            onClear={() => cap && clear(cap)}
            onFixExecutable={() => {
              const script = slotFor(cap?.code ?? null).slot?.script
              if (script) setChmodPath(script)
            }}
          />
        </aside>
      </main>

      <footer className="flex shrink-0 flex-wrap items-center gap-x-1 gap-y-1 px-4 py-1.5 text-xs text-muted-foreground">
        <span>Changes save automatically.</span>
        <span className="min-w-0 truncate">
          Daemon log at <span className="font-mono select-text">{state.log_path}</span>
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button size="xs" variant="ghost" className="text-muted-foreground" onClick={exportConfig}>
            <ClipboardCopy />
            Copy config
          </Button>
          <Button size="xs" variant="ghost" className="text-muted-foreground" onClick={() => setImporting(true)}>
            <FileInput />
            Import…
          </Button>
        </div>
      </footer>

      <ChmodDialog
        path={chmodPath}
        onOpenChange={(o) => !o && setChmodPath(null)}
        onConfirm={() => chmodPath && makeExecutable(chmodPath)}
      />
      <ImportDialog open={importing} onOpenChange={setImporting} onImport={importConfig} />
      <Toaster position="bottom-center" />
    </div>
  )
}
