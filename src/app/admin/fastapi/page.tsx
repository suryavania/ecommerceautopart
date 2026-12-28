// src/app/admin/fastapi/page.tsx - hasil Apriori dan K-Means dari layanan FastAPI, dibandingkan dengan hitungan di website
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { fastapiCall, fastapiConfigured, fastapiUrl } from '@/lib/fastapi'
import { loadTransactions } from '@/lib/association'
import { runApriori } from '@/lib/apriori'
import { loadMiningOrders } from '@/lib/miningData'
import { buildRfm } from '@/lib/miningFeatures'
import { bestOfRuns, standardize } from '@/lib/kmeans'
import { fmt, pct, rp } from '@/lib/miningFormat'
import { Badge, Callout, Card, Stat, btnCls, inputCls, labelCls, tableCls, tdCls, tdRight, thCls, thRight } from '@/components/mining/ui'

export const dynamic = 'force-dynamic'

type SP = { [key: string]: string | undefined }

interface Health { status: string; database: string }
interface ApRule { antecedent_names: string[]; consequent_names: string[]; support: number; confidence: number; lift: number }
interface ApResult { transaction_count: number; min_count: number; frequent_itemset_count: number; rule_count: number; rules: ApRule[] }
interface KmCluster { cluster: number; name: string; size: number; mean_recency: number; mean_frequency: number; mean_monetary: number }
interface KmResult { customers_analyzed: number; k: number; wcss: number; silhouette: number | null; iterations: number; clusters: KmCluster[] }
interface Rec { product_id: number; name?: string; kind: string; confidence: number | null; lift: number | null; based_on: number[] }
interface RecResult { recommendations: Rec[] }

