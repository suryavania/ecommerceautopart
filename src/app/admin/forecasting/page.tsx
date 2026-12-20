// src/app/admin/forecasting/page.tsx - Forecasting penjualan & perencanaan stok (Modul Forecasting)
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { loadMiningOrders, loadProducts } from '@/lib/miningData'
import { orderEvents, weeklyUnitsByProduct } from '@/lib/miningFeatures'
import type { Measure } from '@/lib/miningFeatures'
import {
  ALL_MODELS, MODEL_INFO, buildSeries, buildWindows, decompose, dayName, evaluateModels, forecastWith,
  periodLabel, planStock, sampleCount, trendSlope, walkForward,
} from '@/lib/forecasting'
import type { ForecastConfig, ModelResult, Scale } from '@/lib/forecasting'
import { manualCalcs } from '@/lib/forecastExplain'
import { fmt, numParam, PALETTE } from '@/lib/miningFormat'
import LineChart from '@/components/mining/LineChart'
import type { LineSeries } from '@/components/mining/LineChart'
import { Badge, Callout, Card, Fold, Formula, Stat, btnCls, inputCls, labelCls, tableCls, tdCls, tdRight, thCls, thRight } from '@/components/mining/ui'

export const dynamic = 'force-dynamic'

const DEFAULTS: Record<Scale, { m: number; window: number; k: number; test: number; horizon: number; unit: string }> = {
  harian: { m: 7, window: 7, k: 7, test: 14, horizon: 7, unit: 'hari' },
  mingguan: { m: 4, window: 4, k: 4, test: 6, horizon: 4, unit: 'minggu' },
  bulanan: { m: 12, window: 3, k: 3, test: 3, horizon: 3, unit: 'bulan' },
}

type SP = { [key: string]: string | undefined }

function yFmtFor(measure: Measure) {
  if (measure === 'omzet') return (v: number) => (Math.abs(v) >= 1e6 ? fmt(v / 1e6, 1) + ' jt' : fmt(v / 1e3, 0) + ' rb')
  return (v: number) => fmt(v, Math.abs(v) < 10 ? 1 : 0)
}

function valFmt(measure: Measure, v: number) {
  return measure === 'omzet' ? 'Rp ' + fmt(v, 0) : fmt(v, v < 10 ? 1 : 0)
}

function readingNotes(models: ModelResult[], alphaUsed: number | null): string[] {
  const notes: string[] = []
  const naive = models.filter((m) => m.key === 'naive')[0]
  const ses = models.filter((m) => m.key === 'ses')[0]
  const best = models[0]
  if (naive && ses && Math.abs(naive.metrics.rmse - ses.metrics.rmse) < 1e-6) {
    notes.push('Naive dan SES menghasilkan angka yang sama persis: parameter alpha yang dioptimalkan bernilai ' + fmt(alphaUsed === null ? 1 : alphaUsed, 2) + ', sehingga SES hanya mengulang nilai terakhir. Ramalannya datar.')
  }
  if (best && naive) {
    if (best.key === 'naive') notes.push('Tidak ada model yang mengalahkan baseline Naive. Model yang lebih rumit tanpa nilai tambah sebaiknya tidak dipakai (Bab 5.5).')
    else notes.push(best.name + ' terbaik (RMSE ' + fmt(best.metrics.rmse, 2) + ' dibanding Naive ' + fmt(naive.metrics.rmse, 2) + '), jadi model ini terbukti lebih berguna daripada baseline.')
  }
  const neg = models.filter((m) => m.metrics.r2 !== null && (m.metrics.r2 as number) < 0).map((m) => m.name)
  if (neg.length > 0) notes.push('R2 negatif pada ' + neg.join(', ') + ': ramalannya lebih buruk daripada sekadar menebak rata-rata data uji.')
  if (models.some((m) => m.metrics.mape === null)) notes.push('MAPE tidak dihitung karena ada periode uji dengan nilai aktual 0 (pembagian dengan nol). Gunakan MAE atau RMSE.')
  return notes
}

