import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { dateien, verteile, werteAus } from '../../scripts/mutation.mjs'

const lese = (p: string) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n')
const config = JSON.parse(lese('stryker.config.json')) as { mutate: string[] }
const mutant = (status: string) => ({ status })

describe('Mutationstests: Aufteilung', () => {
  it('wählt die Quelldateien aus der Stryker-Config, ohne Tests und Ausnahmen', () => {
    const alle = dateien(config.mutate)
    expect(alle).toContain('src/domain/money.ts')
    expect(alle).toContain('src/crypto/keys.ts')
    expect(alle).not.toContain('src/domain/types.ts')
    expect(alle.filter((d) => d.endsWith('.test.ts'))).toEqual([])
  })

  it('jede Datei kommt genau einmal vor, die Teile sind ausgeglichen', () => {
    const liste = [9, 7, 5, 4, 3, 2].map((groesse, i) => ({ name: `d${i}`, groesse }))
    const teile = verteile(liste, 3)
    expect(teile.flat().sort()).toEqual(liste.map((d) => d.name))
    const summen = teile.map((t) =>
      t.reduce((s, n) => s + liste.find((d) => d.name === n)!.groesse, 0),
    )
    expect(Math.max(...summen) - Math.min(...summen)).toBeLessThanOrEqual(3)
  })
})

describe('Mutationstests: Auswertung', () => {
  it('rechnet den Score über alle Teile; Zeitüberschreitung zählt als erkannt', () => {
    const r = werteAus(
      [
        { files: { a: { mutants: ['Killed', 'Killed', 'Survived'].map(mutant) } } },
        { files: { b: { mutants: ['Timeout', 'NoCoverage', 'RuntimeError'].map(mutant) } } },
      ],
      ['a', 'b'],
    )
    expect(r.score).toBe(60)
    expect(r.fehlend).toEqual([])
  })

  it('meldet Dateien ohne Ergebnis und gibt ohne Berichte 0 Prozent', () => {
    expect(werteAus([], ['a'])).toEqual({ status: {}, score: 0, fehlend: ['a'] })
  })
})

describe('Mutationstests: Workflows', () => {
  it('die Matrix hat so viele Teile, wie die Aufteilung erwartet', () => {
    const wf = lese('.github/workflows/mutation.yml')
    const teile = /teil: \[([^\]]*)\]/.exec(wf)![1].split(',').map(Number)
    const anzahl = Number(/TEILE: (\d+)/.exec(wf)![1])
    expect(teile).toEqual(Array.from({ length: anzahl }, (_, i) => i + 1))
  })

  it('jeder PR prüft mit einem Probelauf, dass Stryker startet und die Tests instrumentiert grün sind', () => {
    expect(lese('.github/workflows/deploy.yml')).toMatch(
      /\n {2}mutation-probelauf:[\s\S]*?npx stryker run --dryRunOnly/,
    )
  })
})
