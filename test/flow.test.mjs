import assert from 'node:assert/strict'
import { test } from 'node:test'

import { balance, fullPower, HEIGHT, hoursLeft, ribbons, segments, visible } from '../ui/flow.mjs'

const link = (flow, from, to) => flow.links.find(entry => entry.from === from && entry.to === to)?.value ?? 0

test('sunny: solar feeds the house, charges the battery and exports the rest', () => {
  const flow = balance({ solar: 5000, battery: -2000, grid: -1800 })
  assert.equal(flow.use.house, 1200)
  assert.deepEqual([link(flow, 'solar', 'house'), link(flow, 'solar', 'charge'), link(flow, 'solar', 'export')], [1200, 2000, 1800])
  assert.equal(flow.selfSufficiency, 1)
})

test('evening: battery and grid share the house', () => {
  const flow = balance({ solar: 0, battery: 1500, grid: 500 })
  assert.deepEqual([flow.use.house, link(flow, 'discharge', 'house'), link(flow, 'import', 'house')], [2000, 1500, 500])
  assert.equal(flow.selfSufficiency, 0.75)
})

test('night: everything from the grid', () => {
  const flow = balance({ solar: 0, battery: 0, grid: 600 })
  assert.equal(flow.links.length, 1)
  assert.equal(flow.selfSufficiency, 0)
})

test('charging from the grid is not counted as consumption', () => {
  const flow = balance({ solar: 0, battery: -1000, grid: 1400 })
  assert.deepEqual([flow.use.house, link(flow, 'import', 'house'), link(flow, 'import', 'charge')], [400, 400, 1000])
})

test('readings of different moments never give a negative consumption', () => {
  const flow = balance({ solar: 500, battery: -400, grid: -300 })
  assert.equal(flow.use.house, 0)
  assert.equal(flow.selfSufficiency, null)
  assert.ok(flow.links.every(({ value }) => value > 0))
})

test('missing readings count as zero', () => {
  assert.deepEqual(balance({}).links, [])
  assert.equal(segments(balance({}).use, 5000).house.width, 0)
  assert.equal(balance({ grid: 300 }).use.house, 300)
})

test('widths show the power, both sides on one scale', () => {
  const flow = balance({ solar: 3000, battery: 500, grid: 200 })
  const full = fullPower(flow, 5000)
  const top = segments(flow.supply, full), bottom = segments(flow.use, full)
  assert.equal(full, 5000)
  assert.equal((top.solar.width / top.discharge.width).toFixed(6), '6.000000')
  assert.equal(bottom.house.width.toFixed(6), (top.solar.width + top.discharge.width + top.import.width).toFixed(6))
  assert.equal(fullPower(balance({ grid: 8000 }), 5000), 8000)
})

test('flows below the minimum are not drawn, bars and ribbons still match', () => {
  const flow = visible(balance({ solar: 1040, battery: -60, grid: 99 }), 100)
  assert.deepEqual(flow.links, [{ from: 'solar', to: 'house', value: 1040 }])
  assert.deepEqual([flow.supply, flow.use], [{ solar: 1040, discharge: 0, import: 0 }, { house: 1040, charge: 0, export: 0 }])
  assert.equal(visible(balance({ grid: 100 }), 100).links.length, 1)
  assert.equal(visible(balance({ grid: 5 }), 0).links.length, 1)
})

test('ribbons stay inside the columns they connect', () => {
  const flow = balance({ solar: 6000, battery: -2000, grid: -1500 })
  const full = fullPower(flow, 5000)
  const top = segments(flow.supply, full), bottom = segments(flow.use, full)
  const shapes = ribbons(flow.links, top, bottom)
  assert.equal(shapes.length, 3)
  for (const { path } of shapes) assert.ok(path.match(/-?\d+(\.\d+)?/g).map(Number).every(value => value >= -1e-9 && value <= 100 + 1e-9))
  assert.ok(Math.abs(bottom.export.start + bottom.export.column - 100) < 1e-9)
})

test('ribbons leave and reach the bars straight, no bend is tighter than the ribbon', () => {
  for (const readings of [{ grid: 1413 }, { grid: 5000 }, { battery: 60 }, { solar: 5000, battery: -1700, grid: -1500 }, { solar: 2500, battery: 2500, grid: 5000 }]) {
    const flow = balance(readings), full = fullPower(flow, 5000)
    for (const { path, width } of ribbons(flow.links, segments(flow.supply, full), segments(flow.use, full))) {
      const numbers = path.match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number)
      assert.ok(numbers.every(Number.isFinite) && !path.includes('NaN'), path)
      if (!path.includes('A')) { assert.match(path, new RegExp(`V${HEIGHT}$`)); continue }
      const [x1, y1, radius, , , , , ax, ay, bx, by, , , , , , x2, y2] = numbers
      assert.deepEqual([y1, y2], [0, HEIGHT])
      assert.ok(radius > width / 2, `radius ${radius}, width ${width}`)
      // The arc starts straight down if its centre is level with the bar, one radius to the side
      const side = Math.sign(x2 - x1)
      assert.ok(Math.abs(Math.hypot(ax - (x1 + side * radius), ay) - radius) < 1e-6)
      // and passes into the line without a kink: line and radius are at right angles
      assert.ok(Math.abs((bx - ax) * (ax - (x1 + side * radius)) + (by - ay) * ay) < 1e-6)
      assert.ok(by >= ay - 1e-6)
    }
  }
})

test('time until full or empty', () => {
  assert.equal(hoursLeft(-3500, 50, 7), 1)
  assert.equal(hoursLeft(1400, 20, 7).toFixed(6), '1.000000')
  assert.equal(hoursLeft(50, 50, 7), null)
  assert.equal(hoursLeft(1000, 50, undefined), null)
  assert.equal(hoursLeft(-1000, 100, 7), null)
})
