// src/app/admin/analitik/page.tsx - Pusat analitik data mining untuk admin
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

const ITEMS = [
  {
    href: '/admin/association', tag: 'Asosiasi', name: 'Apriori', question: 'Produk apa yang sering dibeli bersamaan?',
    use: 'Rekomendasi "Pelanggan lain juga membeli" di produk, keranjang, checkout, dan setelah pesanan. Juga ide paket bundling.',
    out: 'Aturan asosiasi dengan support, confidence, dan lift.',
  },
  {
    href: '/admin/forecasting', tag: 'Prediksi', name: 'Forecasting', question: 'Berapa penjualan minggu depan dan kapan stok habis?',
    use: 'Perencanaan stok: kapan harus restok dan berapa jumlahnya, berdasarkan ramalan permintaan per produk.',
    out: 'Perbandingan 8 model (Naive sampai Regresi Linier) dengan MAE, RMSE, MAPE, R2 dan walk-forward validation.',
  },
  {
    href: '/admin/kmeans', tag: 'Klastering', name: 'K-Means', question: 'Pelanggan seperti apa saja yang kita punya?',
    use: 'Segmentasi RFM: pelanggan setia, potensial, dan pasif. Menentukan promo yang tepat untuk tiap kelompok.',
    out: 'Klaster dengan centroid, elbow method, silhouette, dan tabel iterasi.',
  },
  {
    href: '/admin/naive-bayes', tag: 'Klasifikasi', name: 'Naive Bayes', question: 'Pesanan mana yang berisiko batal?',
    use: 'Verifikasi lebih dulu pesanan berisiko tinggi (mis. COD bernilai besar) sebelum barang dikirim.',
    out: 'Tabel prior dan likelihood, perhitungan langkah demi langkah, confusion matrix, dan skor risiko.',
  },
]

export default async function AnalitikPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link href="/admin" className="text-xs font-semibold text-gray-500 hover:text-gray-900">&larr; Dashboard</Link>
      <h1 className="text-2xl font-black text-gray-900 mt-1">Analitik Data Mining</h1>
      <p className="text-sm text-gray-500 mt-1 mb-6 max-w-3xl">
        Empat algoritma data mining diterapkan pada data pesanan AutoPart. Setiap halaman memuat penjelasan algoritma, perhitungan langkah demi langkah,
        dan verifikasi terhadap contoh pada materi kuliah.
      </p>
      <div className="grid md:grid-cols-2 gap-5">
        {ITEMS.map((it) => (
          <Link key={it.href} href={it.href} className="group bg-white rounded-2xl border border-gray-100 shadow-sm p-6 hover:shadow-md hover:border-red-200 transition-all">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide text-red-600">{it.tag}</span>
              <span className="text-sm font-bold text-gray-400 group-hover:text-red-600 transition-colors">Buka &rarr;</span>
            </div>
            <h2 className="text-xl font-black text-gray-900 mt-1">{it.name}</h2>
            <p className="text-sm font-semibold text-gray-700 mt-1">{it.question}</p>
            <dl className="mt-3 space-y-2 text-sm text-gray-600">
              <div><dt className="font-bold text-gray-800 text-xs uppercase tracking-wide">Dipakai untuk</dt><dd>{it.use}</dd></div>
              <div><dt className="font-bold text-gray-800 text-xs uppercase tracking-wide">Hasil</dt><dd>{it.out}</dd></div>
            </dl>
          </Link>
        ))}
      </div>
    </div>
  )
}
