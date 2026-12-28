<template>
  <div class="energy-flow" :class="{ dimmed: problem, waiting }" :aria-busy="waiting">
    <p v-if="problem" class="ef-alert" role="status">{{ problem }}</p>
    <p v-for="error in values.errors ?? []" :key="error" class="ef-alert" role="alert">{{ error }}</p>

    <div class="ef-panels">
      <section :aria-label="`${text.from} / ${text.to}`">
        <FlowLegend :title="text.from" :entries="flow.supply" :missing="missing" />
        <div class="ef-diagram" aria-hidden="true">
          <FlowBar :segments="top" />
          <svg :viewBox="`0 0 100 ${HEIGHT}`">
            <defs>
              <linearGradient v-for="{ from, to } in shapes" :id="`${id}-${from}-${to}`" :key="from + to" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" :y2="HEIGHT">
                <stop offset="0" :class="`ef-${from}`" /><stop offset="1" :class="`ef-${to}`" />
              </linearGradient>
            </defs>
            <path v-for="{ from, to, path, width } in shapes" :key="from + to" :d="path" :stroke="`url(#${id}-${from}-${to})`" :stroke-width="width" />
          </svg>
          <FlowBar :segments="bottom" />
        </div>
        <FlowLegend :title="text.to" :entries="flow.use" :missing="missing" />
      </section>

      <div v-if="hasBattery || heating" class="ef-side">
        <section v-if="hasBattery">
          <header><h4>{{ text.battery }}</h4><span>{{ values.status }}</span></header>
          <template v-if="waiting || typeof values.soc === 'number'">
            <b class="ef-main">{{ amount(values.soc) }} <small>%</small></b>
            <div class="ef-level" :class="{ low: values.soc <= LOW }" role="meter" :aria-label="text.soc" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="values.soc">
              <i :style="{ width: `${Math.min(100, Math.max(0, values.soc ?? 0))}%` }"></i>
            </div>
          </template>
          <p>{{ batteryHint }}</p>
          <dl>
            <div v-for="[label, value, unit] in facts" :key="label"><dt>{{ label }}</dt><dd>{{ amount(value) }} <small>{{ unit }}</small></dd></div>
          </dl>
        </section>
        <section v-if="heating">
          <header><h4>{{ text.heating }}</h4><span>{{ heating.status }}</span></header>
          <b class="ef-main">{{ amount(heating.power) }} <small>W</small></b>
          <p>{{ heating.updated }}</p>
        </section>
      </div>
    </div>
    <footer>{{ origin }}</footer>
  </div>
</template>

<script>
import { h } from 'vue'

import { balance, fullPower, HEIGHT, hoursLeft, ribbons, segments, visible } from './flow.mjs'
import text, { locale } from './texts.js'

const POWERS = ['solar', 'battery', 'grid']
const UNKNOWN = Object.fromEntries(POWERS.map(key => [key, null])) // until the first readings arrive
const MORPH = 700 // ms from the old to the new readings
const LOW = 10 // %
const IDLE = 20 // W, batteries never read exactly 0
const FULL_POWER = 5000 // W
const MIN_FLOW = 100 // W, less is not drawn
const ROUND = 10 * 60000 // ms, the time until full or empty is only an estimate

const number = (value, digits = 0) => value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
const amount = (value) => typeof value === 'number' ? number(value) : '–'
const time = (value) => new Date(value).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })

const FlowBar = ({ segments }) => h('div', { class: 'ef-bar' }, Object.entries(segments).map(([key, { start, column, width }]) =>
  h('div', { key, class: `ef-${key}`, style: { left: `${start}%`, width: `${column}%` } }, h('i', { style: { width: `${width / column * 100}%` } }))))
FlowBar.props = ['segments']

const FlowLegend = ({ title, entries, missing }) => h('div', { class: 'ef-legend' }, [
  h('h4', title),
  h('dl', Object.entries(entries).map(([key, value]) => h('div', { key, class: { idle: missing[key] || Math.round(value) === 0 } }, [
    h('dt', { class: `ef-${key}` }, text[key]),
    h('dd', missing[key] ? '–' : [number(value), ' ', h('small', 'W')]),
  ]))),
])
FlowLegend.props = ['title', 'entries', 'missing']

