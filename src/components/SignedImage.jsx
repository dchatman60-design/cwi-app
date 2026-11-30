import { bucketForLayer, getSignedFileUrl } from '../lib/supabase'
import { useQuery } from '../lib/useQuery'

/** Displays an image from a private bucket (pass a drawing `layer` or a `bucket`). */
export default function SignedImage({ layer, bucket, path, alt = '', className = '', link = false, eager = false }) {
  const from = bucket || bucketForLayer(layer)
  const { data: url, error } = useQuery(`signed:${from}:${path}`, () => getSignedFileUrl(from, path))

  if (error) {
    return (
      <div className={`flex items-center justify-center bg-slate-100 text-xs text-slate-500 ${className}`}>
        Image unavailable
      </div>
    )
  }
  if (!url) return <div className={`animate-pulse bg-slate-200 ${className}`} />

  // Eager images carry CORS so they can be drawn into a PDF (cut sheets)
  const img = eager ? (
    <img src={url} alt={alt} crossOrigin="anonymous" className={className} />
  ) : (
    <img src={url} alt={alt} loading="lazy" className={className} />
  )
  return link ? (
    <a href={url} target="_blank" rel="noreferrer">
      {img}
    </a>
  ) : (
    img
  )
}
