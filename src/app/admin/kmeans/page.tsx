// src/app/admin/kmeans/page.tsx - Segmentasi pelanggan dengan K-Means (materi Klastering K-Means)
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { loadCustomers, loadMiningOrders } from '@/lib/miningData'
import { buildRfm, nameClusters } from '@/lib/miningFeatures'
import { bestOfRuns, evaluateK, runKMeans, silhouette, standardize, suggestK } from '@/lib/kmeans'
import type { InitMethod } from '@/lib/kmeans'
import { fmt, numParam, PALETTE, rp } from '@/lib/miningFormat'
import LineChart from '@/components/mining/LineChart'
import ScatterChart from '@/components/mining/ScatterChart'
import { Badge, Callout, Card, Fold, Formula, Stat, Steps, btnCls, inputCls, labelCls, tableCls, tdCls, tdRight, thCls, thRight } from '@/components/mining/ui'

export const dynamic = 'force-dynamic'

type SP = { [key: string]: string | undefined }

const PADI = [[1081, 6142], [2172, 12354], [213, 1202], [828, 4708], [135, 766], [176, 993], [15, 85], [40, 224], [1014, 5758], [889, 5046]]
const PADI_CENTROIDS = [[1000, 10000], [500, 5000], [50, 100]]

export default async function KMeansPage({ searchParams }: { searchParams: SP }) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')

  const [orders, customers] = await Promise.all([loadMiningOrders(), loadCustomers()])
  const nameOf: Record<number, string> = {}
  customers.forEach((c) => { nameOf[c.id] = c.name })
  const rfm = buildRfm(orders, new Date())
  const n = rfm.length

  const method: InitMethod = searchParams.init === 'acak' ? 'acak' : 'plusplus'
  const standar = searchParams.standar !== '0'
  const seed = Math.round(numParam(searchParams.seed, 42, 0, 9999))
  const raw = rfm.map((r) => [r.recency, r.frequency, r.monetary])
  const sc = standardize(raw)
  const data = standar ? sc.data : raw

  const enough = n >= 6
  const kmax = Math.min(8, Math.max(2, n - 1))
  const choices = enough ? evaluateK(data, kmax, method, 10, seed) : []
  const suggested = enough ? suggestK(choices) : 3
  const k = Math.round(numParam(searchParams.k, Math.min(3, kmax), 1, kmax))
  const result = enough ? bestOfRuns(data, k, method, 10, seed) : null
  const sil = result ? silhouette(data, result.assignment, k) : null

  // statistik klaster pada satuan asli
  const stats: { size: number; mean: number[] }[] = []
  if (result) {
    for (let c = 0; c < k; c++) {
      const m = [0, 0, 0]
      let size = 0
      for (let i = 0; i < n; i++) if (result.assignment[i] === c) { size++; for (let d = 0; d < 3; d++) m[d] += raw[i][d] }
      stats.push({ size, mean: size > 0 ? m.map((v) => v / size) : m })
    }
  }
  const names = result ? nameClusters(stats.map((s) => s.mean)) : []
  const centroidOrig = result ? (standar ? result.centroids.map((c) => c.map((v, d) => v * sc.std[d] + sc.mean[d])) : result.centroids) : []

  const padi = runKMeans(PADI, 3, PADI_CENTROIDS)
  const padiMembers = (c: number) => padi.iterations[0].assignment.map((a, i) => (a === c ? 'M' + (i + 1) : '')).filter((s) => s !== '').join(', ')

  const rowsShown = rfm.slice(0, 12)
  const it1 = result ? result.iterations[0] : null

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link href="/admin" className="text-xs font-semibold text-gray-500 hover:text-gray-900">&larr; Dashboard</Link>
      <Link href="/admin/fastapi" className="text-xs font-semibold text-red-600 hover:text-red-700 ml-4">Hasil dari FastAPI &rarr;</Link>
      <h1 className="text-2xl font-black text-gray-900 mt-1">Segmentasi Pelanggan (K-Means)</h1>
      <p className="text-sm text-gray-500 mt-1 mb-6 max-w-3xl">
        Mengelompokkan pelanggan yang berperilaku mirip berdasarkan RFM: <b>Recency</b> (berapa hari sejak belanja terakhir),
        <b> Frequency</b> (berapa kali belanja), dan <b>Monetary</b> (total belanja). Hasilnya membantu menentukan promo yang tepat untuk tiap kelompok.
      </p>

      <Card title="Pengaturan">
        <form method="get" className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
          <div><label className={labelCls}>Jumlah klaster (k)</label><input name="k" defaultValue={k} className={inputCls} /></div>
          <div>
            <label className={labelCls}>Titik awal centroid</label>
            <select name="init" defaultValue={method} className={inputCls}><option value="plusplus">k-means++ (cerdas)</option><option value="acak">Acak</option></select>
          </div>
          <div>
            <label className={labelCls}>Standarisasi fitur</label>
            <select name="standar" defaultValue={standar ? '1' : '0'} className={inputCls}><option value="1">Ya (disarankan)</option><option value="0">Tidak</option></select>
          </div>
          <div><label className={labelCls}>Benih acak</label><input name="seed" defaultValue={seed} className={inputCls} /></div>
          <div><button type="submit" className={btnCls + ' w-full'}>Terapkan</button></div>
        </form>
      </Card>

      {!enough || !result ? (
        <Callout kind="warn" title="Data pelanggan belum cukup">Dibutuhkan minimal 6 pelanggan yang pernah membuat pesanan. Saat ini ada {n}. Jalankan data dummy: <code>node prisma/seed-association.js</code>.</Callout>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Stat label="Pelanggan dianalisis" value={fmt(n, 0)} note="punya pesanan (tanpa yang dibatalkan)" />
            <Stat label="Jumlah klaster" value={String(k)} note={'saran silhouette: k = ' + suggested} />
            <Stat label="WCSS (inertia)" value={fmt(result.wcss, 2)} note="jumlah kuadrat jarak ke centroid" />
            <Stat label="Iterasi sampai berhenti" value={String(result.iterations.length)} note={'silhouette ' + (sil === null ? '-' : fmt(sil, 2))} />
          </div>

          <Card title="Cara kerja K-Means" subtitle="Enam langkah pada materi, semuanya dijalankan pada data pelanggan di halaman ini.">
            <Steps items={[
              { title: 'Tentukan k', body: 'Jumlah klaster yang diinginkan. Di sini k = ' + k + '. Pemilihan k dibantu elbow method di bawah.' },
              { title: 'Bangkitkan k centroid awal', body: method === 'acak' ? 'Dipilih acak dari data.' : 'Dipilih dengan k-means++ (titik awal saling berjauhan) lalu dicoba 10 kali, diambil yang WCSS-nya terkecil, karena titik awal sangat memengaruhi hasil.' },
              { title: 'Hitung jarak Euclidean', body: 'Jarak setiap pelanggan ke tiap centroid: d = akar( (R - Rc)^2 + (F - Fc)^2 + (M - Mc)^2 ).' },
              { title: 'Kelompokkan', body: 'Setiap pelanggan masuk ke klaster dengan centroid terdekat.' },
              { title: 'Hitung centroid baru', body: 'Centroid = rata-rata semua anggota klaster: C = (1/n) x jumlah data.' },
              { title: 'Ulangi', body: 'Kembali ke langkah 3 sampai tidak ada pelanggan yang pindah klaster. Di sini selesai pada iterasi ke-' + result.iterations.length + '.' },
            ]} />
            {standar && <div className="mt-4"><Callout kind="info" title="Mengapa distandarisasi?">Rupiah bernilai jutaan sedangkan frekuensi hanya satuan, jadi tanpa standarisasi jarak hampir seluruhnya ditentukan total belanja. Standarisasi z-score (x - rata-rata) / simpangan baku membuat ketiga fitur setara (slide: StandardScaler).</Callout></div>}
          </Card>

          <Card title="Elbow method: berapa klaster yang tepat?" subtitle="WCSS selalu turun saat k bertambah. Pilih k di titik &quot;siku&quot; tempat penurunannya mulai melandai. Silhouette (makin dekat 1 makin baik) sebagai pembanding.">
            <div className="space-y-6">
              <LineChart
                series={[{ name: 'WCSS', color: PALETTE[0], values: choices.map((c) => c.wcss), dots: true }]}
                total={choices.length}
                xLabels={choices.map((c) => String(c.k))}
                yFormat={(v) => fmt(v, 0)}
                xTitle="Jumlah klaster (k)"
                yTitle="WCSS"
                height={250}
              />
              <div className="overflow-x-auto">
                <table className={tableCls}>
                  <thead><tr><th className={thCls}>k</th><th className={thRight}>WCSS</th><th className={thRight}>Silhouette</th><th className={thCls}></th></tr></thead>
                  <tbody>
                    {choices.map((c) => (
                      <tr key={c.k} className={c.k === k ? 'bg-red-50' : ''}>
                        <td className={tdCls + ' font-semibold'}>{c.k}</td><td className={tdRight}>{fmt(c.wcss, 2)}</td><td className={tdRight}>{fmt(c.silhouette, 3)}</td>
                        <td className={tdCls}>{c.k === k && <Badge tone="red">dipakai</Badge>} {c.k === suggested && <Badge tone="green">saran</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Card>

          <Card title={'Hasil: ' + k + ' segmen pelanggan'} subtitle="Nama segmen diberikan otomatis dari rata-rata RFM tiap klaster.">
            <div className={'grid gap-4 ' + (k >= 4 ? 'md:grid-cols-2 xl:grid-cols-4' : k === 3 ? 'md:grid-cols-3' : k === 2 ? 'md:grid-cols-2' : 'md:grid-cols-1')}>
              {stats.map((s, c) => (
                <div key={c} className="border border-gray-200 rounded-xl p-4" style={{ borderTopColor: PALETTE[c % PALETTE.length], borderTopWidth: 4 }}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-black text-gray-900">Klaster {c + 1}</p>
                    <Badge tone={names[c].tone}>{names[c].name}</Badge>
                  </div>
                  <p className="text-3xl font-black mt-2">{s.size} <span className="text-sm font-semibold text-gray-500">pelanggan</span></p>
                  <dl className="text-sm mt-2 space-y-1">
                    <div className="flex justify-between"><dt className="text-gray-500">Terakhir belanja</dt><dd className="font-semibold">{fmt(s.mean[0], 0)} hari lalu</dd></div>
                    <div className="flex justify-between"><dt className="text-gray-500">Rata-rata frekuensi</dt><dd className="font-semibold">{fmt(s.mean[1], 1)} pesanan</dd></div>
                    <div className="flex justify-between"><dt className="text-gray-500">Rata-rata belanja</dt><dd className="font-semibold">{rp(s.mean[2])}</dd></div>
                  </dl>
                  <p className="text-xs text-gray-600 mt-3 leading-relaxed">{names[c].action}</p>
                </div>
              ))}
            </div>
            <div className="mt-6">
              <p className="text-sm font-bold text-gray-800 mb-2">Sebaran pelanggan (lingkaran besar = centroid)</p>
              <ScatterChart
                points={rfm.map((r, i) => ({ x: r.frequency, y: r.monetary, c: result.assignment[i] }))}
                centroids={centroidOrig.map((c, i) => ({ x: c[1], y: c[2], c: i }))}
                colors={PALETTE}
                xTitle="Frekuensi (jumlah pesanan)"
                yTitle="Total belanja (juta Rp)"
                yFormat={(v) => fmt(v / 1e6, 1)}
                xFormat={(v) => fmt(v, 0)}
              />
            </div>
            <Fold title={'Daftar pelanggan per klaster (' + n + ')'}>
              <div className="overflow-x-auto max-h-96">
                <table className={tableCls}>
                  <thead><tr><th className={thCls}>Pelanggan</th><th className={thRight}>Recency (hari)</th><th className={thRight}>Frekuensi</th><th className={thRight}>Total belanja</th><th className={thCls}>Klaster</th></tr></thead>
                  <tbody>
                    {rfm.map((r, i) => (
                      <tr key={r.userId}>
                        <td className={tdCls}>{nameOf[r.userId] || 'Pelanggan #' + r.userId}</td><td className={tdRight}>{fmt(r.recency, 0)}</td><td className={tdRight}>{fmt(r.frequency, 0)}</td><td className={tdRight}>{rp(r.monetary)}</td>
                        <td className={tdCls}><Badge tone={names[result.assignment[i]].tone}>{result.assignment[i] + 1}. {names[result.assignment[i]].name}</Badge></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Fold>
          </Card>

          <Card title="Langkah perhitungan (iterasi)" subtitle="Persis seperti tabel jarak pada slide, untuk 10 pelanggan pertama.">
            {result.iterations.map((it) => (
              <Fold key={it.iteration} title={'Iterasi ' + it.iteration + ' - ' + (it.iteration === 1 ? 'semua data dikelompokkan' : it.moved === 0 ? 'tidak ada yang pindah, berhenti' : it.moved + ' data pindah klaster')} open={it.iteration === 1}>
                <p className="font-bold mb-1">Centroid yang dipakai{standar ? ' (dalam nilai standar)' : ''}</p>
                <div className="overflow-x-auto mb-3">
                  <table className={tableCls}>
                    <thead><tr><th className={thCls}></th><th className={thRight}>Recency</th><th className={thRight}>Frequency</th><th className={thRight}>Monetary</th></tr></thead>
                    <tbody>{it.centroids.map((c, ci) => <tr key={ci}><td className={tdCls + ' font-semibold'}>C{ci + 1}</td>{c.map((v, d) => <td key={d} className={tdRight}>{fmt(v, standar ? 3 : 1)}</td>)}</tr>)}</tbody>
                  </table>
                </div>
                <p className="font-bold mb-1">Jarak Euclidean setiap pelanggan ke centroid (terkecil ditandai)</p>
                <div className="overflow-x-auto">
                  <table className={tableCls}>
                    <thead><tr><th className={thCls}></th>{rowsShown.map((_, i) => <th key={i} className={thRight}>M{i + 1}</th>)}</tr></thead>
                    <tbody>
                      {it.distances.map((row, ci) => (
                        <tr key={ci}>
                          <td className={tdCls + ' font-semibold'}>C{ci + 1}</td>
                          {rowsShown.map((_, i) => <td key={i} className={tdRight + (it.assignment[i] === ci ? ' bg-yellow-100 font-bold text-gray-900' : '')}>{fmt(row[i], 3)}</td>)}
                        </tr>
                      ))}
                      <tr><td className={tdCls + ' font-semibold'}>Masuk</td>{rowsShown.map((_, i) => <td key={i} className={tdRight}>C{it.assignment[i] + 1}</td>)}</tr>
                    </tbody>
                  </table>
                </div>
              </Fold>
            ))}
            {it1 && <p className="text-xs text-gray-400">Hanya 10 pelanggan pertama yang ditampilkan agar tabel tidak terlalu lebar; perhitungan memakai seluruh {n} pelanggan.</p>}
          </Card>
        </>
      )}

      <Card title="Verifikasi dengan contoh dosen: panen padi" subtitle="Algoritma yang sama dijalankan pada dataset slide (10 data, k = 3, centroid awal C1 = (1000, 10000), C2 = (500, 5000), C3 = (50, 100)).">
        <div className="grid md:grid-cols-2 gap-4">
          <div className="overflow-x-auto">
            <table className={tableCls}>
              <thead><tr><th className={thCls}></th>{PADI.map((_, i) => <th key={i} className={thRight}>M{i + 1}</th>)}</tr></thead>
              <tbody>
                {padi.iterations[0].distances.map((row, ci) => (
                  <tr key={ci}><td className={tdCls + ' font-semibold'}>C{ci + 1}</td>{row.map((v, i) => <td key={i} className={tdRight + (padi.iterations[0].assignment[i] === ci ? ' bg-yellow-100 font-bold' : '')}>{fmt(v, 2)}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="text-sm space-y-2">
            <p><b>Iterasi 1:</b> C1 = {'{' + padiMembers(0) + '}'}; C2 = {'{' + padiMembers(1) + '}'}; C3 = {'{' + padiMembers(2) + '}'}</p>
            <p><b>Centroid baru:</b> {padi.iterations[1].centroids.map((c, i) => 'C' + (i + 1) + ' = (' + fmt(c[0], 1) + '; ' + fmt(c[1], 1) + ')').join(' | ')}</p>
            <p><b>Iterasi 2:</b> {padi.iterations[1].moved === 0 ? 'tidak ada data yang pindah, sehingga proses berhenti.' : padi.iterations[1].moved + ' data pindah.'}</p>
            <Callout kind="good">Hasilnya sama dengan slide: {'{M2}'}, {'{M1, M4, M9, M10}'}, {'{M3, M5, M6, M7, M8}'}.</Callout>
          </div>
        </div>
        <div className="mt-4"><Formula>{'Euclidean: d(i,j) = akar( jumlah (x_ik - x_jk)^2 )\nContoh slide: A = [0,3,4,5], B = [7,6,3,-1]  ->  d = akar(49 + 9 + 1 + 36) = 9,747'}</Formula></div>
      </Card>

      <Card title="Kelemahan K-Means (perlu diketahui)">
        <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">
          <li>Jumlah klaster k harus ditentukan di awal (dibantu elbow method dan silhouette).</li>
          <li>Mudah terganggu data tidak valid/pencilan, karena pusat klaster adalah rata-rata anggotanya.</li>
          <li>Hasil sangat bergantung pada titik awal centroid (karena itu dicoba 10 kali).</li>
          <li>Hasil partisi tidak berhirarki, sehingga tidak ada segmentasi yang mutlak lebih baik dari yang lain.</li>
        </ul>
      </Card>
    </div>
  )
}
