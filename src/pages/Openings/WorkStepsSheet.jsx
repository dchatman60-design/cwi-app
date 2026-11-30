import { useState } from 'react'
import { PlusIcon, TrashIcon } from '../../components/icons'
import { Button, inputClass, Sheet } from '../../components/ui'

/**
 * Review and edit a door's "work to be performed" steps before saving.
 * Steps print in this order on the proposal and cut sheet.
 */
export default function WorkStepsSheet({ title, initial, onSave, onRebuild, onClose }) {
  const [steps, setSteps] = useState(() => (initial.length ? initial : ['']))
  const [saving, setSaving] = useState(false)
  const set = (i, v) => setSteps((s) => s.map((x, j) => (j === i ? v : x)))
  const move = (i, d) =>
    setSteps((s) => {
      const j = i + d
      if (j < 0 || j >= s.length) return s
      const next = [...s]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  async function save() {
    setSaving(true)
    try {
      await onSave(steps.map((s) => s.trim()).filter(Boolean))
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open
      title={title}
      onClose={onClose}
      footer={
        <Button className="w-full" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : 'Save steps'}
        </Button>
      }
    >
      <p className="text-sm text-slate-600">
        Written from the parts on this door, its finish and the work checked. Edit anything, then save. These print, in this order,
        under the door on the proposal and the cut sheet.
      </p>
      {onRebuild && (
        <button type="button" onClick={() => setSteps(onRebuild())} className="mt-2 text-sm font-semibold text-blue-700">
          Rewrite from the parts on this door
        </button>
      )}
      <ol className="mt-3 space-y-3">
        {steps.map((s, i) => (
          <li key={i} className="rounded-xl bg-white p-2 ring-1 ring-slate-200">
            <div className="mb-1 flex items-center gap-1">
              <span className="flex size-6 items-center justify-center rounded-full bg-slate-800 text-xs font-bold text-white">{i + 1}</span>
              <span className="flex-1" />
              <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="min-h-9 min-w-9 rounded text-lg text-slate-600 disabled:text-slate-300" aria-label="Move up">
                ↑
              </button>
              <button type="button" onClick={() => move(i, 1)} disabled={i === steps.length - 1} className="min-h-9 min-w-9 rounded text-lg text-slate-600 disabled:text-slate-300" aria-label="Move down">
                ↓
              </button>
              <button type="button" onClick={() => setSteps((x) => x.filter((_, j) => j !== i))} className="flex size-9 items-center justify-center text-red-600" aria-label="Delete step">
                <TrashIcon className="size-4" />
              </button>
            </div>
            <textarea className={`${inputClass} min-h-20 text-[15px]`} value={s} onChange={(e) => set(i, e.target.value)} />
          </li>
        ))}
      </ol>
      <Button variant="secondary" className="mt-3 w-full" onClick={() => setSteps((s) => [...s, ''])}>
        <PlusIcon className="size-5" /> Add a step
      </Button>
    </Sheet>
  )
}
