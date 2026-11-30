import { useEffect, useMemo, useState } from 'react'
import { Badge, Button, inputClass, Sheet } from '../../components/ui'
import { useAuth } from '../../context/auth'
import { partForFile, savePart, titleFromFile, uploadPartFile } from '../../lib/parts'
import { toast } from '../../lib/toast'

const NEW = 'new'

/**
 * Upload many part photos at once. Each file is matched to a library part by
 * its file name; files that match nothing become new parts (grouped by name)
 * flagged "needs part number".
 */
export default function BulkPhotoImport({ files, parts, onClose }) {
  const { profile } = useAuth()
  const [rows, setRows] = useState(() =>
    files.map((file) => {
      const match = partForFile(file.name, parts)
      return { file, target: match ? match.id : NEW, newName: titleFromFile(file.name), kind: 'photo', status: 'ready' }
    }),
  )
  const [running, setRunning] = useState(false)
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls])

  const set = (i, change) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...change } : r)))
  const newParts = [...new Set(rows.filter((r) => r.target === NEW).map((r) => r.newName.trim() || 'New part'))]

  async function run() {
    setRunning(true)
    const created = new Map() // new part name → id
    let ok = 0
    for (const [i, r] of rows.entries()) {
      if (r.status === 'done') continue
      set(i, { status: 'uploading' })
      try {
        let partId = r.target
        if (partId === NEW) {
          const name = r.newName.trim() || 'New part'
          if (!created.has(name)) {
            const saved = await savePart(
              { name, needs_part_number: true, notes: `Added from photo ${r.file.name}.` },
              profile?.id,
            )
            created.set(name, saved.id)
          }
          partId = created.get(name)
        }
        const existing = parts.find((p) => p.id === partId)
        const count = existing ? (r.kind === 'photo' ? existing.photos : existing.diagrams).length : 0
        await uploadPartFile(partId, r.file, { kind: r.kind, userId: profile?.id, sortOrder: count + i })
        set(i, { status: 'done' })
        ok++
      } catch (err) {
        set(i, { status: 'error', error: err.message })
      }
    }
    setRunning(false)
    toast(`Uploaded ${ok} of ${rows.length}`, ok === rows.length ? 'success' : 'error')
    if (ok === rows.length) onClose()
  }

  return (
    <Sheet
      open
      title={`Add ${files.length} photo${files.length === 1 ? '' : 's'}`}
      onClose={running ? undefined : onClose}
      footer={
        <Button className="w-full" onClick={run} disabled={running}>
          {running ? 'Uploading…' : `Upload ${rows.filter((r) => r.status !== 'done').length}`}
        </Button>
      }
    >
      {newParts.length > 0 && (
        <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          {newParts.length === 1 ? 'One new part' : `${newParts.length} new parts`} will be added and flagged{' '}
          <strong>Needs part number</strong>: {newParts.join(', ')}.
        </p>
      )}
      <div className="space-y-3">
        {rows.map((r, i) => (
          <div key={i} className="flex gap-3 rounded-xl bg-white p-2 ring-1 ring-slate-200">
            <img src={urls[i]} alt="" className="size-20 shrink-0 rounded-lg object-cover" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="truncate text-xs text-slate-500">{r.file.name}</div>
              <select
                className={`${inputClass} min-h-10 py-1 text-sm`}
                value={r.target}
                disabled={running || r.status === 'done'}
                onChange={(e) => set(i, { target: e.target.value })}
                aria-label="Part"
              >
                <option value={NEW}>+ New part…</option>
                {parts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.sku ? ` (${p.sku})` : ''}
                  </option>
                ))}
              </select>
              {r.target === NEW && (
                <input
                  className={`${inputClass} min-h-10 py-1 text-sm`}
                  value={r.newName}
                  disabled={running}
                  onChange={(e) => set(i, { newName: e.target.value })}
                  placeholder="New part name"
                />
              )}
              <div className="flex items-center gap-3 text-sm">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" className="size-4" checked={r.kind === 'diagram'} disabled={running} onChange={(e) => set(i, { kind: e.target.checked ? 'diagram' : 'photo' })} />
                  Spec drawing
                </label>
                {r.status === 'uploading' && <Badge tone="blue">Uploading…</Badge>}
                {r.status === 'done' && <Badge tone="green">Done</Badge>}
                {r.status === 'error' && <Badge tone="redSoft">{r.error || 'Failed'}</Badge>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  )
}
