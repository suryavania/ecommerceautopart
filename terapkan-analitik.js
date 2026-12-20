// terapkan-analitik.js
// Menambahkan tombol "Analitik Data Mining" ke dashboard admin (src/app/admin/page.tsx).
// Aman dijalankan berulang kali: kalau tombol sudah ada, tidak ada yang diubah.
//
//   node terapkan-analitik.js

const fs = require('fs')
const path = require('path')

const file = path.join('src', 'app', 'admin', 'page.tsx')
if (!fs.existsSync(file)) {
  console.log('GAGAL: file ' + file + ' tidak ditemukan. Jalankan perintah ini dari folder utama proyek (yang ada folder src).')
  process.exit(1)
}

const raw = fs.readFileSync(file, 'utf8')
if (raw.indexOf('/admin/analitik') >= 0) {
  console.log('Sudah terpasang, tidak ada yang diubah.')
  process.exit(0)
}

const eol = raw.indexOf('\r\n') >= 0 ? '\r\n' : '\n'
const re = /([ \t]*)<Link href="\/admin\/association"([^>]*)>[\s\S]*?<\/Link>/
const m = raw.match(re)
if (!m) {
  console.log('GAGAL: tombol "Analisis Asosiasi" tidak ditemukan di ' + file + '. File tidak diubah.')
  process.exit(1)
}

const indent = m[1]
const attrs = m[2]
const add =
  eol + indent + '<Link href="/admin/analitik"' + attrs + '>' + eol +
  indent + '  Analitik Data Mining' + eol +
  indent + '</Link>'
const out = raw.replace(re, (all) => all + add)
fs.writeFileSync(file, out)
console.log('Berhasil: tombol "Analitik Data Mining" ditambahkan ke dashboard admin.')
