/* Turns three signed readings into flows. Pure functions, tested in test/flow.test.mjs */

const positive = (value) => Math.max(0, value ?? 0)

// Who supplies whom, most sensible first: solar feeds the house before it charges the battery, and so on
const ROUTES = [
  ['solar', 'house'], ['solar', 'charge'], ['solar', 'export'],
  ['discharge', 'house'], ['discharge', 'export'],
  ['import', 'house'], ['import', 'charge'],
]

/** solar, battery (+ discharging) and grid (+ import) in W -> supply, use and the links between them */
export function balance ({ solar, battery, grid }) {
  const reverse = (value) => positive(-(value ?? 0))
  const supply = { solar: positive(solar), discharge: positive(battery), import: positive(grid) }
  const total = supply.solar + supply.discharge + supply.import
  const use = { house: 0, charge: reverse(battery), export: reverse(grid) }
  use.house = positive(total - use.charge - use.export)

  const left = { ...supply, ...use }
  const links = []
  for (const [from, to] of ROUTES) {
    const value = Math.min(left[from], left[to])
    if (value <= 0) continue
    left[from] -= value
    left[to] -= value
    links.push({ from, to, value })
  }
  const imported = links.find(link => link.from === 'import' && link.to === 'house')?.value ?? 0
  return { supply, use, links, selfSufficiency: use.house > 0 ? 1 - imported / use.house : null }
}

/** Only what the diagram shows: links below the minimum are left out, on both sides, so that bars and ribbons still match */
export function visible ({ supply, use, links }, minimum) {
  const shown = links.filter(({ value }) => value >= minimum)
  const sums = (side, end) => Object.fromEntries(Object.keys(side).map(key =>
    [key, shown.filter(link => link[end] === key).reduce((sum, { value }) => sum + value, 0)]))
  return { supply: sums(supply, 'from'), use: sums(use, 'to'), links: shown }
}

const GAP = 5 // % of the width between two columns

/** Power that fills a whole column, the same for both sides so that widths can be compared */
export const fullPower = ({ supply, use }, minimum) => Math.max(minimum, ...Object.values(supply), ...Object.values(use))

/** One column per entry in % of the width, filled from the left according to its power */
export function segments (side, full) {
  const entries = Object.entries(side)
  const column = (100 - GAP * (entries.length - 1)) / entries.length
  return Object.fromEntries(entries.map(([key, value], index) =>
    [key, { start: index * (column + GAP), column, width: value / full * column, value }]))
}

/** Height of the diagram, its width is 100. More than a full column is wide, so that even the widest ribbon can turn */
export const HEIGHT = 32
const THINNEST = 0.4
const BEND = HEIGHT * 0.45

/** Down, over and down again: two arcs and a line. The bend is never tighter than the ribbon, its edges stay smooth */
function curve (x1, x2, width) {
  const across = Math.abs(x2 - x1), side = Math.sign(x2 - x1)
  if (across < 0.01) return `M${x1} 0V${HEIGHT}`
  const radius = Math.max(BEND, width / 2 + 1)
  // The line touches both arcs and runs through the middle of the box
  const x = across / 2 - radius, y = HEIGHT / 2, square = x ** 2 + y ** 2
  const line = Math.sqrt(square - radius ** 2)
  const right = side * radius * (1 - (line * y - radius * x) / square), down = radius * (line * x + radius * y) / square
  const arc = (sweep) => `A${radius} ${radius} 0 0 ${sweep} `
  return `M${x1} 0${arc(side > 0 ? 0 : 1)}${x1 + right} ${down}L${x2 - right} ${HEIGHT - down}${arc(side > 0 ? 1 : 0)}${x2} ${HEIGHT}`
}

/** Centre line and width of each link, in a box of 100 x HEIGHT with the supply at the top */
export function ribbons (links, top, bottom) {
  const used = {}
  const centre = (segment, key, width) => {
    const start = segment.start + (used[key] ?? 0)
    used[key] = (used[key] ?? 0) + width
    return start + width / 2
  }
  return links.map(({ from, to, value }) => {
    const width = value / top[from].value * top[from].width
    const x1 = centre(top[from], from, width), x2 = centre(bottom[to], to, width)
    return { from, to, width: Math.max(THINNEST, width), path: curve(x1, x2, width) }
  })
}

/** Hours until the battery is full or empty at the current power, null if that says nothing */
export function hoursLeft (battery, soc, capacity) {
  const MIN_POWER = 100, MAX_HOURS = 24
  if (typeof soc !== 'number' || !(capacity > 0) || Math.abs(battery ?? 0) < MIN_POWER) return null
  const share = battery < 0 ? 100 - soc : soc
  const hours = share / 100 * capacity * 1000 / Math.abs(battery)
  return hours > 0 && hours <= MAX_HOURS ? hours : null
}
