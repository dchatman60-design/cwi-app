import { PART_BUCKET, partForItem, useParts } from '../lib/parts'
import SignedImage from './SignedImage'

/**
 * The Parts Library photo for a quote line or catalog product (main photo,
 * else first spec drawing). Renders nothing when the library has none.
 * `eager` for printable pages (PDFs need the image loaded, with CORS).
 */
export default function PartPhoto({ item, className = 'size-12', eager = false, fallback = null }) {
  const { data: parts } = useParts()
  const part = partForItem(item, parts || [])
  const img = part && (part.photos[0] || part.diagrams[0])
  if (!img) return fallback
  return (
    <SignedImage
      eager={eager}
      bucket={PART_BUCKET}
      path={img.storage_path}
      alt={part.name}
      className={`shrink-0 rounded-md object-cover ring-1 ring-slate-200 ${className}`}
    />
  )
}

/** Photos of the library parts among `items`, once each, with their plain names. */
export function PartPhotoStrip({ items, eager = false, size = 'h-24 w-20', caption = true }) {
  const { data: parts } = useParts()
  const seen = new Map()
  for (const it of items || []) {
    const part = partForItem(it, parts || [])
    const img = part && (part.photos[0] || part.diagrams[0])
    if (img && !seen.has(part.id)) seen.set(part.id, { part, img })
  }
  if (!seen.size) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {[...seen.values()].map(({ part, img }) => (
        <figure key={part.id} className="w-20">
          <SignedImage eager={eager} bucket={PART_BUCKET} path={img.storage_path} alt={part.name} className={`rounded-md object-cover ring-1 ring-slate-200 ${size}`} />
          {caption && <figcaption className="mt-0.5 text-[10px] leading-tight text-slate-600">{part.name.charAt(0).toUpperCase() + part.name.slice(1)}</figcaption>}
        </figure>
      ))}
    </div>
  )
}