export default async function FastApiPage({ searchParams }: { searchParams: SP }) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')

  const configured = fastapiConfigured()
  const produkParam = (searchParams.produk || '5').replace(/[^0-9,]/g, '')
  const produkIds = produkParam.split(',').map((s) => Number(s)).filter((n) => n > 0).slice(0, 10)

  const health = configured ? await fastapiCall<Health>('/health', { timeoutMs: 8000 }) : null
  const connected = !!health && health.ok

  const [ap, km, rec] = connected
    ? await Promise.all([
        fastapiCall<ApResult>('/apriori?min_support=0.03&min_confidence=0.3&top=10'),
        fastapiCall<KmResult>('/kmeans?k=3&evaluate=false'),
        fastapiCall<RecResult>('/apriori/recommend', { method: 'POST', body: { product_ids: produkIds.length ? produkIds : [5], limit: 4 } }),
      ])
    : [null, null, null]

  // Hitungan yang sama di dalam website (TypeScript) sebagai pembanding.
  let apLocal: { n: number; rules: number; itemsets: number; topLift: number } | null = null
  let kmLocal: { n: number; wcss: number } | null = null
  if (connected) {
    const tx = await loadTransactions()
    const r = runApriori(tx, 0.03, 0.3, 4)
    apLocal = { n: r.transactionCount, rules: r.rules.length, itemsets: r.frequent.length, topLift: r.rules.length ? r.rules[0].lift : 0 }
    const orders = await loadMiningOrders()
    const rfm = buildRfm(orders, new Date())
    if (rfm.length >= 6) {
      const sc = standardize(rfm.map((x) => [x.recency, x.frequency, x.monetary]))
      kmLocal = { n: rfm.length, wcss: bestOfRuns(sc.data, 3, 'plusplus', 10, 42).wcss }
    }
  }
  const apSame = !!(ap && ap.ok && apLocal && ap.data.transaction_count === apLocal.n && ap.data.rule_count === apLocal.rules && ap.data.frequent_itemset_count === apLocal.itemsets && ap.data.rules.length > 0 && Math.abs(ap.data.rules[0].lift - apLocal.topLift) < 1e-9)
  const kmSame = !!(km && km.ok && kmLocal && km.data.customers_analyzed === kmLocal.n && Math.abs(km.data.wcss - kmLocal.wcss) < 1e-6 * Math.max(1, kmLocal.wcss))

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link href="/admin" className="text-xs font-semibold text-gray-500 hover:text-gray-900">&larr; Dashboard</Link>
      <h1 className="text-2xl font-black text-gray-900 mt-1">Layanan FastAPI</h1>
      <p className="text-sm text-gray-500 mt-1 mb-6 max-w-3xl">
        Model Apriori dan K-Means juga tersedia sebagai layanan FastAPI (Python). Halaman ini memanggil layanan tersebut dari server website,
        lalu membandingkan hasilnya dengan hitungan yang berjalan langsung di website. Keduanya memakai data pesanan yang sama.
      </p>

      <Card title="Status koneksi">
        {!configured ? (
          <Callout kind="warn" title="Alamat FastAPI belum diatur">
            Tambahkan baris <code>FASTAPI_URL=&quot;http://127.0.0.1:8000&quot;</code> di berkas <code>.env</code> website, lalu jalankan ulang <code>npm run dev</code>.
          </Callout>
        ) : !health || !health.ok ? (
          <Callout kind="bad" title="Layanan FastAPI tidak terhubung">
            {health && !health.ok ? health.error : ''}. Pastikan layanan sedang berjalan di <code>{fastapiUrl()}</code> (jalankan <code>uvicorn app.main:app</code> di folder fastapi-autopart).
          </Callout>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Stat label="Layanan" value="Terhubung" note={fastapiUrl()} />
            <Stat label="Database layanan" value={health.data.database} note="tabel orders, order_items, products" />
            <Stat label="Waktu jawab /health" value={health.ms + ' ms'} />
            <Stat label="Kecocokan dengan website" value={apSame && kmSame ? 'Sama' : 'Periksa'} note="Apriori dan K-Means" />
          </div>
        )}
      </Card>

      {connected && (
        <>
          <Card title="Apriori dari FastAPI" subtitle="GET /apriori?min_support=0.03&min_confidence=0.3">
            {!ap || !ap.ok ? (
              <Callout kind="bad" title="Gagal">{ap && !ap.ok ? ap.error : ''}</Callout>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                  <Stat label="Transaksi" value={fmt(ap.data.transaction_count, 0)} note={'min. ' + ap.data.min_count + ' transaksi'} />
                  <Stat label="Itemset sering muncul" value={fmt(ap.data.frequent_itemset_count, 0)} />
                  <Stat label="Aturan asosiasi" value={fmt(ap.data.rule_count, 0)} />
                  <Stat label="Waktu jawab" value={ap.ms + ' ms'} />
                </div>
                <Callout kind={apSame ? 'good' : 'warn'} title={apSame ? 'Sama dengan hitungan di website' : 'Berbeda dengan hitungan di website'}>
                  Website menghitung {apLocal ? fmt(apLocal.n, 0) + ' transaksi, ' + apLocal.itemsets + ' itemset, ' + apLocal.rules + ' aturan' : '-'}.
                  {apSame ? '' : ' Perbedaan biasanya muncul bila layanan FastAPI memakai database yang berbeda.'}
                </Callout>
                <div className="overflow-x-auto mt-4">
                  <table className={tableCls}>
                    <thead><tr><th className={thCls}>Jika membeli</th><th className={thCls}>Maka membeli</th><th className={thRight}>Support</th><th className={thRight}>Confidence</th><th className={thRight}>Lift</th></tr></thead>
                    <tbody>
                      {ap.data.rules.map((r, i) => (
                        <tr key={i}>
                          <td className={tdCls}>{r.antecedent_names.join(' + ')}</td>
                          <td className={tdCls}>{r.consequent_names.join(' + ')}</td>
                          <td className={tdRight}>{pct(r.support)}</td>
                          <td className={tdRight}>{pct(r.confidence)}</td>
                          <td className={tdRight}>{fmt(r.lift, 2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Card>

          <Card title="K-Means dari FastAPI" subtitle="GET /kmeans?k=3 (RFM, k-means++, 10 percobaan, benih 42)">
            {!km || !km.ok ? (
              <Callout kind="bad" title="Gagal">{km && !km.ok ? km.error : ''}</Callout>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                  <Stat label="Pelanggan dianalisis" value={fmt(km.data.customers_analyzed, 0)} />
                  <Stat label="WCSS" value={fmt(km.data.wcss, 2)} note={'iterasi ' + km.data.iterations} />
                  <Stat label="Silhouette" value={fmt(km.data.silhouette, 3)} />
                  <Stat label="Waktu jawab" value={km.ms + ' ms'} />
                </div>
                <Callout kind={kmSame ? 'good' : 'warn'} title={kmSame ? 'Sama dengan hitungan di website' : 'Berbeda dengan hitungan di website'}>
                  Website menghitung {kmLocal ? fmt(kmLocal.n, 0) + ' pelanggan dengan WCSS ' + fmt(kmLocal.wcss, 2) : '-'}.
                </Callout>
                <div className="overflow-x-auto mt-4">
                  <table className={tableCls}>
                    <thead><tr><th className={thCls}>Segmen</th><th className={thRight}>Pelanggan</th><th className={thRight}>Recency (hari)</th><th className={thRight}>Frequency</th><th className={thRight}>Monetary rata-rata</th></tr></thead>
                    <tbody>
                      {km.data.clusters.map((c) => (
                        <tr key={c.cluster}>
                          <td className={tdCls}><Badge tone={c.name === 'Pelanggan Setia' ? 'green' : c.name === 'Pelanggan Pasif' ? 'red' : 'blue'}>{c.name}</Badge></td>
                          <td className={tdRight}>{c.size}</td>
                          <td className={tdRight}>{fmt(c.mean_recency, 1)}</td>
                          <td className={tdRight}>{fmt(c.mean_frequency, 1)}</td>
                          <td className={tdRight}>{rp(c.mean_monetary)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </Card>

          <Card title="Rekomendasi keranjang dari FastAPI" subtitle="POST /apriori/recommend">
            <form method="get" className="flex flex-wrap items-end gap-3 mb-4">
              <div className="w-64"><label className={labelCls}>Nomor produk di keranjang (pisahkan koma)</label><input name="produk" defaultValue={produkIds.join(',') || '5'} className={inputCls} /></div>
              <button type="submit" className={btnCls}>Cari rekomendasi</button>
            </form>
            {!rec || !rec.ok ? (
              <Callout kind="bad" title="Gagal">{rec && !rec.ok ? rec.error : ''}</Callout>
            ) : (
              <table className={tableCls}>
                <thead><tr><th className={thCls}>Produk</th><th className={thCls}>Dasar</th><th className={thRight}>Confidence</th><th className={thRight}>Lift</th></tr></thead>
                <tbody>
                  {rec.data.recommendations.map((r) => (
                    <tr key={r.product_id}>
                      <td className={tdCls}>{r.name || 'Produk #' + r.product_id}</td>
                      <td className={tdCls}>{r.kind === 'rule' ? <Badge tone="green">aturan Apriori</Badge> : <Badge tone="gray">terlaris</Badge>}</td>
                      <td className={tdRight}>{r.confidence === null ? '-' : pct(r.confidence)}</td>
                      <td className={tdRight}>{r.lift === null ? '-' : fmt(r.lift, 2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
