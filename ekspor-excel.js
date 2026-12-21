// ekspor-excel.js
// Mengekspor SEMUA data dari database (pengguna asli + data dummy) ke satu file Excel:
//   Downloads\Dataset-AutoPart.xlsx
// Skrip ini hanya MEMBACA database. Tidak ada yang diubah. Password tidak ikut diekspor.
//
// Persiapan (sekali saja):   npm install --no-save exceljs
// Jalankan:                  node ekspor-excel.js

const os = require('os')
const path = require('path')

const DUMMY_DOMAIN = '@dummy.autopart.id'
const WIB = 7 * 3600000
const DAY = 86400000

const PAY = { bca: 'Transfer BCA', mandiri: 'Transfer Mandiri', bni: 'Transfer BNI', qris: 'QRIS', cod: 'COD' }
const STATUS = { PENDING: 'Menunggu Pembayaran', PAID: 'Dibayar', PROCESSING: 'Diproses', SHIPPED: 'Dikirim', DELIVERED: 'Selesai', CANCELLED: 'Dibatalkan' }
const JAWA_LAIN = ['DKI Jakarta', 'Jawa Barat', 'Jawa Timur', 'DI Yogyakarta', 'Banten']

function region(p) { return p === 'Jawa Tengah' ? 'Jawa Tengah' : JAWA_LAIN.indexOf(p) >= 0 ? 'Jawa (luar Jateng)' : 'Luar Jawa' }
function bucketValue(t) { return t < 150000 ? 'Kecil (< Rp150 rb)' : t < 500000 ? 'Sedang (Rp150-500 rb)' : 'Besar (>= Rp500 rb)' }
function bucketItems(n) { return n <= 1 ? '1 item' : n === 2 ? '2 item' : '3+ item' }
function wib(d) { return new Date(new Date(d).getTime() + WIB) } // supaya Excel menampilkan jam WIB
function dayKey(d) { return Math.floor((new Date(d).getTime() + WIB) / DAY) }

