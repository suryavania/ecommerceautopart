// prisma/seed-association.js
// Membuat data dummy (pelanggan + pesanan) agar analisis asosiasi punya bahan.
//
//   node prisma/seed-association.js          -> hapus dummy lama lalu buat yang baru
//   node prisma/seed-association.js hapus    -> hanya hapus semua data dummy
//
// Semua pelanggan dummy memakai email @dummy.autopart.id, jadi data asli tidak ikut terhapus.
// Password semua akun dummy: dummy123

const DOMAIN = '@dummy.autopart.id'
const USER_COUNT = 60
const ORDER_COUNT = 400
const ONGKIR = 25000

// Pola belanja yang masuk akal untuk toko sparepart: bobot + daftar [slug, peluang ikut]
const BUNDLES = [
  { weight: 22, items: [['oli-mesin-shell-helix-hx7-4l', 0.95], ['filter-oli-denso', 0.85], ['filter-udara-sakura', 0.5], ['filter-kabin-ac-ken', 0.25]] },
  { weight: 12, items: [['kampas-rem-depan-bendix', 0.95], ['minyak-rem-jumbo-dot-3', 0.7], ['kampas-rem-belakang-akebono', 0.4]] },
  { weight: 9,  items: [['busi-iridium-ngk', 0.95], ['ignition-coil-yaris-vios', 0.6]] },
  { weight: 9,  items: [['radiator-coolant-prestone', 0.95], ['thermostat-honda-genuine', 0.6], ['v-belt-fan-belt-bando', 0.3]] },
  { weight: 8,  items: [['shockbreaker-kyb-ultra', 0.95], ['tie-rod-end-555-japan', 0.55]] },
  { weight: 7,  items: [['aki-gs-astra-mf-ns40z', 0.95], ['lampu-depan-philips-h4', 0.35]] },
  { weight: 6,  items: [['kampas-kopling-exedy', 0.95], ['oli-gardan-tmo-gl-5', 0.65]] },
  { weight: 6,  items: [['wiper-blade-bosch-advantage', 0.95], ['klip-bumper-universal', 0.5]] },
  { weight: 4,  items: [['fuel-pump-assy-denso', 1], ['filter-udara-sakura', 0.3]] },
  { weight: 4,  items: [['busi-iridium-ngk', 0.9], ['filter-udara-sakura', 0.6], ['oli-mesin-shell-helix-hx7-4l', 0.5]] },
]
const EXTRA_POOL = [
  'wiper-blade-bosch-advantage', 'lampu-depan-philips-h4', 'klip-bumper-universal', 'minyak-rem-jumbo-dot-3',
  'filter-kabin-ac-ken', 'v-belt-fan-belt-bando', 'oli-gardan-tmo-gl-5', 'busi-iridium-ngk',
]

const FIRST = ['Budi', 'Agus', 'Dewi', 'Siti', 'Rina', 'Eko', 'Dian', 'Bayu', 'Fajar', 'Wulan', 'Hendra', 'Putri', 'Andi', 'Nur', 'Rizky', 'Yoga', 'Lestari', 'Teguh', 'Ayu', 'Joko']
const LAST = ['Santoso', 'Wijaya', 'Pratama', 'Saputra', 'Hidayat', 'Kusuma', 'Lestari', 'Setiawan', 'Nugroho', 'Rahayu', 'Wibowo', 'Utami', 'Firmansyah', 'Purnomo', 'Maulana']
const PLACES = [
  ['Semarang', 'Jawa Tengah', '501'], ['Surakarta', 'Jawa Tengah', '571'], ['Batang', 'Jawa Tengah', '512'],
  ['Jakarta Selatan', 'DKI Jakarta', '121'], ['Bandung', 'Jawa Barat', '401'], ['Surabaya', 'Jawa Timur', '601'],
  ['Yogyakarta', 'DI Yogyakarta', '551'], ['Medan', 'Sumatera Utara', '201'], ['Makassar', 'Sulawesi Selatan', '901'],
  ['Denpasar', 'Bali', '801'], ['Malang', 'Jawa Timur', '651'], ['Tangerang', 'Banten', '151'],
]
const STREETS = ['Jl. Merdeka', 'Jl. Pemuda', 'Jl. Diponegoro', 'Jl. Sudirman', 'Jl. Ahmad Yani', 'Jl. Gajah Mada', 'Jl. Pandanaran', 'Jl. Veteran']
const PAYMENTS = ['bca', 'bca', 'mandiri', 'bni', 'qris', 'cod']

