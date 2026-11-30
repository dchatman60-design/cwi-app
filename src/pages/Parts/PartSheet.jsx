import { useState } from 'react'
import SignedImage from '../../components/SignedImage'
import { CameraIcon, TrashIcon } from '../../components/icons'
import { Badge, Button, Field, inputClass, Sheet } from '../../components/ui'
import { useAuth } from '../../context/auth'
import { currency } from '../../lib/format'
import { deletePart, deletePartFile, PART_BUCKET, PART_CATEGORIES, savePart, updatePartFile, uploadPartFile } from '../../lib/parts'
import { supabase } from '../../lib/supabase'
import { toast } from '../../lib/toast'

async function productForSku(sku) {
  if (!sku) return null
  const { data } = await supabase.from('pemko_products').select('id').ilike('sku', sku.trim()).limit(1)
  return data?.[0]?.id || null
}

function Gallery({ part, kind, title, hint }) {
  const { profile } = useAuth()
  const files = kind === 'photo' ? part.photos : part.diagrams
  const [busy, setBusy] = useState(0)

  async function add(list) {
    const picked = [...list]
    setBusy(picked.length)
    let done = 0
    for (const [i, file] of picked.entries()) {
      try {
        await uploadPartFile(part.id, file, { kind, userId: profile?.id, sortOrder: files.length + i })
        done++
      } catch (err) {
        toast(`${file.name}: ${err.message}`, 'error')
      }
      setBusy((n) => n - 1)
    }
    if (done) toast(`Added ${done} ${kind === 'photo' ? 'photo' : 'diagram'}${done === 1 ? '' : 's'}`)
  }

  async function remove(photo) {
    if (!window.confirm('Delete this image? This can’t be undone.')) return
    try {
      await deletePartFile(photo)
      toast('Deleted')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  async function makeFirst(photo) {
    try {
      await Promise.all(files.map((f) => updatePartFile(f, { sort_order: f.id === photo.id ? 0 : f.sort_order + 1 })))
      toast('Set as main image')
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  const id = `part-${kind}-${part.id}`
  return (
    <section className="mt-5">
      <h3 className="font-semibold">{title}</h3>
      {hint && <p className="text-sm text-slate-500">{hint}</p>}
      {files.length > 0 && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {files.map((f, i) => (
            <div key={f.id} className="overflow-hidden rounded-lg bg-white ring-1 ring-slate-200">
              <SignedImage bucket={PART_BUCKET} path={f.storage_path} alt={part.name} link className="aspect-[3/4] w-full object-cover" />
              <div className="flex items-center justify-between gap-1 px-1 py-1">
                {i === 0 ? (
                  <span className="px-1 text-xs font-semibold text-slate-500">Main</span>
                ) : (
                  <button type="button" onClick={() => makeFirst(f)} className="min-h-9 px-1 text-xs font-semibold text-blue-700">
                    Make main
                  </button>
                )}
                <button type="button" onClick={() => remove(f)} className="flex size-9 items-center justify-center text-red-600" aria-label="Delete image">
                  <TrashIcon className="size-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <label htmlFor={`${id}-lib`} className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-800 active:bg-slate-100">
          {busy > 0 ? `Uploading ${busy}…` : kind === 'photo' ? 'Add photos' : 'Add diagram'}
        </label>
        <label htmlFor={`${id}-cam`} className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 font-semibold text-slate-800 active:bg-slate-100">
          <CameraIcon className="size-5" /> Camera
        </label>
      </div>
      <input id={`${id}-lib`} type="file" multiple accept="image/*" className="sr-only" disabled={busy > 0} onChange={(e) => { add(e.target.files); e.target.value = '' }} />
      <input id={`${id}-cam`} type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy > 0} onChange={(e) => { add(e.target.files); e.target.value = '' }} />
    </section>
  )
}

/** View and edit one part: photos, spec diagrams, part number and details. */
export default function PartSheet({ part, onClose, onCreated }) {
  const { profile } = useAuth()
  const isNew = !part.id
  const [form, setForm] = useState(() => ({ ...part, aliasText: (part.aliases || []).join(', ') }))
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))

  async function save() {
    setSaving(true)
    try {
      const sku = form.sku?.trim() || ''
      const skuChanged = sku.toUpperCase() !== String(part.sku || '').toUpperCase()
      const product_id = skuChanged ? await productForSku(sku) : form.product_id
      const saved = await savePart(
        {
          ...form,
          sku,
          product_id,
          // A part number was just added: clear the flag unless they kept it on deliberately
          needs_part_number: skuChanged && sku && part.needs_part_number ? false : form.needs_part_number,
          aliases: form.aliasText.split(','),
        },
        profile?.id,
      )
      toast(isNew ? 'Part added' : 'Saved')
      if (isNew) onCreated?.(saved)
      else setForm({ ...saved, aliasText: (saved.aliases || []).join(', ') })
    } catch (err) {
      toast(err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!window.confirm(`Delete "${part.name}" and all its photos? This can't be undone.`)) return
    try {
      await deletePart(part)
      toast('Part deleted')
      onClose()
    } catch (err) {
      toast(err.message, 'error')
    }
  }

  return (
    <Sheet
      open
      title={isNew ? 'New part' : part.name}
      onClose={onClose}
      footer={
        <Button className="w-full" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : isNew ? 'Add part' : 'Save details'}
        </Button>
      }
    >
      {!isNew && (
        <div className="flex flex-wrap items-center gap-2">
          {part.sku ? <Badge tone="blue">{part.sku}</Badge> : null}
          {part.needs_part_number && <Badge tone="amber">Needs part number</Badge>}
          {part.product && (
            <span className="text-sm text-slate-600">
              Catalog: {currency(part.product.list_price)} / {part.product.uom}
            </span>
          )}
        </div>
      )}

      {!isNew && (
        <>
          <Gallery part={part} kind="photo" title="Photos" hint="The part itself, the profile and end cut, a sample in hand." />
          <Gallery part={part} kind="diagram" title="Spec drawings & mock-ups" hint="Cross-sections, dimensioned drawings, how it sits on the door." />
        </>
      )}

      <section className="mt-6 space-y-4">
        <h3 className="font-semibold">Details</h3>
        <Field label="Name" hint="Plain words. Customers and contractors see this name on cut sheets." required>
          <input className={inputClass} value={form.name || ''} onChange={set('name')} placeholder="Brass water return threshold" />
        </Field>
        <Field label="Part number" hint="Internal only. Never printed on cut sheets or proposals.">
          <input className={inputClass} value={form.sku || ''} onChange={set('sku')} autoCapitalize="characters" placeholder="e.g. 145B" />
        </Field>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 accent-amber-600" checked={!!form.needs_part_number} onChange={set('needs_part_number')} />
          <span>
            <span className="font-medium">Needs part number</span>
            <span className="block text-xs text-slate-500">Flag it until the right part number is confirmed.</span>
          </span>
        </label>
        <Field label="Type">
          <select className={inputClass} value={form.category || ''} onChange={set('category')}>
            <option value="">—</option>
            {PART_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Material">
            <input className={inputClass} value={form.material || ''} onChange={set('material')} placeholder="Brass" />
          </Field>
          <Field label="Finish">
            <input className={inputClass} value={form.finish || ''} onChange={set('finish')} placeholder="Dark bronze" />
          </Field>
        </div>
        <Field label="Description" hint="What it is and what it does. Shown with the photo on cut sheets.">
          <textarea className={`${inputClass} min-h-24`} value={form.description || ''} onChange={set('description')} />
        </Field>
        <Field label="Internal notes" hint="Label text, supplier, open questions. Team only.">
          <textarea className={`${inputClass} min-h-20`} value={form.notes || ''} onChange={set('notes')} />
        </Field>
        <Field label="Also matches quote lines" hint="Comma separated. Words or part numbers on quote lines that mean this part, e.g. Sill Cover.">
          <input className={inputClass} value={form.aliasText || ''} onChange={set('aliasText')} />
        </Field>
      </section>

      {!isNew && (
        <Button variant="dangerOutline" className="mt-8 mb-4 w-full" onClick={remove}>
          <TrashIcon className="size-5" /> Delete part
        </Button>
      )}
    </Sheet>
  )
}
