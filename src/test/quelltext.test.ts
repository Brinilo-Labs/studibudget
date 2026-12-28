import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Prüfungen am Quelltext gehören hierher und nicht in src/{domain,crypto,sync,data}: Dort laufen sie auch im
// Mutationstest, und Stryker schreibt eigenen Code (darunter `new Function`) in die geprüften Dateien.
describe('Rechnen in Betragsfeldern: Sicherheit (AK-8)', () => {
  it('Der Auswerter benutzt weder eval noch new Function', () => {
    const source = readFileSync('src/domain/amountExpr.ts', 'utf8')
    expect(source).not.toMatch(/\beval\s*\(/)
    expect(source).not.toMatch(/new\s+Function\b/)
    expect(source).not.toMatch(/\bFunction\s*\(/)
  })
})