// data = { users, orders (dengan items), products }  ->  workbook ExcelJS
function buildWorkbook(ExcelJS, data, nowMs) {
  const wb = new ExcelJS.Workbook()
  wb.created = new Date()
  const productById = {}
  data.products.forEach((p) => { productById[p.id] = p })
  const userById = {}
  data.users.forEach((u) => { userById[u.id] = u })
  const isDummy = (u) => String(u.email || '').toLowerCase().slice(-DUMMY_DOMAIN.length) === DUMMY_DOMAIN

  function sheet(name, columns, rows) {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] })
    ws.columns = columns.map((c) => ({ header: c.h, key: c.k, width: c.w || 16, style: c.fmt ? { numFmt: c.fmt } : {} }))
    rows.forEach((r) => ws.addRow(r))
    const head = ws.getRow(1)
    head.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDC2626' } }
    head.alignment = { vertical: 'middle' }
    if (columns.length > 0) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } }
    return ws
  }

  // statistik per pelanggan (pesanan batal tidak dihitung, sama seperti halaman K-Means)
  const stat = {}
  data.orders.forEach((o) => {
    const s = stat[o.userId] || (stat[o.userId] = { n: 0, total: 0, last: 0, all: 0 })
    s.all++
    if (o.status === 'CANCELLED') return
    s.n++
    s.total += o.totalAmount
    const t = new Date(o.createdAt).getTime()
    if (t > s.last) s.last = t
  })

  const nDummy = data.users.filter(isDummy).length
  const ws0 = wb.addWorksheet('Keterangan')
  ws0.columns = [{ width: 28 }, { width: 100 }]
  const info = [
    ['Dataset AutoPart', 'Diekspor ' + new Date(nowMs).toISOString().slice(0, 10) + ' dari database proyek AutoPart.'],
    ['Pengguna', data.users.length + ' akun (' + (data.users.length - nDummy) + ' asli, ' + nDummy + ' dummy dengan email @dummy.autopart.id)'],
    ['Pesanan', data.orders.length + ' pesanan, ' + data.orders.reduce((a, o) => a + o.items.length, 0) + ' baris item'],
    ['', ''],
    ['Sheet', 'Isi'],
    ['Pengguna', 'Akun pengguna beserta jumlah pesanan dan total belanjanya. Password tidak diekspor.'],
    ['Pesanan', 'Satu baris per pesanan (tanggal dalam WIB). Nama penerima, telepon, dan alamat jalan sengaja tidak disertakan.'],
    ['Item Pesanan', 'Satu baris per produk dalam pesanan. Dasar analisis Apriori (keranjang belanja).'],
    ['Produk', 'Katalog produk dengan harga dan stok saat ini.'],
    ['RFM (K-Means)', 'Dataset K-Means: Recency (hari sejak belanja terakhir), Frequency, Monetary. Pesanan batal tidak dihitung.'],
    ['Naive Bayes', 'Dataset klasifikasi: 4 atribut + kelas Hasil (Batal / Berhasil). Pesanan Menunggu Pembayaran tidak disertakan.'],
    ['Penjualan Harian', 'Deret waktu untuk Forecasting: jumlah unit, omzet, dan pesanan per hari (tanpa pesanan batal).'],
  ]
  info.forEach((r) => ws0.addRow(r))
  ws0.getRow(1).font = { bold: true, size: 14 }
  ws0.getRow(5).font = { bold: true }

  sheet('Pengguna', [
    { h: 'ID', k: 'id', w: 7 }, { h: 'Nama', k: 'name', w: 26 }, { h: 'Email', k: 'email', w: 36 }, { h: 'Peran', k: 'role', w: 11 },
    { h: 'Jenis Data', k: 'jenis', w: 12 }, { h: 'Tanggal Daftar', k: 'created', w: 18, fmt: 'yyyy-mm-dd hh:mm' },
    { h: 'Jumlah Pesanan (tanpa batal)', k: 'n', w: 16 }, { h: 'Total Belanja (Rp)', k: 'total', w: 18, fmt: '#,##0' },
  ], data.users.map((u) => {
    const s = stat[u.id] || { n: 0, total: 0 }
    return { id: u.id, name: u.name, email: u.email, role: u.role, jenis: isDummy(u) ? 'Dummy' : 'Asli', created: u.createdAt ? wib(u.createdAt) : null, n: s.n, total: s.total }
  }))

  const orders = data.orders.slice().sort((a, b) => a.id - b.id)
  sheet('Pesanan', [
    { h: 'ID Pesanan', k: 'id', w: 11 }, { h: 'ID Pengguna', k: 'uid', w: 11 }, { h: 'Tanggal', k: 'date', w: 18, fmt: 'yyyy-mm-dd hh:mm' },
    { h: 'Status', k: 'status', w: 20 }, { h: 'Metode Bayar', k: 'pay', w: 18 }, { h: 'Kota', k: 'city', w: 18 }, { h: 'Provinsi', k: 'prov', w: 20 },
    { h: 'Jumlah Item', k: 'n', w: 12 }, { h: 'Total (Rp)', k: 'total', w: 16, fmt: '#,##0' },
  ], orders.map((o) => ({ id: o.id, uid: o.userId, date: wib(o.createdAt), status: STATUS[o.status] || o.status, pay: PAY[o.paymentMethod] || o.paymentMethod, city: o.city || '', prov: o.province, n: o.items.length, total: o.totalAmount })))

  const itemRows = []
  orders.forEach((o) => o.items.forEach((it) => {
    const p = productById[it.productId] || {}
    itemRows.push({ oid: o.id, pid: it.productId, name: p.name || '', cat: p.category || '', qty: it.quantity, price: it.price, sub: it.price * it.quantity, status: STATUS[o.status] || o.status })
  }))
  sheet('Item Pesanan', [
    { h: 'ID Pesanan', k: 'oid', w: 11 }, { h: 'ID Produk', k: 'pid', w: 10 }, { h: 'Nama Produk', k: 'name', w: 42 }, { h: 'Kategori', k: 'cat', w: 18 },
    { h: 'Jumlah', k: 'qty', w: 9 }, { h: 'Harga (Rp)', k: 'price', w: 14, fmt: '#,##0' }, { h: 'Subtotal (Rp)', k: 'sub', w: 16, fmt: '#,##0' }, { h: 'Status Pesanan', k: 'status', w: 20 },
  ], itemRows)

  sheet('Produk', [
    { h: 'ID', k: 'id', w: 7 }, { h: 'Nama', k: 'name', w: 44 }, { h: 'Kategori', k: 'cat', w: 18 }, { h: 'Harga (Rp)', k: 'price', w: 14, fmt: '#,##0' }, { h: 'Stok', k: 'stock', w: 9 },
  ], data.products.map((p) => ({ id: p.id, name: p.name, cat: p.category, price: p.price, stock: p.stock })))

  const today = dayKey(nowMs)
  const rfm = []
  data.users.forEach((u) => {
    const s = stat[u.id]
    if (!s || s.n === 0) return
    rfm.push({ id: u.id, name: u.name, r: today - dayKey(s.last), f: s.n, m: s.total })
  })
  sheet('RFM (K-Means)', [
    { h: 'ID Pengguna', k: 'id', w: 12 }, { h: 'Nama', k: 'name', w: 26 }, { h: 'Recency (hari)', k: 'r', w: 15 }, { h: 'Frequency (pesanan)', k: 'f', w: 18 }, { h: 'Monetary (Rp)', k: 'm', w: 18, fmt: '#,##0' },
  ], rfm)

  const nb = []
  orders.forEach((o) => {
    if (o.status === 'PENDING') return
    nb.push({ id: o.id, pay: PAY[o.paymentMethod] || o.paymentMethod, reg: region(o.province), val: bucketValue(o.totalAmount), items: bucketItems(o.items.length), cls: o.status === 'CANCELLED' ? 'Batal' : 'Berhasil' })
  })
  sheet('Naive Bayes', [
    { h: 'ID Pesanan', k: 'id', w: 11 }, { h: 'Pembayaran', k: 'pay', w: 18 }, { h: 'Wilayah', k: 'reg', w: 20 }, { h: 'Nilai belanja', k: 'val', w: 24 }, { h: 'Jumlah item', k: 'items', w: 13 }, { h: 'Hasil (kelas)', k: 'cls', w: 13 },
  ], nb)

  const daily = {}
  orders.forEach((o) => {
    if (o.status === 'CANCELLED') return
    const k = dayKey(o.createdAt)
    const d = daily[k] || (daily[k] = { unit: 0, omzet: 0, pesanan: 0 })
    d.pesanan++
    d.omzet += o.totalAmount
    o.items.forEach((it) => { d.unit += it.quantity })
  })
  const keys = Object.keys(daily).map(Number)
  const dRows = []
  if (keys.length > 0) {
    const lo = Math.min.apply(null, keys)
    const hi = Math.max.apply(null, keys)
    for (let k = lo; k <= hi; k++) {
      const d = daily[k] || { unit: 0, omzet: 0, pesanan: 0 }
      dRows.push({ date: new Date(k * DAY), unit: d.unit, pesanan: d.pesanan, omzet: d.omzet })
    }
  }
  sheet('Penjualan Harian', [
    { h: 'Tanggal', k: 'date', w: 14, fmt: 'yyyy-mm-dd' }, { h: 'Unit Terjual', k: 'unit', w: 13 }, { h: 'Jumlah Pesanan', k: 'pesanan', w: 15 }, { h: 'Omzet (Rp)', k: 'omzet', w: 16, fmt: '#,##0' },
  ], dRows)

  return wb
}

