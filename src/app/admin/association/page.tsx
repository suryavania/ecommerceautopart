// src/app/admin/association/page.tsx - Analisis Asosiasi (Apriori) untuk admin
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { runApriori } from '@/lib/apriori'
import { loadTransactions, DEFAULT_MIN_SUPPORT, DEFAULT_MIN_CONFIDENCE } from '@/lib/association'

export const dynamic = 'force-dynamic'

const MAX_LEVEL_ROWS = 60
const MAX_RULE_ROWS = 100

function num(v: string | undefined, fallback: number, min: number, max: number) {
  const n = Number((v ?? '').replace(',', '.'))
  if (!v || !Number.isFinite(n)) return fallback
  return Math.min(Math.max(n, min), max)
}

const pct = (x: number, d = 1) => (x * 100).toFixed(d).replace('.', ',') + '%'

export default async function AssociationPage({
  searchParams,
}: {
  searchParams: { minsup?: string; minconf?: string }
}) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')

  const minSupPct = num(searchParams.minsup, DEFAULT_MIN_SUPPORT * 100, 0.1, 100)
  const minConfPct = num(searchParams.minconf, DEFAULT_MIN_CONFIDENCE * 100, 1, 100)

  const [transactions, products] = await Promise.all([
    loadTransactions(),
    prisma.product.findMany({ select: { id: true, name: true } }),
  ])
  const nameOf = new Map(products.map((p) => [p.id, p.name]))
  const label = (ids: number[]) => ids.map((id) => nameOf.get(id) ?? `Produk #${id}`).join(' + ')

  const result = runApriori(transactions, minSupPct / 100, minConfPct / 100, 4)
  const shownRules = result.rules.slice(0, MAX_RULE_ROWS)
  const soldProducts = result.levels[0]?.itemsets.length ?? 0
  const frequentCount = result.frequent.length

  const stats = [
    { label: 'Total transaksi', value: result.transactionCount.toLocaleString('id-ID'), note: 'pesanan (tanpa yang dibatalkan)' },
    { label: 'Produk pernah terjual', value: soldProducts.toLocaleString('id-ID'), note: 'item berbeda' },
    { label: 'Itemset sering muncul', value: frequentCount.toLocaleString('id-ID'), note: `minimal ${result.minCount} transaksi` },
    { label: 'Aturan asosiasi', value: result.rules.length.toLocaleString('id-ID'), note: 'lolos min. confidence' },
  ]

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link href="/admin" className="text-xs font-semibold text-gray-500 hover:text-gray-900">&larr; Dashboard</Link>
      <Link href="/admin/fastapi" className="text-xs font-semibold text-red-600 hover:text-red-700 ml-4">Hasil dari FastAPI &rarr;</Link>
      <h1 className="text-2xl font-black text-gray-900 mt-1">Analisis Asosiasi (Apriori)</h1>
      <p className="text-sm text-gray-500 mt-1 mb-6">
        Mencari produk yang sering dibeli bersamaan (market basket analysis). Hasil ini juga dipakai untuk
        rekomendasi di halaman checkout dan setelah pesanan dibuat.
      </p>

      {/* Parameter */}
      <form method="get" className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-6 flex flex-col sm:flex-row sm:items-end gap-4">
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-1">Minimum Support (%)</label>
          <input name="minsup" defaultValue={String(minSupPct)} inputMode="decimal"
            className="w-40 px-3 py-2 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:border-red-500" />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-1">Minimum Confidence (%)</label>
          <input name="minconf" defaultValue={String(minConfPct)} inputMode="decimal"
            className="w-40 px-3 py-2 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:border-red-500" />
        </div>
        <button type="submit" className="bg-red-600 hover:bg-red-700 text-white text-sm font-bold px-5 py-2.5 rounded-xl transition-colors">
          Hitung Ulang
        </button>
        <p className="text-xs text-gray-400 sm:ml-auto">
          Support {String(minSupPct).replace('.', ',')}% dari {result.transactionCount} transaksi = minimal {result.minCount} transaksi.
        </p>
      </form>

      {/* Ringkasan */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <p className="text-2xl font-black text-gray-900">{s.value}</p>
            <p className="text-sm text-gray-700 mt-0.5">{s.label}</p>
            <p className="text-xs text-gray-400">{s.note}</p>
          </div>
        ))}
      </div>

      {/* Rumus */}
      <div className="bg-gray-50 rounded-2xl border border-gray-100 p-5 mb-6 text-sm text-gray-700">
        <p className="font-bold text-gray-900 mb-2">Cara membaca</p>
        <ul className="space-y-1 list-disc pl-5">
          <li><b>Support</b>(X) = transaksi yang memuat X / total transaksi.</li>
          <li><b>Confidence</b>(X&rarr;Y) = transaksi yang memuat X dan Y / transaksi yang memuat X.</li>
          <li><b>Lift</b>(X&rarr;Y) = Confidence(X&rarr;Y) / Support(Y). Lift &gt; 1 berarti asosiasi positif, = 1 independen, &lt; 1 asosiasi negatif.</li>
        </ul>
      </div>

      {/* Aturan */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden mb-6">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="font-black text-gray-900">Aturan Asosiasi</h2>
          <p className="text-xs text-gray-500">Diurutkan dari lift tertinggi. Menampilkan {shownRules.length} dari {result.rules.length} aturan.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-widest">
                <th className="text-left px-6 py-3 font-semibold">Jika membeli (X)</th>
                <th className="text-left px-6 py-3 font-semibold">Maka juga membeli (Y)</th>
                <th className="text-right px-6 py-3 font-semibold">Support</th>
                <th className="text-right px-6 py-3 font-semibold">Confidence</th>
                <th className="text-right px-6 py-3 font-semibold">Lift</th>
                <th className="text-left px-6 py-3 font-semibold">Makna</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {shownRules.map((r, i) => {
                const meaning = r.lift > 1.005 ? 'Positif' : r.lift < 0.995 ? 'Negatif' : 'Independen'
                const badge = meaning === 'Positif' ? 'bg-green-50 text-green-700' : meaning === 'Negatif' ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'
                return (
                  <tr key={i} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-3 font-medium text-gray-800">{label(r.antecedent)}</td>
                    <td className="px-6 py-3 font-medium text-gray-800">{label(r.consequent)}</td>
                    <td className="px-6 py-3 text-right text-gray-600">{pct(r.support)}</td>
                    <td className="px-6 py-3 text-right text-gray-600">{pct(r.confidence)}</td>
                    <td className="px-6 py-3 text-right font-bold text-gray-900">{r.lift.toFixed(2).replace('.', ',')}</td>
                    <td className="px-6 py-3"><span className={`text-xs font-bold px-2 py-1 rounded-full ${badge}`}>{meaning}</span></td>
                  </tr>
                )
              })}
              {shownRules.length === 0 && (
                <tr><td colSpan={6} className="text-center text-gray-400 py-12">
                  Belum ada aturan. Turunkan minimum support atau confidence, atau tambahkan data pesanan.
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Proses per level */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="font-black text-gray-900">Proses Pembentukan Itemset</h2>
          <p className="text-xs text-gray-500">L1 = 1 produk, L2 = pasangan, L3 = tiga produk, dst. Kandidat di bawah minimum support dibuang.</p>
        </div>
        <div className="divide-y divide-gray-100">
          {result.levels.map((level, idx) => {
            const passed = level.itemsets.filter((s) => s.frequent).length
            return (
              <details key={level.k} open={idx === 0} className="group">
                <summary className="cursor-pointer select-none px-6 py-3 text-sm font-bold text-gray-800 hover:bg-gray-50">
                  L{level.k} &mdash; {level.itemsets.length} kandidat, {passed} lolos
                </summary>
                <div className="overflow-x-auto px-6 pb-4">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-gray-500 text-xs uppercase tracking-widest">
                        <th className="text-left py-2 font-semibold">Itemset</th>
                        <th className="text-right py-2 font-semibold">Jumlah</th>
                        <th className="text-right py-2 font-semibold">Support</th>
                        <th className="text-left py-2 pl-6 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {level.itemsets.slice(0, MAX_LEVEL_ROWS).map((s, i) => (
                        <tr key={i} className={s.frequent ? '' : 'text-gray-400'}>
                          <td className={`py-2 ${s.frequent ? 'font-medium text-gray-800' : 'line-through'}`}>{label(s.items)}</td>
                          <td className="py-2 text-right">{s.count}</td>
                          <td className="py-2 text-right">{pct(s.support)}</td>
                          <td className="py-2 pl-6 text-xs font-bold">{s.frequent ? <span className="text-green-700">Lolos</span> : 'Dibuang'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {level.itemsets.length > MAX_LEVEL_ROWS && (
                    <p className="text-xs text-gray-400 mt-2">Menampilkan {MAX_LEVEL_ROWS} teratas dari {level.itemsets.length} kandidat.</p>
                  )}
                </div>
              </details>
            )
          })}
          {result.levels.length === 0 && (
            <p className="text-center text-gray-400 py-12 text-sm">Belum ada transaksi.</p>
          )}
        </div>
      </div>
    </div>
  )
}
