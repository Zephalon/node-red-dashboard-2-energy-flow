# Energy flow for Node-RED Dashboard 2

A card that shows where the power of your home comes from right now and where it goes: solar, battery and grid at the top, home, battery and grid at the bottom. The bands between them are as wide as the power they stand for.

![Card with solar feeding the home, the battery and the grid](https://raw.githubusercontent.com/Zephalon/node-red-dashboard-2-energy-flow/main/docs/card.png)

- Works with any inverter, meter or battery that gets its readings into Node-RED
- Calculates the consumption of the home, self-sufficiency and the time until the battery is full or empty
- Warns when readings are outdated, shows error messages of the battery
- Names the origin of each value, if you mix sources such as Modbus and a cloud
- Keeps its layout while loading: every part is there from the start and fills up with the first readings
- From phone to wall display, light and dark themes, English and German (language of the browser)

## Installation

In Node-RED, open *Manage palette → Install*, search for `@zephalon/node-red-dashboard-2-energy-flow` and install it. Or in your Node-RED user directory (usually `~/.node-red`):

```bash
npm install @zephalon/node-red-dashboard-2-energy-flow
```

The node is called *energy flow* and needs [@flowfuse/node-red-dashboard](https://dashboard.flowfuse.com). After an update, restart Node-RED, otherwise the old version keeps running.

## Usage

Send an object as `msg.payload`. Everything is optional.

```json
{
  "solar": 5200,
  "battery": -2480,
  "grid": -1500,
  "soc": 64,
  "status": "Connected",
  "temperature": 24,
  "cycles": 188,
  "heating": { "power": 798, "status": "Hot water", "updated": "2026-06-01T11:52:00Z" },
  "errors": [],
  "updated": "2026-06-01T12:00:00Z",
  "sources": { "solar": "Cloud", "battery": "Modbus", "grid": "Modbus" }
}
```

| Property | Meaning |
| --- | --- |
| `solar` | Production in W |
| `battery` | W, positive = discharging, negative = charging |
| `grid` | W, positive = import, negative = export |
| `soc` | State of charge in % |
| `status`, `errors` | Text next to the battery, list of warnings |
| `temperature`, `cycles` | °C and number of charging cycles |
| `heating` | Heat pump, optional block below the battery: `power` in W, `status` as text and `updated`, if it is older than the rest. Part of the consumption of the home, so it is not a band of its own |
| `updated` | Time of the readings (ISO 8601), default: arrival of the message |
| `sources` | Origin per value |

The home consumes `solar + battery + grid`. Send all three from the same moment, otherwise the consumption is off. Use `null` for a power that is temporarily unknown: the card then shows no consumption instead of a wrong one.

Try it with *Import → Examples → @zephalon/node-red-dashboard-2-energy-flow*.

### Settings

| Setting | Meaning |
| --- | --- |
| Battery | Usable capacity in kWh, needed for the time until full or empty |
| Full width | Power that fills a whole column, 5000 W by default. More power widens the scale |
| Smallest flow | Flows with less power are not drawn, 100 W by default. The numbers still show them |
| Outdated | Minutes without new readings until the card warns |

### Colours

In a *ui-template* of the type "CSS (all pages)":

```css
.energy-flow { --ef-solar: #f2a600; --ef-battery: #257de0; --ef-grid: #00b894; --ef-house: #6a4ce2; --ef-alert: #dc3c3d; }
```

## How the bands are split

Meters only know totals. The card assumes the usual order: solar feeds the home first, then the battery, then the grid. The battery feeds the home before the grid.

## Development

```bash
npm install
npm test
npm run build
```

`ui/flow.mjs` holds the calculation, `ui/EnergyFlow.vue` the card. The result in `resources/` is part of the repository, so an installation needs no build. To try a local version, run `npm pack` and upload the `.tgz` under *Manage palette → Install*.

## License

[MIT](LICENSE)
