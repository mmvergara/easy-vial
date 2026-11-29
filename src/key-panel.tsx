import { FileCode, MousePointerClick, Play, TriangleAlert, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { basename, dirname, keyLabel, type Slot } from "@/lib/api"
import type { Cap } from "@/pad-view"

function describe(cap: Cap): string {
  const k = cap.key
  if (!k) return "Learned key"
  if (k.kind === "knob") return `Knob ${k.index + 1}, turned ${k.clockwise ? "right" : "left"}`
  return `Row ${k.row + 1}, column ${k.col + 1}`
}

/** Edits the selected key: its script, testing it, clearing it. */
export function KeyPanel({
  cap,
  slot,
  executable,
  sharedWith,
  busy,
  assigned,
  total,
  onPickScript,
  onTest,
  onClear,
  onFixExecutable,
}: {
  cap: Cap | undefined
  slot: Slot | undefined
  executable: boolean
  /** How many other keys on the pad send the same key code. */
  sharedWith: number
  busy: boolean
  /** Keys on the pad that have a script, out of `total` usable keys; shown while nothing is selected. */
  assigned: number
  total: number
  onPickScript: () => void
  onTest: () => void
  onClear: () => void
  onFixExecutable: () => void
}) {
  if (!cap) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-6 text-center">
        <MousePointerClick className="size-7 text-muted-foreground" />
        <div className="font-heading text-base">Pick a key</div>
        <p className="text-sm text-muted-foreground">Click a key on the left to choose the script it runs.</p>
        {total > 0 && (
          <div className="mt-1 rounded-full bg-field px-2.5 py-1 text-xs font-semibold">
            {assigned} of {total} keys have a script
          </div>
        )}
      </div>
    )
  }

  const header = (
    <div>
      <div className="font-heading text-base">{cap.code === null ? "Unusable key" : keyLabel(cap.name)}</div>
      <div className="text-xs text-muted-foreground">
        {describe(cap)}
        {cap.name && <span className="font-mono"> · {cap.name}</span>}
      </div>
    </div>
  )

  if (cap.code === null) {
    return (
      <div className="flex flex-col gap-3">
        {header}
        <p className="text-sm text-muted-foreground">
          This key is set to a layer key, macro or other Vial keycode (
          <span className="font-mono">0x{cap.key?.keycode.toString(16).padStart(4, "0")}</span>), so Easy Vial can't tell
          when it's pressed. Give it a plain key in Vial to use it here.
        </p>
      </div>
    )
  }

  const script = slot?.script
  return (
    <div className="flex flex-col gap-4">
      {header}

      <div className={`rounded-lg border-l-4 bg-background p-3 ${script ? (executable ? "border-primary" : "border-warning") : "border-secondary"}`}>
        {script ? (
          <>
            <div className="truncate text-sm font-medium" title={script}>
              {basename(script)}
            </div>
            <div className="truncate font-mono text-xs text-muted-foreground select-text" title={script}>
              {dirname(script)}
            </div>
            {!executable && (
              <button
                type="button"
                disabled={busy}
                onClick={onFixExecutable}
                className="mt-1 flex items-center gap-1 text-xs text-warning hover:underline disabled:opacity-50"
              >
                <TriangleAlert className="size-3" />
                Not executable, runs with bash. Make it executable?
              </button>
            )}
          </>
        ) : (
          <div className="text-sm text-muted-foreground">No script</div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button size="sm" className="col-span-2" disabled={busy} onClick={onPickScript}>
          <FileCode />
          {script ? "Change script" : "Choose script"}
        </Button>
        <Button size="sm" variant="secondary" disabled={busy || !script} onClick={onTest}>
          <Play />
          Test
        </Button>
        <Button size="sm" variant="destructive" disabled={busy || !slot} onClick={onClear}>
          <X />
          {cap.key ? "Clear" : "Remove"}
        </Button>
      </div>

      {sharedWith > 0 && (
        <p className="text-xs text-muted-foreground">
          {sharedWith === 1 ? "1 other key sends" : `${sharedWith} other keys send`} the same key, so{" "}
          {sharedWith === 1 ? "it shares" : "they share"} this script. Give them different keys in Vial to tell them
          apart.
        </p>
      )}
    </div>
  )
}
