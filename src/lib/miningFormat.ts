// src/lib/miningFormat.ts - pemformat angka gaya Indonesia (koma desimal, titik ribuan)

export function fmt(x: number | null | undefined, d: number = 2): string {
  if (x === null || x === undefined || !isFinite(x)) return '-'
  const neg = x < 0
  const s = Math.abs(x).toFixed(d)
  const parts = s.split('.')
  const int = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const out = parts.length > 1 ? int + ',' + parts[1] : int
  return (neg && Number(s) !== 0 ? '-' : '') + out
}

export function rp(x: number): string {
  return 'Rp ' + fmt(Math.round(x), 0)
}

export function pct(x: number | null | undefined, d: number = 1): string {
  if (x === null || x === undefined || !isFinite(x)) return '-'
  return fmt(x * 100, d) + '%'
}

export function numParam(v: string | undefined, fallback: number, min: number, max: number): number {
  const n = Number((v === undefined ? '' : v).replace(',', '.'))
  if (v === undefined || v === '' || !isFinite(n)) return fallback
  return Math.min(Math.max(n, min), max)
}

export const PALETTE = ['#2563eb', '#dc2626', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#4b5563']
