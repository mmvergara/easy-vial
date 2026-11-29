import { invoke } from "@tauri-apps/api/core"
import { toast } from "sonner"

export type Slot = { code: number | null; script: string | null }
export type Effect = { mode: number; speed: number; hue: number; sat: number; val: number }
export type Config = { device: string; slots: Slot[]; lighting: Effect | null; show_knobs: boolean }
export type State = {
  config: Config
  key_names: (string | null)[]
  executable: boolean[]
  devices: string[]
  device_present: boolean
  access_ok: boolean
  daemon_running: boolean
  /** null when the pad has no Lighting we can control. */
  lighting_on: boolean | null
  autostart: boolean
  home: string
  log_path: string
}
export type Learned = { code: number; name: string }

/** A key on a Vial pad, positioned in key units. `code` is null when it isn't a plain key. */
export type PadKey = {
  x: number
  y: number
  w: number
  h: number
  r: number
  rx: number
  ry: number
  keycode: number
  code: number | null
  name: string | null
} & ({ kind: "key"; row: number; col: number } | { kind: "knob"; index: number; clockwise: boolean })
export type Layout = { name: string; keys: PadKey[] }

/** Invokes a Tauri command; on failure shows the error as a toast and resolves to undefined. */
export async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T | undefined> {
  try {
    return await invoke<T>(cmd, args)
  } catch (e) {
    toast.error(String(e))
    return undefined
  }
}

export const basename = (p: string) => p.split("/").pop() ?? p
export const dirname = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/"

const KEY_LABELS: Record<string, string> = {
  VOLUMEUP: "Vol +",
  VOLUMEDOWN: "Vol −",
  MUTE: "Mute",
  PLAYPAUSE: "Play",
  NEXTSONG: "Next",
  PREVIOUSSONG: "Prev",
  STOPCD: "Stop",
  BRIGHTNESSUP: "Bright +",
  BRIGHTNESSDOWN: "Bright −",
}

/** Short keycap label for an evdev key name, e.g. "KEY_KP7" -> "Num 7". */
export function keyLabel(name: string | null): string {
  if (!name) return "?"
  const key = name.replace(/^KEY_/, "")
  if (KEY_LABELS[key]) return KEY_LABELS[key]
  if (key.startsWith("KP")) return `Num ${key.slice(2).toLowerCase()}`
  return key.length > 1 ? key[0] + key.slice(1).toLowerCase() : key
}

/** Copies text to the clipboard; on failure shows a toast and resolves to false. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Some webviews refuse the async clipboard API; the older copy command still works there.
    const area = document.createElement("textarea")
    area.value = text
    area.style.position = "fixed"
    area.style.opacity = "0"
    document.body.append(area)
    area.select()
    const ok = document.execCommand("copy")
    area.remove()
    if (!ok) toast.error("Couldn't copy to the clipboard")
    return ok
  }
}
