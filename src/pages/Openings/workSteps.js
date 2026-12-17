// Detailed "work to be performed" for one door: step-by-step lines written
// from what is actually going on the door (its quote lines and library
// parts), its scope checkboxes, type and finish. The team reviews and edits
// the draft before it is saved; it prints on the proposal and cut sheet.

import { partForItem } from '../../lib/parts'
import { doorsIn } from './openings'

const lower = (s) => String(s || '').toLowerCase()

export { isDetailedScope } from './scope'

/**
 * Draft steps for a door. `items` are its quote lines; `parts` the Parts
 * Library (for plain part names). Returns an array of sentences.
 */
export function buildWorkSteps(opening, items = [], parts = []) {
  const n = doorsIn(opening) || 1
  const many = n > 1
  const door = many ? 'each door' : 'the door'
  const doors = many ? 'doors' : 'door'
  const dutch = /dutch/i.test(opening.opening_name || '')
  const finish = lower(opening.finish)
  const scope = lower((opening.scope_items || []).join(' | '))

  const lines = items.map((i) => {
    const part = partForItem(i, parts)
    // Pemko Q102/Q103 are Q-Lon kerf-in weatherstrip, though the catalog calls them threshold inserts
    const desc = /^q10[23]/i.test(i.sku || '') ? String(i.description || '').replace(/threshold insert/i, 'Q-Lon kerf-in weatherstrip') : i.description
    return { item: i, part, text: lower(`${desc} ${part?.name || ''} ${part?.category || ''}`) }
  })
  const find = (re) => lines.find((l) => re.test(l.text))
  const any = (re) => re.test(scope) || lines.some((l) => re.test(l.text))
  const finishOf = (l) => finish || lower(l?.part?.finish) || (/(dark bronze|brass|bronze|white|black|mill aluminum|clear anodized)/.exec(l?.text || '') || [])[1] || ''
  const withF = (f, words) => (f && !words.includes(f) ? `${f} ${words}` : words)

  const steps = []

  if (any(/remove and rehang|remove & rehang/)) {
    steps.push(
      `Remove the ${doors} from the frame for the work, then rehang and adjust the hinges and latch so ${many ? 'each door closes' : 'the door closes'} square, latches cleanly and seals evenly.`,
    )
  }

  const interlock = find(/interlocking metal|interlock(ing)? weatherstrip|interlocking door seal, brass/) || (/interlocking weatherstrip/.test(scope) ? {} : null)
  const seal = find(/weatherstrip|door seal|q-lon/)
  if (interlock) {
    steps.push(
      `Furnish and install ${withF(finishOf(interlock) || 'brass', 'interlocking weatherstripping')} at the head and both jambs${many ? ' and the meeting stiles' : ''}, fitted so the door and frame strips engage when closed for a traditional, all-metal seal.`,
    )
  } else if (seal || any(/weatherstrip/)) {
    const where = ['the head and both jambs', many && 'the meeting stiles', dutch && 'between the top and bottom halves'].filter(Boolean)
    const list = where.length > 1 ? `${where.slice(0, -1).join(', ')} and ${where.at(-1)}` : where[0]
    const qlon = /q-lon|kerf-in/.test(seal?.text || '')
    steps.push(
      `Furnish and install new ${withF(finishOf(seal), qlon ? 'Q-Lon kerf-in weatherstripping' : 'weatherstripping')} at ${list}, to the same standard as the home's other exterior doors.`,
    )
  }

  if (any(/smoke seal/)) {
    steps.push('Furnish and install smoke seal at the frame stops to maintain the door’s fire rating, with nothing added to the face of the door.')
  }

  if (any(/astragal/)) {
    steps.push(`Furnish and install ${withF(finish, 'astragal')} at the meeting stiles so the pair closes tight with no gap or light between the doors.`)
  }

  if (any(/window/)) {
    steps.push('Weatherstrip the operable window so it closes tight against wind and water.')
  }

  // The catalog names sill covers "Threshold … - Sill Cover"; never take one for the threshold itself
  const threshold = lines.find((l) => /threshold(?! insert)/.test(l.text) && !/sweep|brush|sill cover/.test(l.text))
  const insert = find(/threshold insert/)
  if (threshold) {
    const brass = /brass/.test(threshold.text)
    const water = /water return/.test(threshold.text)
    const f = finish && finish !== 'brass' ? ` in a ${finish} finish` : ''
    steps.push(
      `Remove the existing threshold and furnish and install a new ${brass ? 'solid brass ' : ''}${water ? 'water return ' : ''}threshold${f}, set in sealant and fastened to the floor${water ? ', with a lip that turns water back outside' : ''}.`,
    )
  } else if (insert) {
    steps.push(`Furnish and install new threshold inserts so the bottom of ${door} seals tight against the threshold.`)
  } else if (any(/threshold/) && !any(/bulb/)) {
    steps.push(`Furnish and install ${withF(finish, 'threshold')}, set in sealant and fastened to the floor.`)
  }

  const sill = find(/sill cover/)
  if (sill || any(/sill cover/)) {
    const brass = /brass/.test(sill?.text || scope)
    steps.push(
      `Furnish and install a ${brass ? 'matching brass ' : ''}sill cover${finish && finish !== 'brass' ? ` in the same ${finish} finish` : ''}, sized to conceal the edge of the flooring for a clean, seamless transition.`,
    )
  }

  if (any(/bulb seal/)) {
    steps.push('Seal the threshold with a continuous bead of caulk and run a bulb seal across the opening to keep water out; add a second seal on the inside if needed.')
  }

  const sweep = find(/sweep|door bottom|brush/)
  if (sweep || any(/sweep|door bottom|brush seal/)) {
    const concealed = /concealed|rout|dado/.test(`${sweep?.text || ''} ${scope}`)
    steps.push(
      concealed
        ? `Cut a dado (a concealed channel routed into the bottom of ${door}) and install a brush sweep in it, set to clear the floor and threshold, so nothing shows on the door bottom and no light shows beneath it.`
        : `Furnish and install ${withF(finishOf(sweep), 'door sweep')}${many ? 's' : ''} at the bottom of ${door}, adjusted to seal against the threshold without dragging.`,
    )
  }

  if (finish && finish !== 'mill aluminum') {
    steps.push(`Match the ${finish} finish to the home's existing hardware and confirm it before installation.`)
  }
  if (steps.length) {
    steps.push(`Test ${door} for smooth operation and a full seal along every edge, and adjust as needed.`)
  }
  return steps
}
