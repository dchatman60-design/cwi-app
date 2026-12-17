// Work diagram for one door on the cut sheet: a front view of the door with
// where each part goes, and a side section of the door bottom (threshold,
// sweep, sill cover). Drawn in code from the door's quote lines, scope and
// measurements, so it always matches what is being quoted. Plain names only —
// no brands or part numbers.

import { formatMeasurement } from '../../lib/format'
import { hasValue } from '../Drawing/measurementParts'
import { doorsIn } from '../Openings/openings'
import WindowDiagram from './WindowDiagram'

const INK = '#0f172a'
const MUTED = '#64748b'
const LINE = '#cbd5e1'
const SEAL = '#2563eb'
const SWEEP = '#ea580c'
const SMOKE = '#7c3aed'
const BRASS = '#b8913f'
const BRASS_DARK = '#8a6a2a'
const BRONZE = '#5b4636'
const BRONZE_DARK = '#3b2d22'
const WOOD = '#d6b98c'
const GLASS = '#e0f2fe'
const FONT = 'Helvetica, Arial, sans-serif'

// Threshold and sill cover are drawn in the color of the metal being quoted
const METALS = {
  brass: { fill: BRASS, line: BRASS_DARK },
  bronze: { fill: BRONZE, line: BRONZE_DARK },
  other: { fill: '#94a3b8', line: MUTED },
}

const has = (re, ...texts) => texts.some((t) => re.test(t))

/** What work this door gets, read from its material rows and scope lines. */
export function doorFeatures(opening, rows, lines) {
  const rowText = rows.map((r) =>
    `${r.material || ''} ${r.part?.name || ''} ${r.part?.category || ''}`.toLowerCase().replace(/threshold insert/g, /^q10[23]/i.test(r.sku || '') ? 'kerf-in weatherstrip' : 'threshold insert'),
  )
  const scope = lines.join(' \n ').toLowerCase()
  const find = (re) => rows.find((r, i) => re.test(rowText[i]))
  const label = (row, fallback) =>
    row
      ? [row.material, row.finish && !String(row.material || '').toLowerCase().includes(row.finish.toLowerCase()) && row.finish.toLowerCase()]
          .filter(Boolean)
          .join(', ')
      : fallback
  // Solid brass stays brass even in a bronze finish; null when nothing names a metal
  const metalIn = (text) => (/brass/i.test(text) ? 'brass' : /bronze/i.test(text) ? 'bronze' : /alumin|anodized|black|white/i.test(text) ? 'other' : null)
  const metalOf = (row) => metalIn(`${row?.material || ''} ${row?.finish || ''} ${row?.part?.material || ''}`)

  const interlockRow = find(/interlock(ing)? (metal )?weatherstrip|interlocking door seal, brass/)
  const seal = rows.find((r, i) => r !== interlockRow && /weatherstrip|door seal|q-lon/.test(rowText[i]))
  // The catalog names sill covers "Threshold … - Sill Cover"; never take one for the threshold itself
  const threshold = rows.find((r, i) => /threshold(?! insert)/.test(rowText[i]) && !/sweep|brush|sill cover/.test(rowText[i]))
  const insert = find(/threshold insert/)
  const sill = find(/sill cover/)
  const sweep = find(/sweep|door bottom|brush/)
  const bulb = find(/bulb/) || null
  const smoke = find(/smoke/) || null
  const dado = has(/dado/, scope)
  // Concealed only when the work calls for it (a fire-rated door may get a surface sweep)
  const concealed = dado || has(/concealed|rout/, scope)

  const thresholdMetal = has(/brass threshold/, scope) ? 'brass' : metalOf(threshold) || 'other'
  const sillMetal = has(/brass sill cover/, scope) ? 'brass' : metalOf(sill) || metalIn(opening.finish || '') || (threshold ? thresholdMetal : 'other')

  return {
    leaves: Math.max(1, doorsIn(opening) || 1),
    dutch: /dutch/i.test(opening.opening_name || ''),
    outswing: /outswing|swings? out|opens out/i.test(`${opening.opening_name || ''} ${opening.notes || ''} ${scope}`),
    inswing: /inswing|swings? in\b|opens in\b/i.test(`${opening.opening_name || ''} ${opening.notes || ''} ${scope}`),
    cornerPads: has(/corner pad/, scope),
    window: has(/window/, scope),
    windowSeal: has(/weatherstrip the operable window|window in the upper half/, scope),
    interlock: interlockRow ? { label: label(interlockRow, 'Interlocking weatherstrip') } : null,
    seal: seal || (!interlockRow && has(/weatherstrip/, scope)) ? { label: label(seal, 'Weatherstripping') } : null,
    threshold: threshold
      ? { label: label(threshold, 'Threshold'), metal: thresholdMetal, isNew: true }
      : insert
        ? { label: label(insert, 'Threshold insert'), metal: 'other', isNew: true, insert: true }
        : has(/threshold/, scope.replace(/[^.]*(clear the floor and threshold|against the threshold)[^.]*\./g, ''))
          ? { label: has(/caulk/, scope) ? 'Existing threshold, caulked and sealed' : 'Threshold', metal: 'other', isNew: false }
          : null,
    sill: sill || has(/sill cover/, scope) ? { label: label(sill, 'Sill cover'), metal: sillMetal } : null,
    sweep: sweep || has(/sweep|brush seal|door bottom|bottom weatherstrip/, scope) ? { label: label(sweep, concealed ? 'Concealed brush sweep' : 'Door sweep'), concealed, dado } : null,
    bulb: bulb || has(/bulb seal/, scope) ? { label: label(bulb, 'Bulb seal') } : null,
    smoke: smoke || has(/smoke seal/, scope) ? { label: label(smoke, 'Smoke seal') } : null,
  }
}

