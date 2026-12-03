// Work diagram for one window on the cut sheet: a front view of the casement
// sash(es) and screen, and a cross-section of the weatherstrip slot showing
// the work — new weatherstrip, adhesive securing the original weatherstrip in
// the screen frame slot, a new screen brush. Read from the window's scope and
// notes, so it follows what is quoted. Plain words only.

const INK = '#0f172a'
const MUTED = '#64748b'
const LINE = '#cbd5e1'
const SEAL = '#2563eb'
const GLUE = '#ea580c'
const BRUSH = '#7c3aed'
const FRAME = '#5b4636'
const GLASS = '#e0f2fe'
const FONT = 'Helvetica, Arial, sans-serif'

export function windowFeatures(opening, lines) {
  const scope = lines.join(' \n ').toLowerCase()
  const name = String(opening.opening_name || '').toLowerCase()
  const notes = String(opening.notes || '').toLowerCase()
  const latest = notes.split(/survey/)[0] // newest note comes first
  const noScreen = /no screens?/.test(latest) || (!/with screens?|w\/screen/.test(latest) && /no screens?/.test(notes))
  const screen = !noScreen && (/screen/.test(scope) || /with screens?|w\/screen/.test(notes))
  const newWs = /(new|replace)[^.|]*weatherstrip/.test(scope)
  return {
    sashes: /double|pair|french|\(2\)|\(4\)|windows/.test(name) ? 2 : 1,
    arched: /arch/.test(name),
    screen,
    noScreen,
    adhesive: /adhesive/.test(scope),
    newWs,
    // Which sash gets new weatherstrip when only one does
    newWsWhere: /right side/.test(scope) ? 'right' : /closest to the bed/.test(scope) ? 'left' : 'all',
    brush: /brush/.test(scope),
    center: /center/.test(scope),
  }
}

const Balloon = ({ x, y, n, color }) => (
  <g>
    <circle cx={x} cy={y} r="9" fill="#fff" stroke={color} strokeWidth="2" />
    <text x={x} y={y + 4} fontFamily={FONT} fontSize="11" fontWeight="700" fill={color} textAnchor="middle">
      {n}
    </text>
  </g>
)