export default async function ForecastingPage({ searchParams }: { searchParams: SP }) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')

  const scale: Scale = searchParams.skala === 'harian' || searchParams.skala === 'bulanan' ? searchParams.skala : 'mingguan'
  const measure: Measure = searchParams.ukuran === 'omzet' || searchParams.ukuran === 'pesanan' ? searchParams.ukuran : 'unit'
  const def = DEFAULTS[scale]
  const [orders, products] = await Promise.all([loadMiningOrders(), loadProducts()])
  const productId = searchParams.produk && Number(searchParams.produk) > 0 ? Number(searchParams.produk) : null
  const product = productId === null ? null : products.filter((p) => p.id === productId)[0] || null
  const now = new Date()

  const events = orderEvents(orders, measure, product ? product.id : null)
  const series = buildSeries(events, scale, now)
  const y = series.values
  const n = y.length

  const testLen = Math.max(2, Math.min(Math.floor(n / 3), Math.round(numParam(searchParams.uji, def.test, 2, 60))))
  const trainLen = n - testLen
  const alphaRaw = searchParams.alpha
  const alphaParam = alphaRaw === undefined || alphaRaw === '' || alphaRaw === 'auto' ? null : numParam(alphaRaw, 0.5, 0.01, 1)
  const cfg: ForecastConfig = {
    m: Math.round(numParam(searchParams.m, def.m, 2, 52)),
    k: Math.round(numParam(searchParams.k, def.k, 1, 52)),
    alpha: alphaParam,
    K: Math.round(numParam(searchParams.K, 3, 1, 15)),
    window: Math.max(1, Math.min(Math.round(numParam(searchParams.window, def.window, 1, 52)), Math.max(1, Math.floor(trainLen / 3)))),
  }
  const horizon = Math.round(numParam(searchParams.horizon, def.horizon, 1, 26))
  const lead = Math.round(numParam(searchParams.lead, 2, 1, 8))

  const enough = n >= 8
  const train = y.slice(0, trainLen)
  const test = y.slice(trainLen)
  const models: ModelResult[] = enough ? evaluateModels(train, test, cfg, ALL_MODELS).sort((a, b) => a.metrics.rmse - b.metrics.rmse) : []
  const best = models[0]
  const naiveRes = models.filter((m) => m.key === 'naive')[0]
  const alphaUsed = enough ? (cfg.alpha === null ? Number((models.filter((m) => m.key === 'ses')[0] || { note: 'alpha = 1.00' }).note.replace('alpha = ', '')) : cfg.alpha) : null

  const wfSplits = Math.max(0, Math.min(5, Math.floor((n - Math.max(cfg.window + 3, cfg.m)) / testLen)))
  const wf = enough && wfSplits >= 2 ? walkForward(y, wfSplits, testLen, cfg, ['naive', 'snaive', 'ma', 'knn', 'linlag', 'lintime']) : null
  const future = enough && best ? forecastWith(best.key, y, horizon, cfg) : null
  const trend = enough ? trendSlope(y) : null
  const kind = y.length > 0 && Math.min.apply(null, y) > 0 ? 'multiplicative' : 'additive'
  const dec = enough ? decompose(y, cfg.m, kind) : null
  const manual = enough ? manualCalcs(y, cfg) : []

  // ----- grafik
  const xLabels = series.labels
  const dataSeries: LineSeries[] = [{ name: 'Data aktual', color: PALETTE[0], values: y }]
  if (trend) {
    const line: number[] = []
    for (let i = 0; i < n; i++) line.push(trend.a + trend.b * (i + 1))
    dataSeries.push({ name: 'Garis tren', color: '#9ca3af', values: line, dashed: true, width: 1.5 })
  }
  const shown: ModelResult[] = []
  for (let i = 0; i < models.length && shown.length < 3; i++) shown.push(models[i])
  if (naiveRes && shown.indexOf(naiveRes) < 0) shown.push(naiveRes)
  const cmpSeries: LineSeries[] = [{ name: 'Data aktual', color: '#111827', values: y, width: 2.5 }]
  shown.forEach((m, i) => cmpSeries.push({ name: m.name, color: PALETTE[(i + 1) % PALETTE.length], values: m.forecast, offset: trainLen, dashed: true, dots: testLen <= 14 }))
  const tail = Math.min(n, Math.max(testLen * 3, 24))
  const futSeries: LineSeries[] = [{ name: 'Data aktual', color: PALETTE[0], values: y.slice(n - tail), offset: 0 }]
  const futLabels: string[] = xLabels.slice(n - tail)
  if (future) {
    const fv: (number | null)[] = []
    for (let i = 0; i < tail - 1; i++) fv.push(null)
    fv.push(y[n - 1])
    for (let i = 0; i < future.values.length; i++) {
      fv.push(Math.max(0, future.values[i]))
      futLabels.push(periodLabel(series.startIndex + n + i, scale))
    }
    futSeries.push({ name: 'Ramalan (' + (best ? best.name : '') + ')', color: PALETTE[1], values: fv, dashed: true, dots: true })
  }
  const yf = yFmtFor(measure)

  // ----- perencanaan stok (per produk, mingguan)
  const wk = weeklyUnitsByProduct(orders, now)
  const cfgW: ForecastConfig = { m: 4, k: 4, alpha: null, K: 3, window: 4 }
  const order: Record<string, number> = { 'Habis': 0, 'Kritis': 1, 'Segera restok': 2, 'Aman': 3, 'Tanpa data': 4 }
  const plans = products
    .map((p) => {
      const s = wk.byProduct[p.id] || new Array(wk.length).fill(0)
      const plan = planStock(s, p.stock, 4, lead, cfgW)
      const last4 = s.slice(Math.max(0, s.length - 4))
      let sum = 0
      for (let i = 0; i < last4.length; i++) sum += last4[i]
      return { p, plan, recent: last4.length > 0 ? sum / last4.length : 0 }
    })
    .sort((a, b) => (order[a.plan.status] - order[b.plan.status]) || ((a.plan.coverWeeks === null ? 1e9 : a.plan.coverWeeks) - (b.plan.coverWeeks === null ? 1e9 : b.plan.coverWeeks)))
  const tone = (s: string) => (s === 'Aman' ? 'green' : s === 'Segera restok' ? 'amber' : s === 'Tanpa data' ? 'gray' : 'red')
  const urgent = plans.filter((x) => x.plan.status === 'Habis' || x.plan.status === 'Kritis').length

  const win = buildWindows(y.slice(0, Math.min(n, cfg.window + 4)), cfg.window, 1)

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link href="/admin/analitik" className="text-xs font-semibold text-gray-500 hover:text-gray-900">&larr; Analitik Data Mining</Link>
      <h1 className="text-2xl font-black text-gray-900 mt-1">Forecasting Penjualan dan Perencanaan Stok</h1>
      <p className="text-sm text-gray-500 mt-1 mb-6 max-w-3xl">
        Meramalkan penjualan periode berikutnya dari data pesanan (deret waktu) dengan metode pada Modul Forecasting:
        Naive, Seasonal Naive, Moving Average, Simple Exponential Smoothing, KNN, dan Regresi Linier. Hasilnya dipakai
        untuk memperkirakan kapan stok produk akan habis.
      </p>

      <Card title="Pengaturan" subtitle="Ubah lalu tekan Terapkan. Nilai kosong memakai nilai bawaan yang sesuai skala waktu.">
        <form method="get" className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className={labelCls}>Skala waktu</label>
            <select name="skala" defaultValue={scale} className={inputCls}>
              <option value="harian">Harian</option><option value="mingguan">Mingguan</option><option value="bulanan">Bulanan</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Yang diramal</label>
            <select name="ukuran" defaultValue={measure} className={inputCls}>
              <option value="unit">Unit terjual</option><option value="omzet">Omzet (Rp)</option><option value="pesanan">Jumlah pesanan</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className={labelCls}>Produk</label>
            <select name="produk" defaultValue={product ? String(product.id) : ''} className={inputCls}>
              <option value="">Semua produk</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div><label className={labelCls}>Panjang musim (m)</label><input name="m" defaultValue={cfg.m} className={inputCls} /></div>
          <div><label className={labelCls}>Window lag (n_in)</label><input name="window" defaultValue={cfg.window} className={inputCls} /></div>
          <div><label className={labelCls}>Moving average (k)</label><input name="k" defaultValue={cfg.k} className={inputCls} /></div>
          <div><label className={labelCls}>Tetangga KNN (K)</label><input name="K" defaultValue={cfg.K} className={inputCls} /></div>
          <div><label className={labelCls}>Alpha SES (auto / 0-1)</label><input name="alpha" defaultValue={alphaParam === null ? 'auto' : String(alphaParam)} className={inputCls} /></div>
          <div><label className={labelCls}>Panjang data uji</label><input name="uji" defaultValue={testLen} className={inputCls} /></div>
          <div><label className={labelCls}>Ramal ke depan ({def.unit})</label><input name="horizon" defaultValue={horizon} className={inputCls} /></div>
          <div><label className={labelCls}>Lead time restok (minggu)</label><input name="lead" defaultValue={lead} className={inputCls} /></div>
          <div className="col-span-2 md:col-span-1"><button type="submit" className={btnCls + ' w-full'}>Terapkan</button></div>
        </form>
      </Card>

      {!enough && (
        <Callout kind="warn" title="Data belum cukup untuk diramal">
          Hanya ada {n} periode {def.unit} lengkap{product ? ' untuk produk ini' : ''}. Forecasting butuh minimal 8 periode. Pilih skala waktu yang lebih kecil
          (mis. harian), pilih semua produk, atau jalankan data dummy: <code>node prisma/seed-association.js</code>.
        </Callout>
      )}

      {enough && best && trend && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Stat label="Periode data" value={fmt(n, 0) + ' ' + def.unit} note={xLabels[0] + ' sampai ' + xLabels[n - 1]} />
            <Stat label="Rata-rata per periode" value={valFmt(measure, trend.mean)} note={'tren ' + (trend.b >= 0 ? 'naik ' : 'turun ') + fmt(Math.abs(trend.mean === 0 ? 0 : (trend.b / trend.mean) * 100), 1) + '% per ' + def.unit} />
            <Stat label="Model terbaik (RMSE)" value={best.name} note={'RMSE ' + fmt(best.metrics.rmse, 2) + (naiveRes && naiveRes !== best ? ' | Naive ' + fmt(naiveRes.metrics.rmse, 2) : ' | MAPE ' + fmt(best.metrics.mape, 1) + '%')} />
            <Stat label="Stok perlu perhatian" value={fmt(urgent, 0) + ' produk'} note="berstatus Habis atau Kritis" />
          </div>

          <Card title="1. Data dan komponen deret waktu" subtitle="Bab 2: sebuah deret terdiri dari tren, musiman, siklus, dan sisa (noise).">
            <LineChart series={dataSeries} total={n} xLabels={xLabels} markerAt={trainLen} markerLabel="data uji" yFormat={yf} height={260} />
            <div className="grid lg:grid-cols-2 gap-4 mt-4">
              <Callout kind="info" title="Tren">
                Garis tren y = {fmt(trend.a, 2)} {trend.b >= 0 ? '+' : '-'} {fmt(Math.abs(trend.b), 3)} t. Penjualan cenderung <b>{trend.b >= 0 ? 'naik' : 'turun'}</b> sekitar {valFmt(measure, Math.abs(trend.b))} setiap {def.unit}.
              </Callout>
              <Callout kind="info" title={'Model ' + (kind === 'multiplicative' ? 'multiplikatif' : 'aditif')}>
                {kind === 'multiplicative'
                  ? 'Semua nilai positif, dipakai model multiplikatif: y = T x S x R. Indeks musiman sekitar 1 (1,2 berarti sekitar 20% di atas tren).'
                  : 'Ada nilai 0, dipakai model aditif: y = T + S + R. Indeks musiman berupa selisih terhadap tren.'}
              </Callout>
            </div>
            {dec ? (
              <div className="mt-4 overflow-x-auto">
                <p className="text-sm font-bold text-gray-800 mb-2">Indeks musiman (panjang musim m = {cfg.m})</p>
                <table className={tableCls}>
                  <thead><tr>{dec.seasonal.map((_, i) => <th key={i} className={thRight}>{scale === 'harian' ? dayName(series.startIndex + i) : 'Fase ' + (i + 1)}</th>)}</tr></thead>
                  <tbody><tr>{dec.seasonal.map((s, i) => <td key={i} className={tdRight}>{fmt(s, 2)}</td>)}</tr></tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-gray-400 mt-3">Dekomposisi musiman butuh data minimal 2 musim penuh (2 x m = {2 * cfg.m} periode).</p>
            )}
          </Card>

          <Card title="2. Framing: data diubah menjadi pasangan input-output" subtitle="Bab 4: algoritma pemelajaran mesin (KNN, regresi) tidak mengenal waktu, jadi nilai masa lalu (lag) dijadikan fitur.">
            <Formula>{'N_sampel = N - n_in - n_out + 1\nData latih N = ' + trainLen + ', n_in = ' + cfg.window + ', n_out = 1  ->  ' + trainLen + ' - ' + cfg.window + ' - 1 + 1 = ' + sampleCount(trainLen, cfg.window, 1) + ' baris latih (many-to-one)'}</Formula>
            <div className="overflow-x-auto mt-3">
              <table className={tableCls}>
                <thead><tr><th className={thCls}>Baris</th><th className={thCls}>Input X (lag)</th><th className={thCls}>Output y</th></tr></thead>
                <tbody>
                  {win.X.map((x, i) => (
                    <tr key={i}><td className={tdCls}>{i + 1}</td><td className={tdCls}>[{x.map((v) => fmt(v, 0)).join(', ')}]</td><td className={tdCls}>{fmt(win.Y[i][0], 0)}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid md:grid-cols-3 gap-3 mt-4 text-sm">
              <Callout kind="info" title="Many-to-one"><p>Banyak input, satu output. Paling umum; dipakai KNN dan regresi di halaman ini. Untuk meramal jauh ke depan diulang (recursive).</p></Callout>
              <Callout kind="info" title="One-to-many"><p>Satu input, banyak output. Satu titik membawa sedikit informasi, sehingga jarang menjadi pilihan terbaik pada deret univariat.</p></Callout>
              <Callout kind="info" title="Many-to-many"><p>Banyak input, banyak output sekaligus (multi-step, strategi direct). Pada tabel hasil ada &quot;Regresi Linier (direct)&quot; sebagai contohnya.</p></Callout>
            </div>
          </Card>

          <Card title="3. Hasil evaluasi pada data uji" subtitle={'Split kronologis: ' + trainLen + ' ' + def.unit + ' pertama untuk latih, ' + testLen + ' ' + def.unit + ' terakhir untuk uji. Diurutkan dari RMSE terkecil.'}>
            <div className="overflow-x-auto">
              <table className={tableCls}>
                <thead>
                  <tr><th className={thCls}>Model</th><th className={thCls}>Jenis</th><th className={thRight}>MAE</th><th className={thRight}>MSE</th><th className={thRight}>RMSE</th><th className={thRight}>MAPE (%)</th><th className={thRight}>R2</th><th className={thCls}>Parameter</th></tr>
                </thead>
                <tbody>
                  {models.map((m, i) => (
                    <tr key={m.key} className={i === 0 ? 'bg-green-50' : ''}>
                      <td className={tdCls + ' font-semibold text-gray-900'}>{m.name} {i === 0 && <Badge tone="green">terbaik</Badge>}</td>
                      <td className={tdCls}>{m.kind}</td>
                      <td className={tdRight}>{fmt(m.metrics.mae, 2)}</td>
                      <td className={tdRight}>{fmt(m.metrics.mse, 0)}</td>
                      <td className={tdRight}>{fmt(m.metrics.rmse, 2)}</td>
                      <td className={tdRight}>{fmt(m.metrics.mape, 2)}</td>
                      <td className={tdRight}>{fmt(m.metrics.r2, 2)}</td>
                      <td className={tdCls + ' text-xs text-gray-500'}>{m.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4"><LineChart series={cmpSeries} total={n} xLabels={xLabels} markerAt={trainLen} markerLabel="data uji" yFormat={yf} height={280} /></div>
            <p className="text-xs text-gray-400 mt-1">Garis putus-putus = ramalan {testLen} periode ke depan dari data latih (ditampilkan 3 model terbaik dan Naive).</p>
            <div className="mt-4 space-y-2">
              {readingNotes(models, alphaUsed).map((t, i) => <Callout key={i} kind="info">{t}</Callout>)}
            </div>
            <Fold title="Rumus metrik evaluasi (Bab 5)">
              <Formula>{'e_t   = y_t - y^_t   (e > 0: ramalan terlalu rendah, e < 0: terlalu tinggi)\nMAE   = (1/n) SUM |y_t - y^_t|\nMSE   = (1/n) SUM (y_t - y^_t)^2\nRMSE  = akar(MSE)\nMAPE  = (100%/n) SUM |(y_t - y^_t) / y_t|     gagal bila ada y_t = 0\nR2    = 1 - SUM(y_t - y^_t)^2 / SUM(y_t - y_rata)^2   (negatif = lebih buruk dari menebak rata-rata)'}</Formula>
            </Fold>
          </Card>

          {wf && (
            <Card title="4. Walk-forward validation" subtitle={'Evaluasi diulang di ' + wfSplits + ' titik waktu (data latih terus bertambah, data uji ' + testLen + ' ' + def.unit + ' tepat sesudahnya), lalu dirata-rata. Satu split saja bisa kebetulan menguntungkan atau merugikan sebuah model.'}>
              <div className="overflow-x-auto">
                <table className={tableCls}>
                  <thead><tr><th className={thCls}>Model</th><th className={thRight}>Lipatan</th><th className={thRight}>MAE rata-rata</th><th className={thRight}>RMSE rata-rata</th><th className={thRight}>MAPE rata-rata (%)</th><th className={thRight}>R2 rata-rata</th></tr></thead>
                  <tbody>
                    {wf.rows.slice().sort((a, b) => a.rmse - b.rmse).map((r) => (
                      <tr key={r.key}><td className={tdCls + ' font-semibold text-gray-900'}>{r.name}</td><td className={tdRight}>{r.folds}</td><td className={tdRight}>{fmt(r.mae, 2)}</td><td className={tdRight}>{fmt(r.rmse, 2)}</td><td className={tdRight}>{fmt(r.mape, 2)}</td><td className={tdRight}>{fmt(r.r2, 2)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <Card title="5. Hitung manual langkah demi langkah" subtitle="Dari data terakhir pada tabel di atas, berikut cara tiap metode menghasilkan ramalan periode berikutnya (Bab 3).">
            {manual.map((m) => (
              <Fold key={m.key} title={m.title + '  ->  ' + (m.result === null ? '-' : valFmt(measure, m.result))}>
                <Formula>{m.formula}</Formula>
                <ul className="mt-3 space-y-1 list-disc pl-5">{m.lines.map((l, i) => <li key={i} className="font-mono text-[13px]">{l}</li>)}</ul>
                {m.note && <div className="mt-3"><Callout kind="warn">{m.note}</Callout></div>}
              </Fold>
            ))}
          </Card>

          <Card title={'6. Ramalan ' + horizon + ' ' + def.unit + ' ke depan'} subtitle={'Model terbaik (' + best.name + ') dilatih ulang dengan seluruh data, lalu dipakai meramal (langkah 12 alur kerja forecasting).'}>
            {future && (
              <>
                <LineChart series={futSeries} total={tail + future.values.length} xLabels={futLabels} yFormat={yf} height={260} />
                <div className="overflow-x-auto mt-3">
                  <table className={tableCls}>
                    <thead><tr><th className={thCls}>Periode</th><th className={thRight}>Ramalan</th></tr></thead>
                    <tbody>{future.values.map((v, i) => <tr key={i}><td className={tdCls}>{periodLabel(series.startIndex + n + i, scale)}</td><td className={tdRight}>{valFmt(measure, Math.max(0, v))}</td></tr>)}</tbody>
                  </table>
                </div>
              </>
            )}
          </Card>
        </>
      )}

      <Card
        title="7. Perencanaan stok produk"
        subtitle={'Setiap produk diramal per minggu (model terbaik dipilih otomatis dari data uji produk itu), lalu dibandingkan dengan stok yang ada. Lead time restok ' + lead + ' minggu.'}
      >
        <div className="overflow-x-auto">
          <table className={tableCls}>
            <thead>
              <tr>
                <th className={thCls}>Produk</th><th className={thRight}>Stok</th><th className={thRight}>Terjual / minggu (4 mgg terakhir)</th>
                <th className={thRight}>Ramalan 4 minggu</th><th className={thRight}>Stok cukup untuk</th><th className={thCls}>Model</th><th className={thCls}>Status</th><th className={thRight}>Saran restok</th>
              </tr>
            </thead>
            <tbody>
              {plans.map(({ p, plan, recent }) => (
                <tr key={p.id}>
                  <td className={tdCls + ' font-semibold text-gray-900'}>{p.name}</td>
                  <td className={tdRight}>{fmt(p.stock, 0)}</td>
                  <td className={tdRight}>{fmt(recent, 1)}</td>
                  <td className={tdRight}>{plan.weekly.length > 0 ? fmt(plan.demandHorizon, 0) + ' unit' : '-'}</td>
                  <td className={tdRight}>{plan.coverWeeks === null ? '-' : fmt(plan.coverWeeks, 1) + ' minggu'}</td>
                  <td className={tdCls + ' text-xs text-gray-500'}>{plan.model}</td>
                  <td className={tdCls}><Badge tone={tone(plan.status) as 'green' | 'amber' | 'red' | 'gray'}>{plan.status}</Badge></td>
                  <td className={tdRight}>{plan.reorderQty > 0 ? '+' + fmt(plan.reorderQty, 0) : '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid md:grid-cols-2 gap-3 mt-4">
          <Callout kind="info" title="Cara membaca status">
            <b>Habis</b>: stok 0. <b>Kritis</b>: stok lebih kecil dari ramalan kebutuhan selama lead time ({lead} minggu). <b>Segera restok</b>: stok kurang dari ramalan 4 minggu. <b>Aman</b>: stok cukup untuk 4 minggu.
          </Callout>
          <Callout kind="info" title="Saran restok">
            Jumlah = ramalan kebutuhan 4 minggu + 20% stok pengaman - stok sekarang. Ubah stok di <Link href="/admin/products" className="underline font-semibold">Kelola Produk</Link>.
            Stok otomatis berkurang setiap ada pesanan, sehingga ramalan ini selalu memakai angka terbaru.
          </Callout>
        </div>
      </Card>

      <Card title="Kesalahan umum pada forecasting" subtitle="Bab 6">
        <div className="overflow-x-auto">
          <table className={tableCls}>
            <thead><tr><th className={thCls}>Kesalahan</th><th className={thCls}>Akibat</th><th className={thCls}>Cara menghindari</th></tr></thead>
            <tbody>
              <tr><td className={tdCls}>Mengacak data sebelum split</td><td className={tdCls}>Data leakage; hasil terlalu optimis</td><td className={tdCls}>Split berurutan waktu (dipakai di halaman ini)</td></tr>
              <tr><td className={tdCls}>Tidak memakai baseline</td><td className={tdCls}>Tidak tahu apakah model berguna</td><td className={tdCls}>Selalu bandingkan dengan Naive / Seasonal Naive</td></tr>
              <tr><td className={tdCls}>MAPE saat ada nilai aktual 0</td><td className={tdCls}>Pembagian dengan nol</td><td className={tdCls}>Gunakan MAE atau RMSE</td></tr>
              <tr><td className={tdCls}>KNN pada data bertren tanpa penanganan</td><td className={tdCls}>Ramalan meremehkan nilai tinggi</td><td className={tdCls}>Pakai model yang bisa ekstrapolasi (regresi)</td></tr>
              <tr><td className={tdCls}>Menilai model dari satu split saja</td><td className={tdCls}>Kesimpulan tidak stabil</td><td className={tdCls}>Walk-forward validation</td></tr>
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-xs text-gray-400">Metode: {MODEL_INFO.map((m) => m.name).join(', ')}. Sumber: Modul Forecasting, Penambangan Data.</p>
    </div>
  )
}
