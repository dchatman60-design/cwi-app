import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PlusIcon } from '../../components/icons'
import { Badge, Button, Card, EmptyState, ErrorMessage, inputClass, Spinner } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { toast } from '../../lib/toast'
import { must, useQuery } from '../../lib/useQuery'
import MoveToOpeningSheet from './MoveToOpeningSheet'
import BulkOpeningsForm from './BulkOpeningsForm'
import OpeningForm from './OpeningForm'
import { countOpenings, doorsIn, doorsLabel, formatOpeningCounts, groupOpeningsByType, openingTypeLabel } from './openings'

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The job's doors and windows, each with its own measurements, photos and products. */
export default function OpeningsTab({ job }) {
  const navigate = useNavigate()
  const [adding, setAdding] = useState(false)
  const [addingMany, setAddingMany] = useState(false)
  const [moveTo, setMoveTo] = useState('')
  const [moving, setMoving] = useState(false)
  const [picking, setPicking] = useState(false)

  const { data: openings, error, loading, reload } = useQuery(`openings:${job.id}`, async () =>
    must(await supabase.from('openings').select('*').eq('job_id', job.id).order('created_at')),
  )
  const counts = useQuery(`opening-counts:${job.id}`, async () => {
    const [measurements, photos] = await Promise.all([
      supabase.from('measurements').select('opening_id').eq('job_id', job.id).then(must),
      supabase.from('job_photos').select('opening_id').eq('job_id', job.id).then(must),
    ])
    const tally = (rows) => rows.reduce((acc, r) => ({ ...acc, [r.opening_id ?? 'none']: (acc[r.opening_id ?? 'none'] || 0) + 1 }), {})
    return { measurements: tally(measurements), photos: tally(photos) }
  })

  const [reordering, setReordering] = useState(false)
  const [savingOrder, setSavingOrder] = useState(false)
  // Swap two openings within a type group, then save the group's order
  async function move(list, i, dir) {
    const next = [...list]
    ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
    setSavingOrder(true)
    try {
      await Promise.all(next.map((o, n) => supabase.from('openings').update({ sort_order: n + 1 }).eq('id', o.id).then(must)))
      await reload()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSavingOrder(false)
    }
  }

  const unassignedMeasurements = counts.data?.measurements.none || 0
  const unassignedPhotos = counts.data?.photos.none || 0

  async function moveUnassigned() {
    if (!moveTo) return
    setMoving(true)
    try {
      await Promise.all([
        supabase.from('measurements').update({ opening_id: moveTo }).eq('job_id', job.id).is('opening_id', null).then(must),
        supabase.from('job_photos').update({ opening_id: moveTo }).eq('job_id', job.id).is('opening_id', null).then(must),
      ])
      toast('Moved to the opening')
      counts.reload()
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setMoving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Button className="min-h-14" onClick={() => setAdding(true)}>
          <PlusIcon className="size-5" /> Add opening
        </Button>
        <Button variant="secondary" className="min-h-14" onClick={() => setAddingMany(true)}>
          <PlusIcon className="size-5" /> Add several
        </Button>
      </div>

      <ErrorMessage error={error} />
      {loading && !openings && <Spinner />}
      {openings?.length === 0 && (
        <EmptyState title="No openings yet">
          Add each door or window on this job, named the way the site contact knows it — Front entry, Suite 101, Door 3.
        </EmptyState>
      )}

      {openings?.length > 0 && <OpeningTotals openings={openings} />}

      {openings?.length > 1 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setReordering((r) => !r)}
            className={`min-h-11 rounded-lg px-3 text-sm font-semibold ${reordering ? 'bg-blue-700 text-white' : 'bg-white text-blue-700 ring-1 ring-slate-200'}`}
          >
            {reordering ? 'Done' : 'Change order'}
          </button>
        </div>
      )}

      {openings?.length > 0 &&
        groupOpeningsByType(openings).map((sec) => (
          <section key={sec.key}>
            <h3 className="mb-1.5 px-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              {sec.title} ({sec.list.length})
            </h3>
            <Card className="divide-y divide-slate-100">
              {sec.list.map((o, i) => {
                const m = counts.data?.measurements[o.id] || 0
                const p = counts.data?.photos[o.id] || 0
                const body = (
                  <>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold break-words">{o.opening_name}</span>
                      <div className="flex shrink-0 flex-wrap justify-end gap-1">
                        {o.is_fire_rated && <Badge tone="redSoft">Fire-rated</Badge>}
                        {o.is_complex && <Badge tone="amber">Review</Badge>}
                      </div>
                    </div>
                    <div className="text-sm text-slate-500">
                      {openingTypeLabel(o.opening_type)}
                      {doorsIn(o) > 1 && ` (${doorsLabel(o)})`}
                      {counts.data && ` · ${plural(m, 'measurement')} · ${plural(p, 'photo')}`}
                    </div>
                  </>
                )
                return reordering ? (
                  <div key={o.id} className="flex min-h-16 items-center gap-2 px-3 py-2">
                    <div className="min-w-0 flex-1">{body}</div>
                    <button type="button" disabled={i === 0 || savingOrder} onClick={() => move(sec.list, i, -1)} className="flex size-11 items-center justify-center rounded-lg text-xl text-slate-700 ring-1 ring-slate-200 disabled:text-slate-300" aria-label={`Move ${o.opening_name} up`}>
                      ↑
                    </button>
                    <button type="button" disabled={i === sec.list.length - 1 || savingOrder} onClick={() => move(sec.list, i, 1)} className="flex size-11 items-center justify-center rounded-lg text-xl text-slate-700 ring-1 ring-slate-200 disabled:text-slate-300" aria-label={`Move ${o.opening_name} down`}>
                      ↓
                    </button>
                  </div>
                ) : (
                  <Link key={o.id} to={`/jobs/${job.id}/openings/${o.id}`} className="block min-h-16 px-4 py-3 active:bg-slate-50">
                    {body}
                  </Link>
                )
              })}
            </Card>
          </section>
        ))}
      {reordering && (
        <p className="px-1 text-xs text-slate-500">
          Openings stay grouped by type. This order is used on the Openings tab, the quote, the proposal and the cut sheet.
        </p>
      )}

      {(unassignedMeasurements > 0 || unassignedPhotos > 0) && (
        <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
          <p className="text-sm text-amber-950">
            {plural(unassignedMeasurements, 'measurement')} and {plural(unassignedPhotos, 'photo')} on this job aren&apos;t in an
            opening yet.
          </p>
          {openings?.length ? (
            <div className="flex gap-2">
              <select className={`${inputClass} flex-1`} value={moveTo} onChange={(e) => setMoveTo(e.target.value)} aria-label="Move to opening">
                <option value="">Move them to…</option>
                {openings.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.opening_name}
                  </option>
                ))}
              </select>
              <Button onClick={moveUnassigned} disabled={!moveTo || moving}>
                Move all
              </Button>
            </div>
          ) : (
            <p className="text-sm text-amber-950">Add an opening first, then move them into it.</p>
          )}
          {openings?.length > 0 && (
            <Button variant="secondary" className="w-full" onClick={() => setPicking(true)}>
              Choose one by one…
            </Button>
          )}
        </div>
      )}

      {picking && (
        <MoveToOpeningSheet jobId={job.id} photoLayers={[1, 2, 3]} onClose={() => setPicking(false)} onMoved={counts.reload} />
      )}

      {adding && (
        <OpeningForm
          jobId={job.id}
          onClose={() => setAdding(false)}
          onSaved={(opening) => navigate(`/jobs/${job.id}/openings/${opening.id}`)}
          onAddSeveral={() => {
            setAdding(false)
            setAddingMany(true)
          }}
        />
      )}
      {addingMany && (
        <BulkOpeningsForm
          jobId={job.id}
          existingNames={(openings || []).map((o) => o.opening_name)}
          onClose={() => setAddingMany(false)}
          onSaved={reload}
        />
      )}
    </div>
  )
}

/** Totals for the job: openings, doors (a double/French door counts as 2) and windows. */
function OpeningTotals({ openings }) {
  const c = countOpenings(openings)
  const stats = [
    ['Openings', c.openings],
    ['Doors', c.doors],
    ...(c.windows ? [['Windows', c.windows]] : []),
  ]
  return (
    <Card className="p-3">
      <div className={`grid gap-2 text-center ${stats.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {stats.map(([label, n]) => (
          <div key={label}>
            <div className="text-2xl font-bold tabular-nums">{n}</div>
            <div className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-xs text-slate-500">French / double doors count as 2 doors</p>
      <span className="sr-only">{formatOpeningCounts(c)}</span>
    </Card>
  )
}