// Pengacak dengan benih tetap, supaya hasilnya selalu sama.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function weighted(rand, list) {
  const total = list.reduce((s, x) => s + x.weight, 0)
  let r = rand() * total
  for (const x of list) { r -= x.weight; if (r <= 0) return x }
  return list[list.length - 1]
}

// Membuat daftar pesanan dummy: [{ userIdx, daysAgo, slugs: [slug, ...] }]
function generatePlan(seed = 2026) {
  const rand = mulberry32(seed)
  const users = []
  for (let i = 0; i < USER_COUNT; i++) {
    const first = FIRST[Math.floor(rand() * FIRST.length)]
    const last = LAST[Math.floor(rand() * LAST.length)]
    const place = PLACES[Math.floor(rand() * PLACES.length)]
    users.push({
      name: `${first} ${last}`,
      email: `${first}.${last}.${i + 1}`.toLowerCase() + DOMAIN,
      place,
    })
  }
  const orders = []
  for (let i = 0; i < ORDER_COUNT; i++) {
    // pelanggan tertentu lebih sering belanja
    const userIdx = Math.floor(Math.pow(rand(), 1.6) * USER_COUNT)
    const slugs = new Set()
    if (rand() < 0.12) {
      // belanja satu barang saja
      slugs.add(EXTRA_POOL[Math.floor(rand() * EXTRA_POOL.length)])
    } else {
      const { items } = weighted(rand, BUNDLES)
      for (const [slug, p] of items) if (rand() < p) slugs.add(slug)
      if (rand() < 0.25) slugs.add(EXTRA_POOL[Math.floor(rand() * EXTRA_POOL.length)])
    }
    if (slugs.size === 0) slugs.add(EXTRA_POOL[Math.floor(rand() * EXTRA_POOL.length)])
    orders.push({
      userIdx,
      daysAgo: Math.floor(rand() * 180) + 1,
      minutes: Math.floor(rand() * 600) + 480,
      slugs: Array.from(slugs),
      payment: PAYMENTS[Math.floor(rand() * PAYMENTS.length)],
      statusRoll: rand(),
      qtyRolls: Array.from(slugs).map(() => rand()),
      phone: '08' + String(Math.floor(rand() * 1e10)).padStart(10, '0'),
      street: STREETS[Math.floor(rand() * STREETS.length)] + ' No. ' + (Math.floor(rand() * 90) + 1),
    })
  }
  return { users, orders }
}

function pickStatus(daysAgo, roll) {
  if (daysAgo > 30) {
    if (roll < 0.88) return 'DELIVERED'
    if (roll < 0.96) return 'CANCELLED'
    return 'SHIPPED'
  }
  if (roll < 0.10) return 'PENDING'
  if (roll < 0.25) return 'PAID'
  if (roll < 0.45) return 'PROCESSING'
  if (roll < 0.70) return 'SHIPPED'
  if (roll < 0.95) return 'DELIVERED'
  return 'CANCELLED'
}

function quantityFor(slug, roll) {
  if (slug === 'busi-iridium-ngk') return roll < 0.6 ? 4 : 1
  if (slug === 'klip-bumper-universal') return 2 + Math.floor(roll * 5)
  return roll < 0.1 ? 2 : 1
}

