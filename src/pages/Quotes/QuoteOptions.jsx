import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PlusIcon } from '../../components/icons'
import { Button, Card, Field, inputClass } from '../../components/ui'
import { currency } from '../../lib/format'
import { supabase } from '../../lib/supabase'
import { toast } from '../../lib/toast'
import { must, useQuery } from '../../lib/useQuery'
import { openingTypeLabel, sortOpenings } from '../Openings/openings'
import { QUOTE_LIST_SELECT, quoteTitle, quoteTotals } from './quotes'

/** Placeholder line put on each door picked for a new option — edit the wording and price. */
export const OPTION_PLACEHOLDER = 'Weatherstrip work — describe and price'

/** "Connelly Residence — Option: Dutch Entry interlock" from the parent's name and the option's own words. */
export function optionTitle(parent, label) {
  const base = parent ? quoteTitle(parent).replace(/^Quote\s*[—–-]\s*/i, '').replace(/^Quote \d+\s*[—–-]\s*/i, '') : 'Option'
  return `${base} — Option: ${label.trim()}`
}

/** The options linked to a main quote (option quotes whose parent is this one). */
export function useQuoteOptions(quoteId) {
  return useQuery(`quote-options:${quoteId}`, async () =>
    quoteId
      ? must(await supabase.from('quotes').select(QUOTE_LIST_SELECT).eq('parent_quote_id', quoteId).order('created_at'))
      : [],
  )
}

/** On a main quote: its options with their prices, and a button to start a new one. */
export function OptionsCard({ quote, openings = [], items = [] }) {
  const navigate = useNavigate()
  const { data: options } = useQuoteOptions(quote.id)
  const [label, setLabel] = useState('')
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const ordered = useMemo(() => sortOpenings(openings), [openings])
  const inMain = (o) => items.some((i) => i.opening_id === o.id)
  // Doors for the option: start with the ones the main quote doesn't cover
  const [picked, setPicked] = useState(null)
  const chosen = picked ?? new Set(ordered.filter((o) => !inMain(o)).map((o) => o.id))
  const toggle = (id) => {
    const n = new Set(chosen)
    n.has(id) ? n.delete(id) : n.add(id)
    setPicked(n)
  }

  async function create() {
    if (!label.trim()) return toast('Name the option first', 'error')
    setSaving(true)
    try {
      const created = must(
        await supabase
          .from('quotes')
          .insert({
            job_id: quote.job_id,
            parent_quote_id: quote.id,
            items_only: true,
            title: optionTitle(quote, label),
            multiplier: quote.multiplier,
            day_rate: quote.day_rate,
            labor_days: 0,
          })
          .select('id')
          .single(),
      )
      // A blank line on each picked door, ready to fill in; the door's own steps carry over when it has some
      const doors = ordered.filter((o) => chosen.has(o.id))
      if (doors.length) {
        must(
          await supabase
            .from('quote_items')
            .insert(
              doors.map((o, i) => ({
                quote_id: created.id,
                opening_id: o.id,
                item_type: 'service',
                description: OPTION_PLACEHOLDER,
                uom: 'ea',
                unit_price: 0,
                quantity: 1,
                sort_order: i,
              })),
            )
            .select('id'),
        )
        const scope = Object.fromEntries(
          doors.filter((o) => (o.scope_items || []).some(Boolean)).map((o) => [o.id, o.scope_items.filter(Boolean)]),
        )
        if (Object.keys(scope).length) must(await supabase.from('quotes').update({ opening_scope: scope }).eq('id', created.id).select('id'))
      }
      navigate(`/quotes/${created.id}`)
    } catch (err) {
      toast(err.message, 'error')
      setSaving(false)
    }
  }

  return (
    <Card className="mt-3 p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">Options</h3>
        <span className="text-xs text-slate-500">Priced separately</span>
      </div>
      {options?.length > 0 ? (
        <ul className="mt-2 divide-y divide-slate-100">
          {options.map((o) => (
            <li key={o.id}>
              <Link to={`/quotes/${o.id}`} className="flex min-h-11 items-center justify-between gap-3 py-2">
                <span className="min-w-0 break-words">{quoteTitle(o).replace(/^.*— Option:\s*/, '')}</span>
                <span className="shrink-0 font-semibold tabular-nums">{currency(quoteTotals(o, o.items).total)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-1 text-sm text-slate-500">
          No options yet. An option is a separate add-on the customer can accept, like a finish upgrade or extra doors.
        </p>
      )}
      {adding ? (
        <div className="mt-3 space-y-2">
          <Field label="Option name">
            <input
              autoFocus
              className={inputClass}
              placeholder="Brass interlocking weatherstrip at the front door"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
          </Field>
          {ordered.length > 0 && (
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-medium text-slate-700">Doors in this option</span>
                <span className="flex gap-3 text-xs font-semibold text-blue-700">
                  <button type="button" onClick={() => setPicked(new Set(ordered.map((o) => o.id)))}>All</button>
                  <button type="button" onClick={() => setPicked(new Set())}>None</button>
                </span>
              </div>
              <p className="text-xs text-slate-500">Each door you check starts with a blank line to describe and price.</p>
              <ul className="mt-1 max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-lg ring-1 ring-slate-200">
                {ordered.map((o) => (
                  <li key={o.id}>
                    <label className="flex min-h-11 items-center gap-3 px-3 py-1.5">
                      <input type="checkbox" className="size-5" checked={chosen.has(o.id)} onChange={() => toggle(o.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-medium">{o.opening_name}</span>
                        <span className="block text-xs text-slate-500">
                          {openingTypeLabel(o.opening_type)}
                          {inMain(o) && ' · already in the main quote'}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button className="flex-1" onClick={create} disabled={saving}>
              {saving ? 'Creating…' : 'Create option'}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="secondary" className="mt-3 w-full" onClick={() => setAdding(true)}>
          <PlusIcon className="size-5" /> Add option
        </Button>
      )}
    </Card>
  )
}

/** On an option quote: which main quote it belongs to (same job), with a link back. */
export function ParentPicker({ quote, onChange }) {
  const { data: candidates } = useQuery(`quote-parents:${quote.job_id}`, async () =>
    quote.job_id
      ? must(
          await supabase
            .from('quotes')
            .select('id, title, status, job:job_id(id, job_name)')
            .eq('job_id', quote.job_id)
            .eq('items_only', false)
            .order('created_at'),
        )
      : [],
  )
  const parent = candidates?.find((c) => c.id === quote.parent_quote_id)
  return (
    <Field label="Option for" hint="The main proposal this option belongs to. It's listed there as an add-on.">
      <select
        className={inputClass}
        value={quote.parent_quote_id || ''}
        onChange={(e) => onChange(e.target.value || null)}
      >
        <option value="">Not linked</option>
        {candidates?.map((c) => (
          <option key={c.id} value={c.id}>
            {quoteTitle(c)}
          </option>
        ))}
      </select>
      {parent && (
        <Link to={`/quotes/${parent.id}`} className="mt-1 inline-block text-sm font-medium text-blue-700">
          Open {quoteTitle(parent)}
        </Link>
      )}
    </Field>
  )
}
