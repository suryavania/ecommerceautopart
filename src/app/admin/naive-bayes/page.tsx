// src/app/admin/naive-bayes/page.tsx - Klasifikasi risiko pembatalan pesanan dengan Naive Bayes
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { loadMiningOrders } from '@/lib/miningData'
import { labelledOrders, NB_CLASS, NB_FEATURES, NB_POSITIVE, orderFeatures, payLabel } from '@/lib/miningFeatures'
import { classify, evaluate, predictNB, splitRows, trainNB } from '@/lib/naiveBayes'
import type { Row } from '@/lib/naiveBayes'
import { makeRandom } from '@/lib/kmeans'
import { fmt, numParam, pct, rp } from '@/lib/miningFormat'
import { Badge, Callout, Card, Formula, Stat, btnCls, inputCls, labelCls, tableCls, tdCls, tdRight, thCls, thRight } from '@/components/mining/ui'

export const dynamic = 'force-dynamic'
type SP = { [key: string]: string | undefined }

// Contoh pada slide (buys_computer), 14 data latih
const SLIDE_FEATURES = ['age', 'income', 'student', 'credit_rating']
const SLIDE_ROWS: Row[] = [
  ['<=30', 'High', 'No', 'Fair', 'No'], ['<=30', 'High', 'No', 'Excellent', 'No'], ['31..40', 'High', 'No', 'Fair', 'Yes'],
  ['>40', 'Medium', 'No', 'Fair', 'Yes'], ['>40', 'Low', 'Yes', 'Fair', 'Yes'], ['>40', 'Low', 'Yes', 'Excellent', 'No'],
  ['31..40', 'Low', 'Yes', 'Excellent', 'Yes'], ['<=30', 'Medium', 'No', 'Fair', 'No'], ['<=30', 'Low', 'Yes', 'Fair', 'Yes'],
  ['>40', 'Medium', 'Yes', 'Fair', 'Yes'], ['<=30', 'Medium', 'Yes', 'Excellent', 'Yes'], ['31..40', 'Medium', 'No', 'Excellent', 'Yes'],
  ['31..40', 'High', 'Yes', 'Fair', 'Yes'], ['>40', 'Medium', 'No', 'Excellent', 'No'],
].map((c) => ({ age: c[0], income: c[1], student: c[2], credit_rating: c[3], buys_computer: c[4] }))

