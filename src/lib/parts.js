// Parts library — photos and spec diagrams of the parts CWI installs.
// Own tables (parts, part_photos) and own private bucket (part-photos).
// A part can be a Pemko catalog product, a custom piece, or something not yet
// identified (needs_part_number). Part numbers are internal: customer-facing
// pages show the part's plain name only.

import { useEffect, useState } from 'react'
import { removeFiles, supabase } from './supabase'
import { must, mustDelete } from './useQuery'

export const PART_BUCKET = 'part-photos'
export const PART_SELECT = '*, photos:part_photos(*), product:product_id(id, sku, description, list_price, uom)'
export const PART_CATEGORIES = ['Threshold', 'Sweep', 'Weatherstrip', 'Seal', 'Sill cover', 'Astragal', 'Hardware', 'Other']
export const PARTS_CHANGED_EVENT = 'cwi:parts-changed'

const safeName = (name) => name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80) || 'file'
const byOrder = (a, b) => a.sort_order - b.sort_order || String(a.created_at).localeCompare(String(b.created_at))

function tidy(part) {
  const photos = [...(part.photos || [])].sort(byOrder)
  return {
    ...part,
    photos: photos.filter((p) => p.kind === 'photo'),
    diagrams: photos.filter((p) => p.kind === 'diagram'),
  }
}

export async function fetchParts() {
  const rows = must(await supabase.from('parts').select(PART_SELECT).order('name'))
  return rows.map(tidy)
}

// One shared copy of the library for every screen (lists show a photo per row)
let store = { data: undefined, error: null, loading: false }
let inflight = null
const subscribers = new Set()
const publish = (next) => {
  store = { ...store, ...next }
  subscribers.forEach((fn) => fn(store))
}
function loadParts() {
  if (inflight) return inflight
  publish({ loading: true })
  inflight = fetchParts()
    .then((data) => publish({ data, error: null, loading: false }))
    .catch((error) => publish({ error, loading: false }))
    .finally(() => {
      inflight = null
    })
  return inflight
}
if (typeof window !== 'undefined') window.addEventListener(PARTS_CHANGED_EVENT, () => loadParts())

/** All parts with their photos, shared across the app. Reloads when any part changes. */
export function useParts() {
  const [state, setState] = useState(store)
  useEffect(() => {
    subscribers.add(setState)
    setState(store)
    if (store.data === undefined && !inflight) loadParts()
    return () => subscribers.delete(setState)
  }, [])
  return { ...state, reload: loadParts }
}

export const notifyPartsChanged = () => window.dispatchEvent(new Event(PARTS_CHANGED_EVENT))

export async function savePart(part, userId = null) {
  const fields = {
    name: part.name?.trim(),
    sku: part.sku?.trim() || null,
    product_id: part.product_id || null,
    needs_part_number: !!part.needs_part_number,
    category: part.category || null,
    material: part.material?.trim() || null,
    finish: part.finish?.trim() || null,
    description: part.description?.trim() || null,
    notes: part.notes?.trim() || null,
    aliases: (part.aliases || []).map((a) => a.trim()).filter(Boolean),
    updated_at: new Date().toISOString(),
  }
  if (!fields.name) throw new Error('Give the part a name.')
  const q = part.id
    ? supabase.from('parts').update(fields).eq('id', part.id)
    : supabase.from('parts').insert({ ...fields, created_by: userId })
  const row = must(await q.select(PART_SELECT).single())
  notifyPartsChanged()
  return tidy(row)
}

export async function deletePart(part) {
  const paths = [...(part.photos || []), ...(part.diagrams || [])].map((p) => p.storage_path)
  mustDelete(await supabase.from('parts').delete().eq('id', part.id).select('id'), 'this part')
  if (paths.length) await removeFiles(PART_BUCKET, paths).catch((e) => console.error(e))
  notifyPartsChanged()
}

/** Upload one photo or diagram for a part. */
export async function uploadPartFile(partId, file, { kind = 'photo', userId = null, sortOrder = 0 } = {}) {
  const path = `${partId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName(file.name || 'photo.jpg')}`
  const { error } = await supabase.storage
    .from(PART_BUCKET)
    .upload(path, file, { contentType: file.type || 'image/jpeg', upsert: false })
  if (error) throw error
  const row = must(
    await supabase
      .from('part_photos')
      .insert({
        part_id: partId,
        kind,
        storage_path: path,
        file_name: file.name || null,
        content_type: file.type || null,
        sort_order: sortOrder,
        uploaded_by: userId,
      })
      .select()
      .single(),
  )
  notifyPartsChanged()
  return row
}

export async function deletePartFile(photo) {
  mustDelete(await supabase.from('part_photos').delete().eq('id', photo.id).select('id'), 'this photo')
  await removeFiles(PART_BUCKET, [photo.storage_path]).catch((e) => console.error(e))
  notifyPartsChanged()
}

export async function updatePartFile(photo, change) {
  must(await supabase.from('part_photos').update(change).eq('id', photo.id))
  notifyPartsChanged()
}

// ---------------------------------------------------------------------
// Matching quote lines and file names to parts
// ---------------------------------------------------------------------

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** The library part for a quote line: same catalog product, same part number, or a matching alias. */
export function partForItem(item, parts) {
  if (!item || !parts?.length) return null
  const sku = String(item.sku || '').toUpperCase()
  const desc = norm(item.description)
  return (
    (item.product_id && parts.find((p) => p.product_id === item.product_id)) ||
    (sku && parts.find((p) => String(p.sku || '').toUpperCase() === sku)) ||
    parts.find((p) =>
      (p.aliases || []).some((a) => {
        const n = norm(a)
        return n && (String(a).toUpperCase() === sku || desc === n || desc.startsWith(`${n} `) || desc.includes(n))
      }),
    ) ||
    null
  )
}

/** "Brass-Interlock-Weatherstrip-2.jpg" → "brass interlock weatherstrip" */
export function nameFromFile(fileName) {
  return norm(String(fileName).replace(/\.[a-z0-9]+$/i, '').replace(/[-_ ]\d{1,2}$/, ''))
}

/**
 * Best library part for a file name, by shared words (part name and part
 * number). Returns null when nothing shares at least two words, or the part
 * number.
 */
export function partForFile(fileName, parts) {
  const words = new Set(nameFromFile(fileName).split(' ').filter((w) => w.length > 1))
  let best = null
  let bestScore = 0
  for (const p of parts) {
    if (p.sku && words.has(norm(p.sku))) return p
    const pw = norm(p.name).split(' ').filter((w) => w.length > 1)
    const hits = pw.filter((w) => words.has(w)).length
    const score = hits / Math.max(pw.length, 1) + hits / 100
    if (hits >= 2 && score > bestScore) {
      best = p
      bestScore = score
    }
  }
  return best
}

export function titleFromFile(fileName) {
  const n = nameFromFile(fileName)
  return n ? n.charAt(0).toUpperCase() + n.slice(1) : 'New part'
}
