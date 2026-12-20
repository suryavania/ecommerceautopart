// Komponen tampilan kecil yang dipakai halaman analitik admin (server component, tanpa state).
import type { ReactNode } from 'react'

export const tableCls = 'w-full text-sm'
export const thCls = 'text-left text-[11px] font-bold uppercase tracking-wide text-gray-500 px-3 py-2 bg-gray-50 whitespace-nowrap'
export const thRight = 'text-right text-[11px] font-bold uppercase tracking-wide text-gray-500 px-3 py-2 bg-gray-50 whitespace-nowrap'
export const tdCls = 'px-3 py-2 border-t border-gray-100 text-gray-700'
export const tdRight = 'px-3 py-2 border-t border-gray-100 text-gray-700 text-right tabular-nums'

export function Card({ title, subtitle, children, id }: { title?: string; subtitle?: string; children: ReactNode; id?: string }) {
  return (
    <section id={id} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 sm:p-6 mb-6">
      {title && <h2 className="text-lg font-black text-gray-900">{title}</h2>}
      {subtitle && <p className="text-sm text-gray-500 mt-1 mb-4">{subtitle}</p>}
      {!subtitle && title && <div className="mb-4" />}
      {children}
    </section>
  )
}

export function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <p className="text-xs font-semibold text-gray-500">{label}</p>
      <p className="text-2xl font-black text-gray-900 mt-1 leading-tight break-words">{value}</p>
      {note && <p className="text-xs text-gray-400 mt-1">{note}</p>}
    </div>
  )
}

const CALLOUT: Record<string, string> = {
  info: 'bg-blue-50 border-blue-200 text-blue-900',
  good: 'bg-green-50 border-green-200 text-green-900',
  warn: 'bg-amber-50 border-amber-200 text-amber-900',
  bad: 'bg-red-50 border-red-200 text-red-900',
}

export function Callout({ kind = 'info', title, children }: { kind?: 'info' | 'good' | 'warn' | 'bad'; title?: string; children: ReactNode }) {
  return (
    <div className={'border rounded-xl px-4 py-3 text-sm leading-relaxed ' + CALLOUT[kind]}>
      {title && <p className="font-bold mb-0.5">{title}</p>}
      <div>{children}</div>
    </div>
  )
}

export function Formula({ children }: { children: ReactNode }) {
  return <pre className="bg-gray-900 text-gray-100 rounded-xl px-4 py-3 text-[13px] leading-relaxed overflow-x-auto whitespace-pre-wrap">{children}</pre>
}

export function Fold({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group border border-gray-200 rounded-xl mb-3 bg-white">
      <summary className="cursor-pointer select-none list-none px-4 py-3 font-bold text-sm text-gray-800 flex items-center justify-between gap-3">
        <span>{title}</span>
        <span className="text-gray-400 text-xs group-open:rotate-180 transition-transform">&#9660;</span>
      </summary>
      <div className="px-4 pb-4 pt-1 text-sm text-gray-700">{children}</div>
    </details>
  )
}

export function Steps({ items }: { items: { title: string; body: ReactNode }[] }) {
  return (
    <ol className="space-y-3">
      {items.map((s, i) => (
        <li key={i} className="flex gap-3">
          <span className="flex-shrink-0 w-7 h-7 rounded-full bg-red-600 text-white text-xs font-black flex items-center justify-center mt-0.5">{i + 1}</span>
          <div className="text-sm text-gray-700 leading-relaxed">
            <p className="font-bold text-gray-900">{s.title}</p>
            <div>{s.body}</div>
          </div>
        </li>
      ))}
    </ol>
  )
}

export function Badge({ children, tone = 'gray' }: { children: ReactNode; tone?: 'gray' | 'green' | 'red' | 'amber' | 'blue' }) {
  const t: Record<string, string> = {
    gray: 'bg-gray-100 text-gray-700',
    green: 'bg-green-100 text-green-700',
    red: 'bg-red-100 text-red-700',
    amber: 'bg-amber-100 text-amber-800',
    blue: 'bg-blue-100 text-blue-700',
  }
  return <span className={'inline-block text-[11px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ' + t[tone]}>{children}</span>
}

export const inputCls = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white focus:outline-none focus:border-red-500'
export const labelCls = 'block text-xs font-bold text-gray-600 mb-1'
export const btnCls = 'bg-red-600 hover:bg-red-700 text-white text-sm font-bold px-5 py-2 rounded-lg transition-colors'
