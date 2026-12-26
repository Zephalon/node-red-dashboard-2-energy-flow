const texts = {
  en: {
    from: 'Coming from', to: 'Going to',
    solar: 'Solar', discharge: 'Battery', import: 'Grid', house: 'Home', charge: 'Battery', export: 'Grid',
    battery: 'Battery', grid: 'Grid', heating: 'Heating', soc: 'Charge',
    charging: 'Charging', discharging: 'Discharging', idle: 'Idle',
    full: time => `full around ${time}`, empty: time => `empty around ${time}`,
    share: 'Share of consumption', selfSufficiency: 'Self-sufficient', temperature: 'Temperature', cycles: 'Cycles',
    waiting: 'Waiting for readings …', outdated: time => `No new readings since ${time}`,
    offline: 'No connection to Node-RED', updated: time => `Updated ${time}`,
  },
  de: {
    from: 'Kommt von', to: 'Geht an',
    solar: 'Solar', discharge: 'Akku', import: 'Netz', house: 'Haus', charge: 'Akku', export: 'Netz',
    battery: 'Akku', grid: 'Netz', heating: 'Heizung', soc: 'Ladezustand',
    charging: 'Lädt', discharging: 'Entlädt', idle: 'Ruht',
    full: time => `voll gegen ${time} Uhr`, empty: time => `leer gegen ${time} Uhr`,
    share: 'Anteil am Verbrauch', selfSufficiency: 'Autark', temperature: 'Temperatur', cycles: 'Ladezyklen',
    waiting: 'Werte werden geladen …', outdated: time => `Keine neuen Werte seit ${time} Uhr`,
    offline: 'Keine Verbindung zu Node-RED', updated: time => `Stand ${time} Uhr`,
  },
}

export const locale = navigator.language || 'en'
export default texts[locale.slice(0, 2)] ?? texts.en
