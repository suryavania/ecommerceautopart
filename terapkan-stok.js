// terapkan-stok.js
// Menambahkan kolom "stockDeducted" ke model Order di prisma/schema.prisma.
// Aman dijalankan berulang kali.
//
//   node terapkan-stok.js

const fs = require('fs')
const path = require('path')

const file = path.join('prisma', 'schema.prisma')
if (!fs.existsSync(file)) {
  console.log('GAGAL: ' + file + ' tidak ditemukan. Jalankan perintah ini dari folder utama proyek.')
  process.exit(1)
}
const raw = fs.readFileSync(file, 'utf8')
if (raw.indexOf('stockDeducted') >= 0) {
  console.log('Sudah terpasang, tidak ada yang diubah.')
  process.exit(0)
}

const eol = raw.indexOf('\r\n') >= 0 ? '\r\n' : '\n'
const re = /([ \t]*)paidAt([ \t]+)DateTime\?[^\r\n]*/
const m = raw.match(re)
if (!m) {
  console.log('GAGAL: baris "paidAt DateTime?" pada model Order tidak ditemukan. File tidak diubah.')
  process.exit(1)
}
const add = eol + m[1] + 'stockDeducted' + new Array(Math.max(1, 'paidAt'.length + m[2].length - 'stockDeducted'.length) + 1).join(' ') + 'Boolean?   // NULL = pesanan lama, true = stok sudah dikurangi, false = sudah dikembalikan'
fs.writeFileSync(file, raw.replace(re, (all) => all + add))
console.log('Berhasil: kolom stockDeducted ditambahkan ke model Order.')
