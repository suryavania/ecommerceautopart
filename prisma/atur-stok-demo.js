// prisma/atur-stok-demo.js
// Mengatur stok semua produk agar bervariasi (ada yang habis, kritis, aman) untuk demo fitur stok
// dan halaman Forecasting.
//
//   node prisma/atur-stok-demo.js          -> stok disesuaikan dengan kecepatan penjualan
//   node prisma/atur-stok-demo.js reset    -> semua produk kembali ke stok 100

async function main() {
  const { PrismaClient } = require('@prisma/client')
  const prisma = new PrismaClient()
  try {
    const products = await prisma.product.findMany({ orderBy: { id: 'asc' } })
    if (products.length === 0) throw new Error('Belum ada produk di database.')

    if (process.argv[2] === 'reset') {
      await prisma.product.updateMany({ data: { stock: 100 } })
      console.log('Selesai. Stok ' + products.length + ' produk dikembalikan ke 100.')
      return
    }

    // rata-rata terjual per minggu dalam 28 hari terakhir (pesanan batal tidak dihitung)
    const since = new Date(Date.now() - 28 * 86400000)
    const items = await prisma.orderItem.findMany({
      where: { order: { createdAt: { gte: since }, status: { not: 'CANCELLED' } } },
      select: { productId: true, quantity: true },
    })
    const sold = {}
    items.forEach((it) => { sold[it.productId] = (sold[it.productId] || 0) + it.quantity })

    // faktor = stok sebagai kelipatan penjualan mingguan. 0 = habis.
    const FACTORS = [0, 0.5, 1.2, 2, 3.5, 6, 10, 2.5, 5, 1.8]
    for (let i = 0; i < products.length; i++) {
      const p = products[i]
      const weekly = (sold[p.id] || 0) / 4
      const f = FACTORS[i % FACTORS.length]
      const stock = f === 0 ? 0 : Math.max(2, Math.round(Math.max(weekly, 3) * f))
      await prisma.product.update({ where: { id: p.id }, data: { stock } })
      console.log('  ' + p.name.slice(0, 40).padEnd(40) + ' stok ' + String(stock).padStart(4) + '   (terjual rata-rata ' + weekly.toFixed(1) + '/minggu)')
    }
    console.log('Selesai. Kembalikan kapan saja dengan: node prisma/atur-stok-demo.js reset')
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((e) => { console.error('GAGAL:', e.message || e); process.exit(1) })