async function main() {
  let ExcelJS
  try { ExcelJS = require('exceljs') } catch (e) {
    console.log('Paket exceljs belum terpasang. Jalankan dulu perintah ini, lalu ulangi:')
    console.log('  npm install --no-save exceljs')
    process.exit(1)
  }
  const { PrismaClient } = require('@prisma/client')
  const prisma = new PrismaClient()
  try {
    const users = await prisma.user.findMany({ select: { id: true, name: true, email: true, role: true, createdAt: true }, orderBy: { id: 'asc' } })
    const products = await prisma.product.findMany({ select: { id: true, name: true, category: true, price: true, stock: true }, orderBy: { id: 'asc' } })
    const orders = await prisma.order.findMany({
      select: { id: true, userId: true, status: true, totalAmount: true, createdAt: true, paymentMethod: true, city: true, province: true, items: { select: { productId: true, quantity: true, price: true } } },
      orderBy: { id: 'asc' },
    })
    const now = Date.now()
    const wb = buildWorkbook(ExcelJS, { users, products, orders }, now)
    const dest = path.join(os.homedir(), 'Downloads', 'Dataset-AutoPart.xlsx')
    await wb.xlsx.writeFile(dest)
    console.log('Selesai. ' + users.length + ' pengguna, ' + orders.length + ' pesanan, ' + products.length + ' produk.')
    console.log('File Excel: ' + dest)
  } finally {
    await prisma.$disconnect()
  }
}

module.exports = { buildWorkbook }
if (require.main === module) main().catch((e) => { console.error('GAGAL:', e.message || e); process.exit(1) })
