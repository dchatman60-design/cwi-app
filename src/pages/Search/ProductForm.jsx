import { useState } from 'react'
import { Button, Field, inputClass, Sheet } from '../../components/ui'
import { useAuth } from '../../context/auth'
import { toast } from '../../lib/toast'
import { CATEGORIES, saveProduct, saveSupplier, useSuppliers } from './catalog'

const NEW = '__new'

/** Part number from the supplier and description when none is given: "ATLAS-BRASS-SILL-COVER". */
const makeSku = (supplier, description) =>
  [supplier, ...String(description || '').split(/\s+/).slice(0, 4)]
    .join('-')
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '')
    .replace(/-+/g, '-')
    .slice(0, 40)

/**
 * Add or edit a product from a supplier other than Pemko (Atlas custom brass,
 * for example). Saved products are searchable and go on quotes like any part.
 */
export default function ProductForm({ product, onClose, onSaved }) {
  const { profile } = useAuth()
  const { data: suppliers, reload } = useSuppliers()
  const others = (suppliers || []).filter((s) => s.name !== 'Pemko')
  const [form, setForm] = useState(() => ({
    uom: 'ea',
    is_custom: true,
    ...product,
    supplier_id: product?.supplier_id || '',
    list_price: product?.list_price ?? '',
  }))
  const [newSupplier, setNewSupplier] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }))
  const supplierId = form.supplier_id || (others.length === 1 && !product?.id ? others[0].id : '')

  async function save() {
    setSaving(true)
    try {
      let sid = supplierId
      if (sid === NEW) {
        const s = await saveSupplier({ name: newSupplier })
        await reload()
        sid = s.id
      }
      const supplierName = sid === supplierId ? others.find((s) => s.id === sid)?.name : newSupplier
      const sku = form.sku?.trim() || makeSku(supplierName || 'CUSTOM', form.description)
      const saved = await saveProduct({ ...form, sku, supplier_id: sid }, profile?.id)
      toast(product?.id ? 'Product saved' : 'Product added')
      onSaved?.(saved)
      onClose()
    } catch (err) {
      toast(/duplicate|unique/i.test(err.message) ? 'That part number is already in the catalog.' : err.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open
      title={product?.id ? 'Edit product' : 'New product'}
      onClose={onClose}
      footer={
        <Button className="w-full" onClick={save} disabled={saving}>
          {saving ? 'Saving…' : product?.id ? 'Save product' : 'Add product'}
        </Button>
      }
    >
      <div className="space-y-4">
        <Field label="Supplier" required>
          <select className={inputClass} value={supplierId} onChange={set('supplier_id')}>
            <option value="">Pick a supplier</option>
            {others.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value={NEW}>+ New supplier…</option>
          </select>
        </Field>
        {supplierId === NEW && (
          <Field label="New supplier name" required>
            <input className={inputClass} value={newSupplier} onChange={(e) => setNewSupplier(e.target.value)} />
          </Field>
        )}
        <Field label="Description" hint="Plain words; this is what prints on proposals and cut sheets." required>
          <input className={inputClass} value={form.description || ''} onChange={set('description')} placeholder="Brass sill cover, custom made" />
        </Field>
        <Field label="Part number" hint="The supplier's number, or leave blank and one is made for you.">
          <input className={inputClass} value={form.sku || ''} onChange={set('sku')} autoCapitalize="characters" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Price (your cost)">
            <input className={inputClass} inputMode="decimal" value={form.list_price} onChange={set('list_price')} placeholder="0.00" />
          </Field>
          <Field label="Sold by">
            <select className={inputClass} value={form.uom || 'ea'} onChange={set('uom')}>
              <option value="ea">Each</option>
              <option value="ft">Foot</option>
            </select>
          </Field>
        </div>
        <Field label="Product type">
          <select className={inputClass} value={form.category || ''} onChange={set('category')}>
            <option value="">—</option>
            {['Thresholds', 'Sill covers', 'Weatherstripping', 'Door bottoms', ...CATEGORIES.filter((c) => !['Thresholds', 'Weatherstripping'].includes(c))].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Material">
            <input className={inputClass} value={form.material || ''} onChange={set('material')} placeholder="Brass" />
          </Field>
          <Field label="Finishes">
            <input className={inputClass} value={form.available_finishes || ''} onChange={set('available_finishes')} placeholder="Medium antique bronze" />
          </Field>
        </div>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" className="size-5 accent-blue-700" checked={!!form.is_custom} onChange={set('is_custom')} />
          <span>
            <span className="font-medium">Custom made</span>
            <span className="block text-xs text-slate-500">Made to order for each job; price may vary with size.</span>
          </span>
        </label>
        <Field label="Notes" hint="Internal: lead time, how to order, sizes.">
          <textarea className={`${inputClass} min-h-20`} value={form.notes || ''} onChange={set('notes')} />
        </Field>
      </div>
    </Sheet>
  )
}

/** Supplier contact details. */
export function SuppliersSheet({ onClose }) {
  const { data: suppliers, reload } = useSuppliers()
  const [editing, setEditing] = useState(null)
  async function save() {
    try {
      await saveSupplier(editing)
      await reload()
      toast('Supplier saved')
      setEditing(null)
    } catch (err) {
      toast(err.message, 'error')
    }
  }
  const set = (k) => (e) => setEditing((s) => ({ ...s, [k]: e.target.value }))
  return (
    <Sheet
      open
      title={editing ? editing.name || 'New supplier' : 'Suppliers'}
      onClose={editing ? () => setEditing(null) : onClose}
      footer={
        editing ? (
          <Button className="w-full" onClick={save}>
            Save supplier
          </Button>
        ) : (
          <Button variant="secondary" className="w-full" onClick={() => setEditing({ name: '' })}>
            Add a supplier
          </Button>
        )
      }
    >
      {editing ? (
        <div className="space-y-4">
          <Field label="Name" required>
            <input className={inputClass} value={editing.name || ''} onChange={set('name')} />
          </Field>
          <Field label="Contact">
            <input className={inputClass} value={editing.contact_name || ''} onChange={set('contact_name')} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone">
              <input className={inputClass} type="tel" value={editing.phone || ''} onChange={set('phone')} />
            </Field>
            <Field label="Email">
              <input className={inputClass} type="email" value={editing.email || ''} onChange={set('email')} />
            </Field>
          </div>
          <Field label="Website">
            <input className={inputClass} value={editing.website || ''} onChange={set('website')} />
          </Field>
          <Field label="Notes">
            <textarea className={`${inputClass} min-h-20`} value={editing.notes || ''} onChange={set('notes')} />
          </Field>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
          {(suppliers || []).map((s) => (
            <button key={s.id} type="button" onClick={() => setEditing(s)} className="block w-full px-4 py-3 text-left active:bg-slate-50">
              <div className="font-semibold">{s.name}</div>
              <div className="text-sm text-slate-600">{[s.contact_name, s.phone, s.email].filter(Boolean).join(' · ') || s.notes}</div>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  )
}
