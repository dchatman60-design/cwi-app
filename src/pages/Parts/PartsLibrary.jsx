import { useMemo, useState } from 'react'
import SignedImage from '../../components/SignedImage'
import { CameraIcon, PlusIcon, SearchIcon } from '../../components/icons'
import { Badge, Button, Card, EmptyState, ErrorMessage, inputClass, PageHeader, Segmented, Spinner } from '../../components/ui'
import { useAuth } from '../../context/auth'
import { PART_BUCKET, savePart, useParts } from '../../lib/parts'
import { supabase } from '../../lib/supabase'
import { must, useQuery } from '../../lib/useQuery'
import { useProductUsage } from '../Search/catalog'
import BulkPhotoImport from './BulkPhotoImport'
import PartSheet from './PartSheet'

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'needs_pn', label: 'Needs part #' },
  { value: 'no_photo', label: 'Needs photo' },
]

/** Catalog parts used on quotes that have no photo in the library yet. */
function useUnphotographed(parts) {
  const usage = useProductUsage()
  const ids = [...usage.keys()]
  const { data: products } = useQuery(`used-products:${ids.length}`, async () =>
    ids.length ? must(await supabase.from('pemko_products').select('id, sku, description, uom').in('id', ids)) : [],
  )
  return useMemo(() => {
    if (!products || !parts) return []
    const withPhotos = new Set(parts.filter((p) => p.photos.length || p.diagrams.length).flatMap((p) => [p.product_id, p.sku?.toUpperCase()]))
    return products
      .filter((p) => !withPhotos.has(p.id) && !withPhotos.has(p.sku.toUpperCase()))
      .map((p) => ({ ...p, uses: usage.get(p.id)?.line_count || 0 }))
      .sort((a, b) => b.uses - a.uses || a.sku.localeCompare(b.sku))
  }, [products, parts, usage])
}

export function PartThumb({ part, className = 'size-16' }) {
  const first = part.photos[0] || part.diagrams[0]
  if (!first) {
    return (
      <div className={`flex shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400 ${className}`}>
        <CameraIcon className="size-6" />
      </div>
    )
  }
  return <SignedImage bucket={PART_BUCKET} path={first.storage_path} alt={part.name} className={`shrink-0 rounded-lg object-cover ${className}`} />
}

export default function PartsLibrary() {
  const { profile } = useAuth()
  const { data: parts, error, loading } = useParts()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState(null)
  const [creating, setCreating] = useState(null) // draft for a new part
  const [importFiles, setImportFiles] = useState(null)
  const unphotographed = useUnphotographed(parts)

  const list = (parts || []).filter((p) => {
    if (filter === 'needs_pn' && !p.needs_part_number) return false
    if (filter === 'no_photo' && (p.photos.length || p.diagrams.length)) return false
    const q = query.trim().toLowerCase()
    return !q || [p.name, p.sku, p.category, p.material, p.description, p.notes].some((v) => String(v || '').toLowerCase().includes(q))
  })
  const needsPn = (parts || []).filter((p) => p.needs_part_number).length
  const open = openId && parts?.find((p) => p.id === openId)

  async function startFromProduct(product) {
    const existing = parts.find((p) => p.product_id === product.id || p.sku?.toUpperCase() === product.sku.toUpperCase())
    if (existing) return setOpenId(existing.id)
    const saved = await savePart(
      { name: product.description?.startsWith('Pemko Product') ? product.sku : product.description, sku: product.sku, product_id: product.id },
      profile?.id,
    )
    setOpenId(saved.id)
  }

  return (
    <div>
      <PageHeader
        title="Parts Library"
        subtitle="Photos and spec drawings of the parts we install"
        back="/search"
        action={
          <Button onClick={() => setCreating({ name: '', needs_part_number: true, aliases: [] })}>
            <PlusIcon className="size-5" /> Part
          </Button>
        }
      />

      <div className="space-y-3 px-4">
        <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-300 bg-blue-50 px-4 font-semibold text-blue-800 active:bg-blue-100">
          <CameraIcon className="size-5" /> Add part photos
          <input
            type="file"
            multiple
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.length) setImportFiles([...e.target.files])
              e.target.value = ''
            }}
          />
        </label>
        <p className="-mt-1 text-xs text-slate-500">
          Pick several at once. Each photo is matched to a part by its file name; anything new is saved as a part that needs a part
          number.
        </p>

        <Segmented options={FILTERS} value={filter} onChange={setFilter} />
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            className={`${inputClass} pl-10`}
            placeholder="Search parts"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <ErrorMessage error={error} />
        {loading && !parts && <Spinner />}
        {parts && (
          <p className="text-sm text-slate-600">
            {parts.length} part{parts.length === 1 ? '' : 's'}
            {needsPn > 0 && <> · <strong className="text-amber-800">{needsPn} need a part number</strong></>}
          </p>
        )}

        {parts && list.length === 0 && filter !== 'no_photo' && (
          <EmptyState title="No parts here">{query ? 'Try another word.' : 'Add part photos to start the library.'}</EmptyState>
        )}
        {list.length > 0 && (
          <Card className="divide-y divide-slate-100">
            {list.map((p) => (
              <button key={p.id} type="button" onClick={() => setOpenId(p.id)} className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-slate-50">
                <PartThumb part={p} />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold break-words">{p.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
                    {p.sku && <span className="font-medium">{p.sku}</span>}
                    {p.needs_part_number && <Badge tone="amber">Needs part #</Badge>}
                    {p.category && <span>{p.category}</span>}
                  </div>
                  <div className="text-xs text-slate-500">
                    {p.photos.length} photo{p.photos.length === 1 ? '' : 's'}
                    {p.diagrams.length > 0 && ` · ${p.diagrams.length} diagram${p.diagrams.length === 1 ? '' : 's'}`}
                  </div>
                </div>
              </button>
            ))}
          </Card>
        )}

        {filter === 'no_photo' && unphotographed.length > 0 && (
          <div className="pb-6">
            <h2 className="mt-2 mb-1 font-semibold">On quotes, no photo yet</h2>
            <p className="mb-2 text-sm text-slate-500">Catalog parts we've quoted that the library has no photo of. Tap one to add it.</p>
            <Card className="divide-y divide-slate-100">
              {unphotographed.map((p) => (
                <button key={p.id} type="button" onClick={() => startFromProduct(p)} className="flex w-full items-center gap-3 px-3 py-3 text-left active:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{p.sku}</div>
                    <div className="text-sm break-words text-slate-600">{p.description}</div>
                  </div>
                  <span className="shrink-0 text-xs text-slate-500">Used {p.uses}×</span>
                </button>
              ))}
            </Card>
          </div>
        )}
      </div>

      {open && <PartSheet part={open} onClose={() => setOpenId(null)} />}
      {creating && (
        <PartSheet
          part={creating}
          onClose={() => setCreating(null)}
          onCreated={(saved) => {
            setCreating(null)
            setOpenId(saved.id)
          }}
        />
      )}
      {importFiles && parts && <BulkPhotoImport files={importFiles} parts={parts} onClose={() => setImportFiles(null)} />}
    </div>
  )
}
