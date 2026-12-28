// Teilt die Mutationstests auf mehrere CI-Jobs auf und wertet sie gemeinsam aus (siehe .github/workflows/mutation.yml).
// Aufruf: node scripts/mutation.mjs teil <Nr> <Anzahl>     schreibt reports/mutation/teil.json (Config für Stryker)
//         node scripts/mutation.mjs auswerten <Anzahl>     liest reports/mutation/*/mutation.json, prüft thresholds.break
import {
  appendFileSync,
  existsSync,
  globSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const ORDNER = 'reports/mutation'
const lese = (p) => JSON.parse(readFileSync(p, 'utf8'))

/** Alle Dateien, die `mutate` aus der Stryker-Config auswählt («!» schliesst aus), sortiert. */
export function dateien(mutate) {
  const passend = (muster) => muster.flatMap((m) => globSync(m)).map((d) => d.replaceAll('\\', '/'))
  const ohne = new Set(passend(mutate.filter((m) => m.startsWith('!')).map((m) => m.slice(1))))
  return [...new Set(passend(mutate.filter((m) => !m.startsWith('!'))))]
    .filter((d) => !ohne.has(d))
    .sort()
}

/** Verteilt Dateien auf `anzahl` Teile: grösste zuerst, jeweils in den bisher kleinsten Teil. */
export function verteile(liste, anzahl) {
  const teile = Array.from({ length: anzahl }, () => ({ groesse: 0, dateien: [] }))
  const sortiert = [...liste].sort((a, b) => b.groesse - a.groesse || (a.name < b.name ? -1 : 1))
  for (const { name, groesse } of sortiert) {
    const ziel = teile.reduce((min, t) => (t.groesse < min.groesse ? t : min))
    ziel.dateien.push(name)
    ziel.groesse += groesse
  }
  return teile.map((t) => t.dateien)
}

/** Zählt Mutanten über alle Berichte; `fehlend` sind erwartete Dateien ohne Ergebnis. */
export function werteAus(berichte, erwartet) {
  const status = {}
  const gesehen = new Set()
  for (const b of berichte)
    for (const [name, datei] of Object.entries(b.files)) {
      gesehen.add(name)
      for (const m of datei.mutants) status[m.status] = (status[m.status] ?? 0) + 1
    }
  const erkannt = (status.Killed ?? 0) + (status.Timeout ?? 0)
  const gueltig = erkannt + (status.Survived ?? 0) + (status.NoCoverage ?? 0)
  return {
    status,
    score: gueltig === 0 ? 0 : (100 * erkannt) / gueltig,
    fehlend: erwartet.filter((d) => !gesehen.has(d)),
  }
}

function teil(nr, anzahl) {
  const config = lese('stryker.config.json')
  const alle = dateien(config.mutate).map((name) => ({ name, groesse: statSync(name).size }))
  const mutate = verteile(alle, anzahl)[nr - 1]
  mkdirSync(ORDNER, { recursive: true })
  // Die Schwelle gilt für das Gesamtergebnis, nicht für den einzelnen Teil.
  const thresholds = { ...config.thresholds, break: null }
  const eigene = { ...config, mutate, thresholds, incremental: false }
  writeFileSync(join(ORDNER, 'teil.json'), JSON.stringify(eigene, null, 2))
  console.log(`Teil ${nr} von ${anzahl}:\n${mutate.join('\n')}`)
}

function auswerten(anzahl) {
  const config = lese('stryker.config.json')
  const pfade = existsSync(ORDNER)
    ? readdirSync(ORDNER)
        .map((d) => join(ORDNER, d, 'mutation.json'))
        .filter((p) => existsSync(p))
    : []
  const { status, score, fehlend } = werteAus(pfade.map(lese), dateien(config.mutate))
  const grenze = config.thresholds.break
  const text = [
    '## Mutationstests',
    '',
    `Score: **${score.toFixed(2)} %** (Untergrenze ${grenze} %), Berichte: ${pfade.length} von ${anzahl}`,
    '',
    ...Object.entries(status).map(([name, zahl]) => `- ${name}: ${zahl}`),
    ...(fehlend.length ? ['', `Ohne Ergebnis: ${fehlend.join(', ')}`] : []),
    '',
  ].join('\n')
  console.log(text)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, text)
  const fehler = []
  if (pfade.length !== anzahl)
    fehler.push(`Nur ${pfade.length} von ${anzahl} Teilen haben einen Bericht.`)
  else if (fehlend.length)
    fehler.push(
      `Ohne Ergebnis: ${fehlend.join(', ')}. Enthält eine Datei nur Typen, in stryker.config.json mit «!» ausnehmen.`,
    )
  if (score < grenze) fehler.push(`Score ${score.toFixed(2)} % liegt unter ${grenze} %.`)
  for (const f of fehler) console.error(`::error title=Mutationstests::${f}`)
  if (fehler.length) process.exitCode = 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [befehl, ...zahlen] = process.argv.slice(2)
  const [a, b] = zahlen.map(Number)
  if (befehl === 'teil' && a >= 1 && a <= b) teil(a, b)
  else if (befehl === 'auswerten' && a >= 1) auswerten(a)
  else {
    console.error('Aufruf: mutation.mjs teil <Nr> <Anzahl> | auswerten <Anzahl>')
    process.exitCode = 2
  }
}