function measure(list, part, dim) {
  const m = (list || []).find((x) => hasValue(x) && x.component === part && String(x.dimension || '').toLowerCase().includes(dim))
  return m ? formatMeasurement(m.value_confirmed, m.unit) : null
}

const Balloon = ({ x, y, n, color }) => (
  <g>
    <circle cx={x} cy={y} r="9" fill="#fff" stroke={color} strokeWidth="2" />
    <text x={x} y={y + 4} fontFamily={FONT} fontSize="11" fontWeight="700" fill={color} textAnchor="middle">
      {n}
    </text>
  </g>
)

/** Front view + door-bottom section, with a numbered key. */
export default function WorkDiagram({ opening, rows, lines, measurements }) {
  if (opening.opening_type === 'window') return <WindowDiagram opening={opening} lines={lines} />
  const f = doorFeatures(opening, rows, lines)
  if (!f.seal && !f.interlock && !f.threshold && !f.sill && !f.sweep && !f.bulb && !f.smoke && !f.cornerPads) return null

  const thColor = METALS[f.threshold?.metal || 'other']
  const sillColor = METALS[f.sill?.metal || 'other']

  // Numbered key, in install order
  const key = []
  const add = (id, feat, color, where) => feat && key.push({ id, n: key.length + 1, color, label: feat.label, where })
  add('interlock', f.interlock, BRASS_DARK, 'Head and both jambs; strips on the door and frame engage when closed')
  add('seal', f.seal, SEAL, f.interlock ? (f.dutch ? 'Between the top and bottom halves' : 'Head and both jambs') : f.dutch ? 'Head, both jambs and between the top and bottom halves' : 'Head and both jambs')
  add('smoke', f.smoke, SMOKE, 'Frame stops, head and jambs')
  add('threshold', f.threshold, thColor.line, f.threshold?.isNew ? 'Full width at the floor' : 'At the floor')
  add('sill', f.sill, sillColor.line, 'Over the floor edge outside the threshold')
  add('sweep', f.sweep, SWEEP, f.sweep?.dado ? 'Set into a dado cut in the bottom of the door; hidden from view' : f.sweep?.concealed ? 'Set into a channel routed in the bottom of the door; hidden from view' : 'Bottom of the door')
  add('bulb', f.bulb, SEAL, 'Across the threshold')
  add('pads', f.cornerPads ? { label: 'Corner pads' } : null, SMOKE, 'Top and bottom corners of each panel, where the panels meet the frame')
  if (f.window && f.windowSeal) key.push({ id: 'window', n: key.length + 1, color: SEAL, label: 'Window weatherstripping', where: 'Around the operable window in the top half' })
  const num = (id) => key.find((k) => k.id === id)?.n

  // ---- Front view geometry
  const FX = 30
  const FY = 28
  const FW = f.leaves > 1 ? 230 : 170
  const FH = 250
  const floor = FY + FH
  const leafGap = 4
  const leafW = (FW - 12 - leafGap * (f.leaves - 1)) / f.leaves
  const leaves = Array.from({ length: f.leaves }, (_, i) => FX + 6 + i * (leafW + leafGap))
  const leafTop = FY + 6
  const leafBottom = floor - 8
  const midY = (leafTop + leafBottom) / 2
  const width = measure(measurements, 'door', 'width') || measure(measurements, 'opening', 'width')
  const height = measure(measurements, 'door', 'height') || measure(measurements, 'opening', 'height')

  // ---- Section geometry (door bottom, side view: inside left, outside right)
  const SX = FX + FW + 70
  const sFloor = 232
  const doorL = SX + 95
  const doorR = doorL + 30
  const doorBot = sFloor - 18
  const thL = SX + 62
  const thR = SX + 162

  return (
    <figure className="mt-2 break-inside-avoid">
      <svg viewBox="0 0 640 300" className="w-full max-w-2xl rounded-md bg-white ring-1 ring-slate-200" role="img" aria-label={`Work diagram for ${opening.opening_name}`}>
        {/* ---------------- FRONT VIEW ---------------- */}
        <text x={FX} y="18" fontFamily={FONT} fontSize="11" fontWeight="700" fill={INK}>
          FRONT VIEW (FROM OUTSIDE){f.outswing ? ' · OUTSWING' : f.inswing ? ' · INSWING' : ''}
        </text>
        {/* frame */}
        <rect x={FX} y={FY} width={FW} height={FH} fill="#f8fafc" stroke={INK} strokeWidth="2" />
        {leaves.map((x, i) => (
          <g key={i}>
            <rect x={x} y={leafTop} width={leafW} height={leafBottom - leafTop} fill="#fff" stroke={INK} strokeWidth="1.5" />
            {/* panel lines */}
            <rect x={x + 10} y={leafTop + 12} width={leafW - 20} height={(leafBottom - leafTop) * 0.36} fill="none" stroke={LINE} />
            <rect x={x + 10} y={midY + 14} width={leafW - 20} height={(leafBottom - leafTop) * 0.36} fill="none" stroke={LINE} />
            {/* knob */}
            <circle cx={f.leaves > 1 ? (i % 2 ? x + 8 : x + leafW - 8) : x + leafW - 12} cy={midY + 6} r="3.5" fill={BRONZE} />
            {f.dutch && <line x1={x} y1={midY} x2={x + leafW} y2={midY} stroke={INK} strokeWidth="1.5" />}
            {f.cornerPads &&
              [[x, leafTop], [x + leafW - 7, leafTop], [x, leafBottom - 7], [x + leafW - 7, leafBottom - 7]].map(([px, py], j) => (
                <rect key={j} x={px} y={py} width="7" height="7" fill={SMOKE} />
              ))}
            {f.window && (
              <rect x={x + 16} y={leafTop + 18} width={leafW - 32} height={midY - leafTop - 36} fill={GLASS} stroke={f.windowSeal ? SEAL : MUTED} strokeWidth={f.windowSeal ? 3 : 1} />
            )}
            {/* sweep */}
            {f.sweep && (f.sweep.concealed ? (
              <line x1={x + 4} y1={leafBottom - 3} x2={x + leafW - 4} y2={leafBottom - 3} stroke={SWEEP} strokeWidth="2.5" strokeDasharray="5 3" />
            ) : (
              <rect x={x + 2} y={leafBottom - 8} width={leafW - 4} height="6" fill={SWEEP} opacity="0.85" />
            ))}
          </g>
        ))}
        {/* weatherstrip: head and jambs (and the dutch split) */}
        {f.seal && (
          <>
            <polyline points={`${FX + 3},${floor - 2} ${FX + 3},${FY + 3} ${FX + FW - 3},${FY + 3} ${FX + FW - 3},${floor - 2}`} fill="none" stroke={SEAL} strokeWidth="4" />
            {f.dutch && leaves.map((x, i) => <line key={i} x1={x + 2} y1={midY + 2} x2={x + leafW - 2} y2={midY + 2} stroke={SEAL} strokeWidth="3" />)}
            {f.leaves > 1 && <line x1={FX + FW / 2} y1={leafTop} x2={FX + FW / 2} y2={leafBottom} stroke={SEAL} strokeWidth="3" />}
          </>
        )}
        {f.interlock && (
          <polyline points={`${FX + 6},${floor - 2} ${FX + 6},${FY + 6} ${FX + FW - 6},${FY + 6} ${FX + FW - 6},${floor - 2}`} fill="none" stroke={BRASS} strokeWidth="3" />
        )}
        {f.smoke && (
          <polyline points={`${FX + 8},${floor - 2} ${FX + 8},${FY + 8} ${FX + FW - 8},${FY + 8} ${FX + FW - 8},${floor - 2}`} fill="none" stroke={SMOKE} strokeWidth="2" strokeDasharray="2 3" />
        )}
        {/* threshold + sill cover */}
        {f.threshold && <rect x={FX - 4} y={floor - 6} width={FW + 8} height="8" fill={thColor.fill} stroke={thColor.line} />}
        {f.sill && <rect x={FX - 12} y={floor + 2} width={FW + 24} height="6" fill={sillColor.fill} stroke={sillColor.line} />}
        {f.bulb && Array.from({ length: 9 }, (_, i) => <circle key={i} cx={FX + 12 + (i * (FW - 24)) / 8} cy={floor - 8} r="2.5" fill="none" stroke={SEAL} strokeWidth="1.5" />)}
        <line x1="10" y1={floor + 8} x2={FX + FW + 30} y2={floor + 8} stroke={INK} strokeWidth="1" />
        {/* balloons */}
        {num('seal') && <Balloon x={FX + FW + 14} y={FY + 60} n={num('seal')} color={SEAL} />}
        {num('interlock') && <Balloon x={FX + FW + 14} y={FY + 130} n={num('interlock')} color={BRASS_DARK} />}
        {num('smoke') && <Balloon x={FX + FW + 14} y={FY + 100} n={num('smoke')} color={SMOKE} />}
        {num('threshold') && <Balloon x={FX + FW + 14} y={floor - 10} n={num('threshold')} color={thColor.line} />}
        {num('sill') && <Balloon x={FX - 16} y={floor - 14} n={num('sill')} color={sillColor.line} />}
        {num('sweep') && <Balloon x={FX + FW / 2} y={leafBottom - 22} n={num('sweep')} color={SWEEP} />}
        {num('pads') && <Balloon x={FX + FW + 14} y={FY + 18} n={num('pads')} color={SMOKE} />}
        {num('bulb') && <Balloon x={FX + FW / 2 + 26} y={leafBottom - 22} n={num('bulb')} color={SEAL} />}
        {num('window') && <Balloon x={leaves[0] + leafW / 2} y={leafTop + 40} n={num('window')} color={SEAL} />}
        {/* sizes */}
        {width && (
          <text x={FX + FW / 2} y={floor + 34} fontFamily={FONT} fontSize="11" fill={MUTED} textAnchor="middle">
            Door width {width}
          </text>
        )}
        {height && (
          <text x="14" y={FY + FH / 2} fontFamily={FONT} fontSize="11" fill={MUTED} textAnchor="middle" transform={`rotate(-90 14 ${FY + FH / 2})`}>
            Door height {height}
          </text>
        )}

        {/* ---------------- SECTION ---------------- */}
        {(f.threshold || f.sill || f.sweep || f.bulb) && (
          <g>
            <text x={SX} y="18" fontFamily={FONT} fontSize="11" fontWeight="700" fill={INK}>DOOR BOTTOM DETAIL (SIDE VIEW)</text>
            <text x={SX} y="34" fontFamily={FONT} fontSize="10" fill={MUTED}>INSIDE</text>
            <text x={SX + 240} y="34" fontFamily={FONT} fontSize="10" fill={MUTED} textAnchor="end">OUTSIDE</text>
            {/* floor */}
            <rect x={SX} y={sFloor} width="240" height="34" fill="#e2e8f0" />
            <rect x={SX} y={sFloor - 6} width={thL - SX + 6} height="6" fill={WOOD} stroke="#a8875a" strokeWidth="0.5" />
            {/* door slab */}
            <rect x={doorL} y="48" width={doorR - doorL} height={doorBot - 48} fill="#fff" stroke={INK} strokeWidth="1.5" />
            <text x={(doorL + doorR) / 2} y="110" fontFamily={FONT} fontSize="10" fill={MUTED} textAnchor="middle" transform={`rotate(-90 ${(doorL + doorR) / 2} 110)`}>DOOR</text>
            {/* threshold */}
            {f.threshold && (
              <polygon
                points={`${thL},${sFloor} ${thL + 18},${sFloor - 13} ${thR - 18},${sFloor - 13} ${thR},${sFloor}`}
                fill={thColor.fill}
                stroke={thColor.line}
              />
            )}
            {f.threshold && f.threshold.metal !== 'other' && /water return/i.test(f.threshold.label) && (
              <polyline points={`${thR - 18},${sFloor - 13} ${thR - 10},${sFloor - 19}`} stroke={thColor.line} strokeWidth="3" fill="none" />
            )}
            {/* sweep */}
            {f.sweep && (f.sweep.concealed ? (
              <g>
                <rect x={doorL + 9} y={doorBot - 16} width="12" height="16" fill="#fff" stroke={SWEEP} strokeDasharray="3 2" />
                {Array.from({ length: 6 }, (_, i) => (
                  <line key={i} x1={doorL + 10 + i * 2} y1={doorBot - 12} x2={doorL + 10 + i * 2} y2={sFloor - 13} stroke={SWEEP} strokeWidth="1.2" />
                ))}
              </g>
            ) : (
              <g>
                <rect x={doorR} y={doorBot - 18} width="7" height="18" fill={SWEEP} />
                {Array.from({ length: 4 }, (_, i) => (
                  <line key={i} x1={doorR + 1 + i * 2} y1={doorBot} x2={doorR + 1 + i * 2} y2={sFloor - 13} stroke={SWEEP} strokeWidth="1.2" />
                ))}
              </g>
            ))}
            {f.bulb && <circle cx={doorR + 6} cy={sFloor - 17} r="5" fill="none" stroke={SEAL} strokeWidth="2" />}
            {/* sill cover */}
            {f.sill && (
              <polyline points={`${thR - 2},${sFloor - 3} ${SX + 230},${sFloor - 3} ${SX + 230},${sFloor + 8}`} fill="none" stroke={sillColor.line} strokeWidth="4" />
            )}
            {/* leaders */}
            {num('sweep') && (
              <g>
                <line x1={doorL + 15} y1={doorBot - 6} x2={doorL - 40} y2={doorBot - 50} stroke={SWEEP} />
                <Balloon x={doorL - 46} y={doorBot - 56} n={num('sweep')} color={SWEEP} />
                {f.sweep.concealed && (
                  <text x={doorL - 46} y={doorBot - 70} fontFamily={FONT} fontSize="10" fill={SWEEP} textAnchor="middle">{f.sweep.dado ? 'dado cut' : 'hidden in door'}</text>
                )}
              </g>
            )}
            {num('threshold') && (
              <g>
                <line x1={(thL + thR) / 2 + 20} y1={sFloor - 8} x2={thR + 30} y2={sFloor - 60} stroke={thColor.line} />
                <Balloon x={thR + 36} y={sFloor - 66} n={num('threshold')} color={thColor.line} />
              </g>
            )}
            {num('sill') && (
              <g>
                <line x1={SX + 210} y1={sFloor - 3} x2={SX + 222} y2={sFloor - 36} stroke={sillColor.line} />
                <Balloon x={SX + 226} y={sFloor - 44} n={num('sill')} color={sillColor.line} />
              </g>
            )}
            {num('bulb') && (
              <g>
                <line x1={doorR + 10} y1={sFloor - 20} x2={doorR + 30} y2={sFloor - 96} stroke={SEAL} />
                <Balloon x={doorR + 34} y={sFloor - 104} n={num('bulb')} color={SEAL} />
              </g>
            )}
            <text x={SX} y={sFloor + 26} fontFamily={FONT} fontSize="10" fill={MUTED}>Floor</text>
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
              <span className="font-semibold">{k.label.charAt(0).toUpperCase() + k.label.slice(1)}</span>
              <span className="text-slate-600"> — {k.where}</span>
            </span>
          </li>
        ))}
      </ol>
      <figcaption className="text-[10px] text-slate-500">Diagram for illustration; not to scale. Final fit is field measured.</figcaption>
    </figure>
  )
}