export default {
  name: 'UIEnergyFlow',
  components: { FlowBar, FlowLegend },
  inject: ['$socket', '$dataTracker'],
  // Passed in by the layout manager of the dashboard
  props: {
    id: { type: String, required: true },
    props: { type: Object, default: () => ({}) },
    state: { type: Object, default: () => ({}) },
  },
  data: () => ({ values: UNKNOWN, received: 0, shown: {}, now: Date.now(), online: true }),
  computed: {
    waiting () { return !this.received }, // every part is there already, only without its values
    flow () { return balance(this.shown) },
    full () { return fullPower(this.flow, Number(this.props.fullPower) || FULL_POWER) },
    diagram () { return visible(this.flow, Number(this.props.minFlow ?? MIN_FLOW)) },
    top () { return segments(this.diagram.supply, this.full) },
    bottom () { return segments({ ...this.diagram.use, ...(this.missing.house && { house: 0 }) }, this.full) },
    shapes () { return this.missing.house ? [] : ribbons(this.diagram.links, this.top, this.bottom) },
    missing () { // null: the value exists, but is not available right now
      const [solar, battery, grid] = POWERS.map(key => this.values[key] === null)
      return { solar, discharge: battery, charge: battery, import: grid, export: grid, house: solar || battery || grid }
    },
    hasBattery () { return this.waiting || typeof this.values.soc === 'number' || typeof this.values.battery === 'number' },
    heating () { // part of the consumption of the home, often reported less frequently than the rest
      const { power, status, updated } = this.values.heating ?? {}
      if (!this.waiting && typeof power !== 'number' && !status) return null
      return { status, power, updated: Date.parse(updated) ? text.updated(time(updated)) : '' }
    },
    updated () { return Date.parse(this.values.updated) || this.received },
    problem () {
      if (!this.online) return text.offline
      if (this.waiting) return ''
      return this.now - this.updated > (Number(this.props.maxAge) || 5) * 60000 ? text.outdated(time(this.updated)) : ''
    },
    batteryHint () {
      if (this.waiting) return ''
      const { battery, soc, status } = this.values
      if (Math.abs(battery ?? 0) < IDLE) return status ? '' : text.idle
      const charging = battery < 0
      const hours = hoursLeft(battery, soc, Number(this.props.capacity))
      const state = charging ? text.charging : text.discharging
      const end = Math.round((this.updated + hours * 3600000) / ROUND) * ROUND
      return hours ? `${state}, ${text[charging ? 'full' : 'empty'](time(end))}` : state
    },
    facts () {
      const { temperature, cycles } = this.values
      const share = this.missing.house ? null : balance(this.values).selfSufficiency
      return [
        [text.selfSufficiency, share === null ? null : share * 100, '%'],
        [text.temperature, temperature, '°C'],
        [text.cycles, cycles, ''],
      ].filter(([label, value]) => this.waiting || label === text.selfSufficiency || typeof value === 'number')
    },
    origin () {
      if (this.waiting) return text.waiting
      const names = {}
      for (const [key, source] of Object.entries(this.values.sources ?? {})) (names[source] ??= []).push(text[key] ?? key)
      return [text.updated(time(this.updated)), ...Object.entries(names).map(([source, keys]) => `${source}: ${keys.join(', ')}`)].join(' · ')
    },
  },
  created () {
    this.LOW = LOW
    Object.assign(this, { text, amount, HEIGHT })
    this.$dataTracker(this.id, this.receive, this.receive)
  },
  mounted () {
    this.clock = setInterval(() => {
      this.now = Date.now()
      this.online = this.$socket.connected
    }, 2000)
  },
  unmounted () {
    clearInterval(this.clock)
    cancelAnimationFrame(this.frame)
  },
  methods: {
    receive (msg) {
      const values = msg?.payload
      if (typeof values !== 'object' || values === null) return
      this.values = values
      this.received = this.now = Date.now()
      this.morph(Object.fromEntries(POWERS.map(key => [key, Number(values[key]) || 0])))
    },
    morph (target) {
      cancelAnimationFrame(this.frame)
      const from = { ...this.shown }
      const calm = !('solar' in from) || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches
      if (calm) { this.shown = target; return }
      const start = performance.now()
      const step = (at) => {
        const progress = Math.min(1, Math.max(0, (at - start) / MORPH))
        const eased = 1 - (1 - progress) ** 3
        this.shown = Object.fromEntries(POWERS.map(key => [key, from[key] + (target[key] - from[key]) * eased]))
        if (progress < 1) this.frame = requestAnimationFrame(step)
      }
      this.frame = requestAnimationFrame(step)
    },
  },
}
</script>

