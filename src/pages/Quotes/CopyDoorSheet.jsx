import { useMemo, useState } from 'react'
import { Button, Sheet } from '../../components/ui'
import { trimNumber } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { toast } from '../../lib/toast'
import { must } from '../../lib/useQuery'
import { doorsIn, openingTypeLabel } from '../Openings/openings'
import { quoteDoorSteps } from './quotes'

const COPY_FIELDS = ['item_type', 'product_id', 'sku', 'description', 'uom', 'unit_price', 'sort_order']

/**
 * Copy one door's lines on this quote to other doors: "model the rest after
 * this one". Quantities scale with the number of doors (a French pair gets
 * twice a single door). On an option quote the door's option work steps are
 * copied too.
 */
export default function CopyDoorSheet({ quote, source, items, openings, onDone, onClose }) {
  const sourceItems = items.filter((i) => i.opening_id === source.id)
  const others = useMemo(() => openings.filter((o) => o.id !== source.id), [openings, source.id])
  const hasLines = (o) => items.some((i) => i.opening_id === o.id)
  // Start with the doors that have nothing on this quote yet
  const [picked, setPicked] = useState(() => new Set(others.filter((o) => !hasLines(o)).map((o) => o.id)))
  const [replace, setReplace] = useState(true)
  const [scale, setScale] = useState(true)
  const [saving, setSaving] = useState(false)
  const srcDoors = doorsIn(source)
  const steps = quote.items_only ? quoteDoorSteps(quote, source.id) : []

  const ratio = (o) => (scale && srcDoors > 0 && doorsIn(o) > 0 ? doorsIn(o) / srcDoors : 1)
  const toggle = (id) =>
    setPicked((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })

  async function copy() {
    const targets = others.filter((o) => picked.has(o.id))
    if (!targets.length) return toast('Pick at least one door', 'error')
    setSaving(true)
    try {
      const ids = targets.map((o) => o.id)
      if (replace) {
        must(await supabase.from('quote_items').delete().eq('quote_id', quote.id).in('opening_id', ids).select('id'))
      }
      const rows = targets.flatMap((o) =>
        sourceItems.map((i) => {
          const row = { quote_id: quote.id, opening_id: o.id, quantity: Math.round(Number(i.quantity || 0) * ratio(o) * 100) / 100 }
          for (const f of COPY_FIELDS) row[f] = i[f]
          return row
        }),
      )
      if (rows.length) must(await supabase.from('quote_items').insert(rows).select('id'))
      let patch = null
      if (steps.length) {
        const scope = { ...(quote.opening_scope || {}) }
        for (const id of ids) scope[id] = steps
        patch = { opening_scope: scope }
        must(await supabase.from('quotes').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', quote.id).select('id'))
      }
      toast(`Copied to ${targets.length} door${targets.length === 1 ? '' : 's'}`)
      onDone(patch)
      onClose()
    } catch (err) {
      toast(err.message, 'error')
      setSaving(false)
    }
  }

  return (
    <Sheet
      open
      title={`Copy ${source.opening_name}`}
      onClose={onClose}
      footer={
        <Button className="w-full" onClick={copy} disabled={saving || !sourceItems.length}>
          {saving ? 'Copying…' : `Copy to ${picked.size} door${picked.size === 1 ? '' : 's'}`}
        </Button>
      }
    >
      <p className="text-sm text-slate-600">
        Copies the {sourceItems.length} line{sourceItems.length === 1 ? '' : 's'} on this door
        {steps.length ? ' and its option work steps' : ''} to the doors you pick.
      </p>
      <label className="mt-3 flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" checked={scale} onChange={(e) => setScale(e.target.checked)} />
        <span className="text-sm">
          Adjust quantities for the number of doors (a French pair gets twice a single door)
        </span>
      </label>
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" className="size-5" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
        <span className="text-sm">Replace the lines already on those doors (on this quote only)</span>
      </label>
      <div className="mt-3 flex gap-3 text-sm font-semibold text-blue-700">
        <button type="button" onClick={() => setPicked(new Set(others.map((o) => o.id)))}>
          Select all
        </button>
        <button type="button" onClick={() => setPicked(new Set())}>
          Clear
        </button>
      </div>
      <ul className="mt-2 divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
        {others.map((o) => (
          <li key={o.id}>
            <label className="flex min-h-12 items-center gap-3 px-3 py-2">
              <input type="checkbox" className="size-5" checked={picked.has(o.id)} onChange={() => toggle(o.id)} />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-medium">{o.opening_name}</span>
                <span className="block text-xs text-slate-500">
                  {openingTypeLabel(o.opening_type)}
                  {hasLines(o) && ' · has lines on this quote'}
                  {scale && ratio(o) !== 1 && ` · quantities ×${trimNumber(ratio(o))}`}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