function Calc({ pred, features, positive, threshold }: { pred: ReturnType<typeof predictNB>; features: string[]; positive?: string; threshold?: number }) {
  const label = classify(pred, positive, threshold)
  return (
    <div>
      <div className="overflow-x-auto">
        <table className={tableCls}>
          <thead>
            <tr><th className={thCls}>Kelas</th><th className={thRight}>P(Ci)</th>{features.map((f) => <th key={f} className={thRight}>P({pred.x[f]} | Ci)</th>)}<th className={thRight}>P(X | Ci)</th><th className={thRight}>P(X | Ci) x P(Ci)</th><th className={thRight}>Probabilitas</th></tr>
          </thead>
          <tbody>
            {pred.scores.map((s) => (
              <tr key={s.cls} className={s.cls === label ? 'bg-green-50' : ''}>
                <td className={tdCls + ' font-semibold text-gray-900'}>{s.cls}</td>
                <td className={tdRight}>{fmt(s.prior, 3)}</td>
                {s.terms.map((t) => <td key={t.feature} className={tdRight} title={t.count + '/' + t.classCount}>{fmt(t.p, 3)}</td>)}
                <td className={tdRight}>{fmt(s.likelihood, 4)}</td>
                <td className={tdRight + ' font-bold'}>{fmt(s.score, 4)}</td>
                <td className={tdRight}>{pct(s.posterior, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm mt-3">Kesimpulan: <b>{pred.allZero ? 'tidak dapat ditentukan (semua probabilitas 0, aktifkan koreksi Laplace)' : label}</b></p>
      {!pred.allZero && label !== pred.best && (
        <p className="text-xs text-gray-500 mt-1">Catatan: dengan aturan standar (kelas bernilai terbesar) hasilnya <b>{pred.best}</b>. Kesimpulan di atas <b>{label}</b> karena ambang kelas {positive} diturunkan menjadi {fmt((threshold || 0) * 100, 0)}% agar pesanan berisiko lebih mudah terdeteksi.</p>
      )}
    </div>
  )
}

export default async function NaiveBayesPage({ searchParams }: { searchParams: SP }) {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')

  const laplace = searchParams.laplace === '0' ? 0 : 1
  const ambang = numParam(searchParams.ambang, 35, 1, 99) / 100
  const ujiPct = numParam(searchParams.uji, 25, 10, 50) / 100

  const orders = await loadMiningOrders()
  const labelled = labelledOrders(orders)
  const rows = labelled.map((l) => l.row)
  const nPos = rows.filter((r) => r[NB_CLASS] === NB_POSITIVE).length
  const enough = rows.length >= 30 && nPos >= 3 && rows.length - nPos >= 3

  const split = splitRows(rows, ujiPct, makeRandom(0))
  const model = enough ? trainNB(split.train, NB_FEATURES, NB_CLASS, laplace) : null
  const full = enough ? trainNB(rows, NB_FEATURES, NB_CLASS, laplace) : null
  const classes = full ? full.classes.slice().sort() : []

  let ev = null as ReturnType<typeof evaluate> | null
  let baseline = 0
  if (model && full) {
    const pred = split.test.map((r) => classify(predictNB(model, r), NB_POSITIVE, ambang))
    ev = evaluate(classes, split.test.map((r) => r[NB_CLASS]), pred)
    const cnt: Record<string, number> = {}
    split.test.forEach((r) => { cnt[r[NB_CLASS]] = (cnt[r[NB_CLASS]] || 0) + 1 })
    baseline = Math.max.apply(null, Object.keys(cnt).map((c) => cnt[c])) / split.test.length
  }

  // pilihan nilai untuk uji coba manual
  const options: Record<string, string[]> = {}
  if (full) NB_FEATURES.forEach((f) => { options[f] = full.values[f].slice().sort() })
  const x: Row = {}
  NB_FEATURES.forEach((f) => {
    const q = searchParams['x_' + f.replace(/ /g, '_')]
    x[f] = q && options[f] && options[f].indexOf(q) >= 0 ? q : (options[f] && options[f][0]) || ''
  })
  const manualPred = full ? predictNB(full, x) : null

  const pending = orders.filter((o) => o.status === 'PENDING').map((o) => {
    const f = orderFeatures(o)
    const p = full ? predictNB(full, f) : null
    const risk = p ? p.scores.filter((s) => s.cls === NB_POSITIVE)[0].posterior : 0
    return { o, f, risk }
  }).sort((a, b) => b.risk - a.risk)

  const slide = trainNB(SLIDE_ROWS, SLIDE_FEATURES, 'buys_computer', 0)
  const slideX: Row = { age: '<=30', income: 'Medium', student: 'Yes', credit_rating: 'Fair' }
  const slidePred = predictNB(slide, slideX)
  const posIdx = ev ? classes.indexOf(NB_POSITIVE) : -1
  const posMetric = ev && posIdx >= 0 ? ev.perClass[posIdx] : null

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link href="/admin/analitik" className="text-xs font-semibold text-gray-500 hover:text-gray-900">&larr; Analitik Data Mining</Link>
      <h1 className="text-2xl font-black text-gray-900 mt-1">Klasifikasi Risiko Pembatalan Pesanan (Naive Bayes)</h1>
      <p className="text-sm text-gray-500 mt-1 mb-6 max-w-3xl">
        Memprediksi apakah sebuah pesanan akan <b>Batal</b> atau <b>Berhasil</b> dari empat atribut: metode pembayaran, wilayah pengiriman, nilai belanja, dan jumlah item.
        Admin bisa memverifikasi lebih dulu pesanan yang berisiko tinggi (mis. COD bernilai besar ke luar Jawa).
      </p>

      <Card title="Pengaturan">
        <form method="get" className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className={labelCls}>Koreksi Laplace</label>
            <select name="laplace" defaultValue={String(laplace)} className={inputCls}><option value="1">Ya (disarankan)</option><option value="0">Tidak (seperti slide)</option></select>
          </div>
          <div><label className={labelCls}>Ambang kelas Batal (%)</label><input name="ambang" defaultValue={fmt(ambang * 100, 0)} className={inputCls} /></div>
          <div><label className={labelCls}>Porsi data uji (%)</label><input name="uji" defaultValue={fmt(ujiPct * 100, 0)} className={inputCls} /></div>
          <div className="col-span-2 md:col-span-1"><button type="submit" className={btnCls + ' w-full'}>Terapkan</button></div>
        </form>
      </Card>

      {!enough || !model || !full || !ev ? (
        <Callout kind="warn" title="Data belum cukup">Dibutuhkan minimal 30 pesanan dengan hasil jelas, termasuk minimal 3 yang batal. Saat ini ada {rows.length} pesanan ({nPos} batal). Jalankan data dummy: <code>node prisma/seed-association.js</code>.</Callout>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <Stat label="Data latih / uji" value={split.train.length + ' / ' + split.test.length} note={fmt(rows.length, 0) + ' pesanan berlabel'} />
            <Stat label="Pesanan batal" value={pct(nPos / rows.length, 1)} note={nPos + ' dari ' + rows.length + ' pesanan'} />
            <Stat label="Akurasi (data uji)" value={pct(ev.accuracy, 1)} note={'tebakan kelas terbanyak: ' + pct(baseline, 1)} />
            <Stat label={'Recall kelas ' + NB_POSITIVE} value={posMetric ? pct(posMetric.recall, 1) : '-'} note={'precision ' + (posMetric ? pct(posMetric.precision, 1) : '-')} />
          </div>

          <Card title="Teorema Bayes dan asumsi &quot;naive&quot;" subtitle="Klasifikasi menghitung probabilitas sebuah data X termasuk ke setiap kelas, lalu memilih kelas dengan probabilitas terbesar.">
            <Formula>{'P(H|X) = P(X|H) x P(H) / P(X)\n\nP(H|X) posteriori   P(H) prior   P(X|H) likelihood   P(X) evidence\n\nAsumsi naive: atribut saling bebas, sehingga\nP(Ci | X)  ~  P(Ci) x P(x1|Ci) x P(x2|Ci) x ... x P(xn|Ci)'}</Formula>
            <div className="grid md:grid-cols-3 gap-3 mt-4">
              <Callout kind="info" title="Gaussian"><p>Untuk data numerik/kontinu (usia, berat), probabilitas dari kurva distribusi normal.</p></Callout>
              <Callout kind="good" title="Multinomial / kategorikal (dipakai di sini)"><p>Semua atribut kita berupa kategori, jadi probabilitas dihitung dari frekuensi: P(x|C) = jumlah x di kelas C / jumlah data kelas C.</p></Callout>
              <Callout kind="info" title="Bernoulli"><p>Untuk fitur biner 0/1 (ada/tidak ada), mis. deteksi spam dari kata.</p></Callout>
            </div>
            {laplace === 1 && <div className="mt-3"><Callout kind="warn" title="Koreksi Laplace">Pada data nyata sebuah kombinasi bisa belum pernah muncul sehingga probabilitasnya 0 dan menggagalkan seluruh perkalian. Laplace menambah 1 pada setiap hitungan: P(x|C) = (jumlah + 1) / (jumlah kelas + banyak nilai atribut). Pilih &quot;Tidak&quot; untuk rumus persis seperti slide.</Callout></div>}
          </Card>

          <Card title="1. Data latih" subtitle="Setiap pesanan menjadi satu baris: empat atribut dan kelas hasil (Batal / Berhasil). Contoh 10 baris pertama.">
            <div className="overflow-x-auto">
              <table className={tableCls}>
                <thead><tr><th className={thCls}>#</th>{NB_FEATURES.map((f) => <th key={f} className={thCls}>{f}</th>)}<th className={thCls}>Kelas</th></tr></thead>
                <tbody>
                  {labelled.slice(0, 10).map((l) => (
                    <tr key={l.order.id}><td className={tdCls}>{l.order.id}</td>{NB_FEATURES.map((f) => <td key={f} className={tdCls}>{l.row[f]}</td>)}<td className={tdCls}><Badge tone={l.row[NB_CLASS] === NB_POSITIVE ? 'red' : 'green'}>{l.row[NB_CLASS]}</Badge></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-gray-400 mt-2">Pesanan berstatus Menunggu Pembayaran belum jelas hasilnya, jadi tidak dipakai melatih; justru itulah yang diprediksi di bagian 5.</p>
          </Card>

          <Card title="2. Probabilitas prior dan likelihood" subtitle="Dihitung dari seluruh data berlabel. Prior = proporsi kelas. Likelihood = seberapa sering sebuah nilai atribut muncul pada kelas tersebut.">
            <div className="grid sm:grid-cols-2 gap-3 mb-4">
              {full.classes.map((c) => (
                <div key={c} className="border border-gray-200 rounded-xl p-3 text-sm">
                  <p className="font-bold text-gray-900">P(Hasil = {c}) = {full.classCounts[c]} / {full.total} = <span className="text-red-600">{fmt(full.classCounts[c] / full.total, 3)}</span></p>
                </div>
              ))}
            </div>
            <div className="grid lg:grid-cols-2 gap-4">
              {NB_FEATURES.map((f) => (
                <div key={f} className="overflow-x-auto">
                  <p className="text-sm font-bold text-gray-800 mb-1">{f}</p>
                  <table className={tableCls}>
                    <thead><tr><th className={thCls}>Nilai</th>{classes.map((c) => <th key={c} className={thRight}>P(. | {c})</th>)}</tr></thead>
                    <tbody>
                      {options[f].map((v) => (
                        <tr key={v}>
                          <td className={tdCls}>{v}</td>
                          {classes.map((c) => {
                            const cnt = (full.counts[f][v] && full.counts[f][v][c]) || 0
                            const den = full.classCounts[c] + full.laplace * full.values[f].length
                            return <td key={c} className={tdRight}>{fmt((cnt + full.laplace) / den, 3)} <span className="text-[11px] text-gray-400">({cnt}/{full.classCounts[c]})</span></td>
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          </Card>

          <Card title="3. Coba prediksi sendiri" subtitle="Pilih atribut sebuah pesanan, lalu lihat perhitungannya (sama seperti Penyelesaian 1 dan 2 pada slide).">
            <form method="get" className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end mb-4">
              <input type="hidden" name="laplace" value={String(laplace)} />
              <input type="hidden" name="ambang" value={fmt(ambang * 100, 0)} />
              <input type="hidden" name="uji" value={fmt(ujiPct * 100, 0)} />
              {NB_FEATURES.map((f) => (
                <div key={f}>
                  <label className={labelCls}>{f}</label>
                  <select name={'x_' + f.replace(/ /g, '_')} defaultValue={x[f]} className={inputCls}>{options[f].map((v) => <option key={v} value={v}>{v}</option>)}</select>
                </div>
              ))}
              <div><button type="submit" className={btnCls + ' w-full'}>Hitung</button></div>
            </form>
            {manualPred && <Calc pred={manualPred} features={NB_FEATURES} positive={NB_POSITIVE} threshold={ambang} />}
            {manualPred && (
              <div className="mt-3"><Callout kind={manualPred.scores.filter((s) => s.cls === NB_POSITIVE)[0].posterior >= ambang ? 'bad' : 'good'}>
                Risiko batal untuk pesanan ini: <b>{pct(manualPred.scores.filter((s) => s.cls === NB_POSITIVE)[0].posterior, 1)}</b> (rata-rata semua pesanan {pct(nPos / rows.length, 1)}).
              </Callout></div>
            )}
          </Card>

          <Card title="4. Evaluasi model pada data uji" subtitle={'Model dilatih dengan ' + split.train.length + ' pesanan, diuji dengan ' + split.test.length + ' pesanan yang belum pernah dilihat (pembagian acak, benih 0). Kelas Batal dipilih bila probabilitasnya >= ' + fmt(ambang * 100, 0) + '%.'}>
            <div className="grid md:grid-cols-2 gap-6">
              <div className="overflow-x-auto">
                <p className="text-sm font-bold mb-1">Confusion matrix</p>
                <table className={tableCls}>
                  <thead><tr><th className={thCls}>Aktual \ Prediksi</th>{classes.map((c) => <th key={c} className={thRight}>{c}</th>)}</tr></thead>
                  <tbody>{classes.map((a, i) => <tr key={a}><td className={tdCls + ' font-semibold'}>{a}</td>{classes.map((_, j) => <td key={j} className={tdRight + (i === j ? ' bg-green-50 font-bold text-gray-900' : ' bg-red-50')}>{ev!.matrix[i][j]}</td>)}</tr>)}</tbody>
                </table>
              </div>
              <div className="overflow-x-auto">
                <p className="text-sm font-bold mb-1">Ukuran kinerja per kelas</p>
                <table className={tableCls}>
                  <thead><tr><th className={thCls}>Kelas</th><th className={thRight}>Precision</th><th className={thRight}>Recall</th><th className={thRight}>F1</th><th className={thRight}>Jumlah</th></tr></thead>
                  <tbody>{ev.perClass.map((m) => <tr key={m.cls}><td className={tdCls + ' font-semibold'}>{m.cls}</td><td className={tdRight}>{pct(m.precision, 1)}</td><td className={tdRight}>{pct(m.recall, 1)}</td><td className={tdRight}>{pct(m.f1, 1)}</td><td className={tdRight}>{m.support}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              <Callout kind="info">Akurasi = (prediksi benar) / (seluruh data uji) = <b>{pct(ev.accuracy, 1)}</b>. Sebagai pembanding, menebak kelas terbanyak terus-menerus sudah memberi {pct(baseline, 1)}.</Callout>
              <Callout kind="warn" title="Hati-hati membaca akurasi">Pesanan batal jumlahnya sedikit (kelas tidak seimbang), sehingga akurasi tinggi belum tentu berarti model bagus. Lihat <b>recall</b> kelas Batal: berapa persen pesanan batal yang berhasil terdeteksi. Turunkan ambang (mis. 30%) untuk menjaring lebih banyak pesanan berisiko, dengan konsekuensi lebih banyak peringatan palsu (precision turun).</Callout>
            </div>
          </Card>

          <Card title="5. Pesanan menunggu pembayaran: skor risiko batal" subtitle="Model dipakai pada pesanan yang masih berstatus Menunggu Pembayaran. Urut dari risiko tertinggi.">
            {pending.length === 0 ? <p className="text-sm text-gray-500">Tidak ada pesanan yang menunggu pembayaran.</p> : (
              <div className="overflow-x-auto max-h-96">
                <table className={tableCls}>
                  <thead><tr><th className={thCls}>Pesanan</th><th className={thCls}>Pembayaran</th><th className={thCls}>Wilayah</th><th className={thRight}>Total</th><th className={thRight}>Risiko batal</th><th className={thCls}>Saran</th></tr></thead>
                  <tbody>
                    {pending.slice(0, 30).map(({ o, f, risk }) => (
                      <tr key={o.id}>
                        <td className={tdCls + ' font-semibold'}>#{o.id}</td><td className={tdCls}>{payLabel(o.paymentMethod)}</td><td className={tdCls}>{f['Wilayah']}</td><td className={tdRight}>{rp(o.totalAmount)}</td>
                        <td className={tdRight + ' font-bold'}>{pct(risk, 1)}</td>
                        <td className={tdCls}>{risk >= ambang ? <Badge tone="red">Konfirmasi dulu</Badge> : risk >= ambang * 0.6 ? <Badge tone="amber">Pantau</Badge> : <Badge tone="green">Normal</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      <Card title="Verifikasi dengan contoh dosen: buys_computer" subtitle="Data latih 14 baris pada slide, tanpa koreksi Laplace. X = (age <=30, income Medium, student Yes, credit_rating Fair).">
        <Calc pred={slidePred} features={SLIDE_FEATURES} />
        <div className="mt-3"><Callout kind="good">Sama dengan slide: P(X|yes) x P(yes) = 0,044 x 0,643 = 0,028 dan P(X|no) x P(no) = 0,019 x 0,357 = 0,007, sehingga kesimpulannya buys_computer = &quot;yes&quot;.</Callout></div>
      </Card>
    </div>
  )
}