export default function WindowDiagram({ opening, lines }) {
  const f = windowFeatures(opening, lines)
  if (!f.adhesive && !f.newWs && !f.brush && !f.center) return null

  const key = []
  const add = (id, on, color, label, where) => on && key.push({ id, n: key.length + 1, color, label, where })
  add(
    'ws',
    f.newWs,
    SEAL,
    'New weatherstripping',
    f.newWsWhere === 'right' ? 'Around the right side sash only' : f.newWsWhere === 'left' ? 'Around the window closest to the bed only' : f.center ? 'At the center where the sashes meet' : 'Around each sash',
  )
  add(
    'glue',
    f.adhesive,
    GLUE,
    'Adhesive',
    f.screen ? 'Secures the original weatherstripping in the screen frame slot' : 'Secures the original weatherstripping in its slot',
  )
  add('brush', f.brush, BRUSH, 'Screen bottom brush', 'Replaced along the bottom of the pull-down screen')
  const num = (id) => key.find((k) => k.id === id)?.n

  // Front view
  const FX = 30
  const FY = 34
  const FW = f.sashes > 1 ? 220 : 150
  const FH = 230
  const gap = 6
  const sashW = (FW - 16 - gap * (f.sashes - 1)) / f.sashes
  const sashes = Array.from({ length: f.sashes }, (_, i) => FX + 8 + i * (sashW + gap))
  const top = FY + 8
  const bottom = FY + FH - 8
  const wsOn = (i) => f.newWs && (f.newWsWhere === 'all' || (f.newWsWhere === 'right' ? i === f.sashes - 1 : i === 0))

  // Section (slot cross-section)
  const SX = Math.max(FX + FW + 80, 330)

  return (
    <figure className="mt-2 break-inside-avoid">
      <svg viewBox="0 0 640 300" className="w-full max-w-2xl rounded-md bg-white ring-1 ring-slate-200" role="img" aria-label={`Work diagram for ${opening.opening_name}`}>
        <text x={FX} y="14" fontFamily={FONT} fontSize="11" fontWeight="700" fill={INK}>
          FRONT VIEW
        </text>
        <text x={FX} y="27" fontFamily={FONT} fontSize="10" fill={MUTED}>
          From inside{f.screen ? ' · with pull-down screen' : f.noScreen ? ' · no screen' : ''}
        </text>
        {/* frame */}
        <rect x={FX} y={FY} width={FW} height={FH} fill="#f8fafc" stroke={FRAME} strokeWidth="4" rx={f.arched ? 0 : 2} />
        {sashes.map((x, i) => (
          <g key={i}>
            <rect x={x} y={top} width={sashW} height={bottom - top} fill={GLASS} stroke={FRAME} strokeWidth="3" />
            {/* divided lites */}
            <line x1={x + sashW / 2} y1={top} x2={x + sashW / 2} y2={bottom} stroke={FRAME} strokeWidth="1.5" />
            {[1, 2].map((r) => (
              <line key={r} x1={x} y1={top + ((bottom - top) * r) / 3} x2={x + sashW} y2={top + ((bottom - top) * r) / 3} stroke={FRAME} strokeWidth="1.5" />
            ))}
            {/* casement handle */}
            <rect x={f.sashes > 1 ? (i === 0 ? x + sashW - 7 : x + 3) : x + sashW - 7} y={(top + bottom) / 2 - 8} width="4" height="16" fill={FRAME} />
            {wsOn(i) && <rect x={x - 3} y={top - 3} width={sashW + 6} height={bottom - top + 6} fill="none" stroke={SEAL} strokeWidth="3" />}
          </g>
        ))}
        {f.center && f.sashes > 1 && <line x1={FX + FW / 2} y1={top} x2={FX + FW / 2} y2={bottom} stroke={SEAL} strokeWidth="4" />}
        {/* screen cassette and pulled-down screen */}
        {f.screen && (
          <g>
            <rect x={FX + 2} y={FY + 2} width={FW - 4} height="10" fill="#e2e8f0" stroke={MUTED} />
            <rect x={FX + 6} y={FY + 12} width={FW - 12} height={FH - 20} fill="url(#mesh)" stroke={MUTED} strokeDasharray="4 3" />
            {f.adhesive &&
              Array.from({ length: 14 }, (_, i) => (
                <g key={i}>
                  <circle cx={FX + 6} cy={FY + 18 + (i * (FH - 30)) / 13} r="2" fill={GLUE} />
                  <circle cx={FX + FW - 6} cy={FY + 18 + (i * (FH - 30)) / 13} r="2" fill={GLUE} />
                </g>
              ))}
            {f.brush && <line x1={FX + 6} y1={FY + FH - 8} x2={FX + FW - 6} y2={FY + FH - 8} stroke={BRUSH} strokeWidth="4" />}
          </g>
        )}
        {!f.screen && f.adhesive &&
          Array.from({ length: 12 }, (_, i) => <circle key={i} cx={FX + 4} cy={FY + 14 + (i * (FH - 28)) / 11} r="2" fill={GLUE} />)}
        <defs>
          <pattern id="mesh" width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M0 0 L6 6 M6 0 L0 6" stroke={LINE} strokeWidth="0.6" />
          </pattern>
        </defs>
        {/* balloons */}
        {num('ws') && <Balloon x={f.newWsWhere === 'left' ? FX - 14 : FX + FW + 14} y={FY + 60} n={num('ws')} color={SEAL} />}
        {num('glue') && <Balloon x={FX + FW + 14} y={FY + 120} n={num('glue')} color={GLUE} />}
        {num('brush') && <Balloon x={FX + FW + 14} y={FY + FH - 8} n={num('brush')} color={BRUSH} />}

        {/* Cross-section of the slot */}
        {(f.adhesive || f.newWs) && (
          <g>
            <text x={SX} y="14" fontFamily={FONT} fontSize="11" fontWeight="700" fill={INK}>
              {f.screen ? 'SCREEN FRAME SLOT' : 'WEATHERSTRIP SLOT'}
            </text>
            <text x={SX} y="27" fontFamily={FONT} fontSize="10" fill={MUTED}>
              Cross-section
            </text>
            {/* frame profile with kerf slot */}
            <path d={`M ${SX + 20} 60 h 140 v 140 h -140 z`} fill="#e7e1d8" stroke={FRAME} strokeWidth="2" />
            <rect x={SX + 80} y="60" width="18" height="70" fill="#fff" stroke={FRAME} strokeWidth="2" />
            {/* weatherstrip: fin in the slot, bulb/pile outside */}
            <rect x={SX + 86} y="66" width="6" height="62" fill={f.newWs ? SEAL : '#475569'} />
            <ellipse cx={SX + 89} cy="52" rx="16" ry="10" fill={f.newWs ? SEAL : '#475569'} opacity="0.85" />
            {f.adhesive && (
              <g>
                <rect x={SX + 81} y="70" width="4" height="56" fill={GLUE} />
                <rect x={SX + 93} y="70" width="4" height="56" fill={GLUE} />
              </g>
            )}
            <text x={SX + 20} y="222" fontFamily={FONT} fontSize="10" fill={MUTED}>
              {f.screen ? 'Screen frame' : 'Window frame'}
            </text>
            {num('glue') && (
              <g>
                <line x1={SX + 97} y1="100" x2={SX + 190} y2="120" stroke={GLUE} />
                <Balloon x={SX + 198} y={122} n={num('glue')} color={GLUE} />
                <text x={SX + 212} y="126" fontFamily={FONT} fontSize="10" fill={GLUE}>
                  adhesive bead in slot
                </text>
              </g>
            )}
            <line x1={SX + 104} y1="50" x2={SX + 190} y2="60" stroke={f.newWs ? SEAL : MUTED} />
            {num('ws') ? (
              <Balloon x={SX + 198} y={62} n={num('ws')} color={SEAL} />
            ) : (
              <text x={SX + 194} y="64" fontFamily={FONT} fontSize="10" fill={MUTED}>
                original weatherstrip, kept
              </text>
            )}
          </g>
        )}
      </svg>
      <ol className="mt-1 grid gap-x-6 gap-y-0.5 text-xs sm:grid-cols-2">
        {key.map((k) => (
          <li key={k.n} className="flex gap-1.5">
            <span className="mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: k.color }}>
              {k.n}
            </span>
            <span>
              <span className="font-semibold">{k.label}</span>
              <span className="text-slate-600"> — {k.where}</span>
            </span>
          </li>
        ))}
      </ol>
      <figcaption className="text-[10px] text-slate-500">Diagram for illustration; not to scale.</figcaption>
    </figure>
  )
}