async function main() {
  const { PrismaClient } = require('@prisma/client')
  const bcrypt = require('bcryptjs')
  const prisma = new PrismaClient()

  try {
    const mode = process.argv[2]
    const url = process.env.DATABASE_URL
    if (url) {
      try { const u = new URL(url); console.log(`Database tujuan: ${u.host}${u.pathname}`) } catch { /* abaikan */ }
    } else {
      console.log('Database tujuan: sesuai DATABASE_URL di file .env')
    }

    // 1. Hapus dummy lama (selalu, supaya aman dijalankan berulang)
    const old = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true } })
    const oldIds = old.map((u) => u.id)
    if (oldIds.length > 0) {
      await prisma.orderItem.deleteMany({ where: { order: { userId: { in: oldIds } } } })
      await prisma.order.deleteMany({ where: { userId: { in: oldIds } } })
      await prisma.chatMessage.deleteMany({ where: { userId: { in: oldIds } } })
      await prisma.user.deleteMany({ where: { id: { in: oldIds } } })
      console.log(`Data dummy lama dihapus: ${oldIds.length} pelanggan.`)
    }
    if (mode === 'hapus') { console.log('Selesai. Semua data dummy sudah dihapus.'); return }

    // 2. Ambil produk
    const products = await prisma.product.findMany()
    const bySlug = new Map(products.map((p) => [p.slug, p]))
    const needed = new Set(EXTRA_POOL)
    BUNDLES.forEach(({ items }) => items.forEach(([slug]) => needed.add(String(slug))))
    const missing = Array.from(needed).filter((s) => !bySlug.has(s))
    if (missing.length > 0) {
      throw new Error('Produk berikut tidak ada di database: ' + missing.join(', ') + '. Jalankan seed produk dulu.')
    }

    // 3. Susun rencana, lalu buat pelanggan
    const plan = generatePlan()
    const now = Date.now()
    const day = 86400000
    const firstOrderDay = new Array(USER_COUNT).fill(0)
    plan.orders.forEach((o) => { firstOrderDay[o.userIdx] = Math.max(firstOrderDay[o.userIdx], o.daysAgo) })

    const hash = await bcrypt.hash('dummy123', 10)
    await prisma.user.createMany({
      data: plan.users.map((u, i) => ({
        name: u.name,
        email: u.email,
        password: hash,
        role: 'CUSTOMER',
        createdAt: new Date(now - (Math.max(firstOrderDay[i], 1) + 2) * day),
      })),
    })
    const created = await prisma.user.findMany({ where: { email: { endsWith: DOMAIN } }, select: { id: true, email: true } })
    const idByEmail = new Map(created.map((u) => [u.email, u.id]))
    console.log(`Pelanggan dummy dibuat: ${created.length}`)

    // 4. Buat pesanan (urut dari yang paling lama)
    const sorted = plan.orders.slice().sort((a, b) => b.daysAgo - a.daysAgo)
    let done = 0
    for (const o of sorted) {
      const u = plan.users[o.userIdx]
      const items = o.slugs.map((slug, idx) => {
        const p = bySlug.get(slug)
        return { productId: p.id, quantity: quantityFor(slug, o.qtyRolls[idx]), price: p.price }
      })
      const subtotal = items.reduce((s, it) => s + it.price * it.quantity, 0)
      const total = subtotal + (subtotal >= 500000 ? 0 : ONGKIR)
      const status = pickStatus(o.daysAgo, o.statusRoll)
      const createdAt = new Date(now - o.daysAgo * day + o.minutes * 60000 - day / 2)
      const paid = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'].includes(status)
      await prisma.order.create({
        data: {
          userId: idByEmail.get(u.email),
          status,
          totalAmount: total,
          recipientName: u.name,
          phone: o.phone,
          address: `${o.street}, RT 0${1 + (o.minutes % 7)}/RW 0${1 + (o.minutes % 5)}`,
          city: u.place[0],
          province: u.place[1],
          postalCode: '50' + u.place[2].slice(0, 3),
          paymentMethod: o.payment,
          paidAt: paid ? new Date(createdAt.getTime() + 3600000) : null,
          createdAt,
          items: { create: items },
        },
      })
      done++
      if (done % 50 === 0) console.log(`  ${done}/${sorted.length} pesanan...`)
    }
    console.log(`Selesai. ${done} pesanan dummy dibuat untuk ${created.length} pelanggan.`)
    console.log('Hapus semuanya kapan saja dengan: node prisma/seed-association.js hapus')
  } finally {
    await prisma.$disconnect()
  }
}

module.exports = { generatePlan, BUNDLES, USER_COUNT, ORDER_COUNT }

if (require.main === module) {
  main().catch((e) => { console.error('GAGAL:', e.message || e); process.exit(1) })
}
