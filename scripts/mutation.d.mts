export function dateien(mutate: string[]): string[]
export function verteile(liste: { name: string; groesse: number }[], anzahl: number): string[][]
export function werteAus(
  berichte: { files: Record<string, { mutants: { status: string }[] }> }[],
  erwartet: string[],
): { status: Record<string, number>; score: number; fehlend: string[] }