<style>
/* The card grows with its content */
.nrdb-ui-widget:has(> .energy-flow) { overflow: visible; grid-row-end: auto !important; grid-template-rows: auto !important; }

/* Change the colours in the CSS of your dashboard: .energy-flow { --ef-solar: … } */
.energy-flow {
  --solar: var(--ef-solar, #f2a600);
  --battery: var(--ef-battery, #257de0);
  --grid: var(--ef-grid, #00b894);
  --house: var(--ef-house, #6a4ce2);
  --alert: var(--ef-alert, #dc3c3d);
  --quiet: color-mix(in srgb, currentColor 65%, transparent);
  container-type: inline-size;
  font-variant-numeric: tabular-nums;
}
.energy-flow .ef-solar { --c: var(--solar); }
.energy-flow :is(.ef-discharge, .ef-charge) { --c: var(--battery); }
.energy-flow :is(.ef-import, .ef-export) { --c: var(--grid); }
.energy-flow .ef-house { --c: var(--house); }

.energy-flow .ef-panels { display: grid; gap: 24px 40px; transition: opacity 0.3s; }
.energy-flow.dimmed .ef-panels { opacity: 0.45; }
@container (min-width: 560px) { .energy-flow .ef-panels { grid-template-columns: minmax(0, 5fr) minmax(0, 3fr); } }
/* Placeholders breathe until the first readings arrive */
.energy-flow.waiting .ef-panels { animation: ef-wait 1.6s ease-in-out infinite alternate; }
@keyframes ef-wait { from { opacity: 0.75; } to { opacity: 0.4; } }
.energy-flow .ef-side p { min-height: 1.5em; } /* an empty line keeps its place */
.energy-flow .ef-side { display: grid; align-content: start; gap: 24px; min-width: 0; }
.energy-flow section { min-width: 0; }
.energy-flow :is(h4, p, dl, dd) { margin: 0; }
.energy-flow :is(h4, dt, p, footer, header span) { font-size: 0.8rem; font-weight: 400; line-height: 1.5; color: var(--quiet); }
.energy-flow small { font-size: 0.8em; font-weight: 500; color: var(--quiet); }
.energy-flow dd { font-size: 1.2rem; font-weight: 650; line-height: 1.3; white-space: nowrap; }

.energy-flow .ef-legend dl { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5%; }
.energy-flow .ef-legend dt { display: flex; align-items: center; gap: 6px; font-size: 0.9rem; color: inherit; }
.energy-flow .ef-legend dt::before { content: ""; width: 10px; height: 10px; border-radius: 3px; background: var(--c); }
.energy-flow .ef-legend .idle { opacity: 0.5; }

.energy-flow .ef-diagram { margin: 10px 0; }
.energy-flow .ef-bar { position: relative; height: 8px; }
.energy-flow .ef-bar div { position: absolute; inset-block: 0; border-radius: 2px; background: color-mix(in srgb, currentColor 8%, transparent); }
.energy-flow .ef-bar i { display: block; height: 100%; border-radius: 2px; background: var(--c); }
.energy-flow svg { display: block; width: 100%; opacity: 0.4; }
.energy-flow path { fill: none; }
.energy-flow stop { stop-color: var(--c); }

.energy-flow header { display: flex; justify-content: space-between; gap: 12px; }
.energy-flow .ef-main { display: block; margin-top: 2px; font-size: 2.3rem; font-weight: 650; line-height: 1.15; }
.energy-flow .ef-main small { font-size: 0.55em; }
.energy-flow .ef-level { height: 12px; margin: 10px 0 8px; border-radius: 6px; overflow: hidden; background: color-mix(in srgb, currentColor 10%, transparent); }
.energy-flow .ef-level i { display: block; height: 100%; border-radius: 6px; background: var(--battery); transition: width 0.7s; }
.energy-flow .ef-level.low i { min-width: 12px; background: var(--alert); }
.energy-flow section > dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); gap: 12px; margin-top: 18px; }

.energy-flow .ef-alert { margin-bottom: 14px; padding: 8px 12px; border-radius: 8px; font-size: 0.9rem; color: inherit; background: color-mix(in srgb, var(--alert) 14%, transparent); }
.energy-flow footer { margin-top: 18px; }
@container (max-width: 559px) { .energy-flow footer { min-height: 3em; } } /* the origin of the values takes two lines there */
@media (prefers-reduced-motion: reduce) { .energy-flow * { transition: none !important; animation: none !important; } }
</style>
