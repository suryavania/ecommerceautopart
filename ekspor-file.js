// ekspor-file.js
// Mengumpulkan file-file yang saya perlukan (route pesanan, halaman produk, tampilan) menjadi
// SATU file teks di folder Downloads: kirim-file.txt
// Skrip ini hanya MEMBACA file proyek. Tidak ada yang diubah atau dihapus.
//
//   node ekspor-file.js

const fs = require('fs')
const path = require('path')
const os = require('os')

if (!fs.existsSync('src')) {
  console.log('GAGAL: folder "src" tidak ditemukan. Jalankan perintah ini dari folder utama proyek.')
  process.exit(1)
}

const MAX_FILE = 40 * 1024
const wanted = []

function skipDir(rel) {
  const p = rel.split(path.sep).join('/')
  if (/(^|\/)(node_modules|\.next|mining|analitik|forecasting|kmeans|naive-bayes)(\/|$)/.test(p)) return true
  if (/^src\/app\/admin(\/|$)/.test(p) && !/^src\/app\/admin\/orders/.test(p)) return true
  if (/^src\/app\/api\/(?!orders)/.test(p)) return true
  if (/^src\/app\/profile\/addresses/.test(p)) return true
  return false
}

function walk(dir) {
  const items = fs.readdirSync(dir, { withFileTypes: true })
  for (let i = 0; i < items.length; i++) {
    const full = path.join(dir, items[i].name)
    if (items[i].isDirectory()) {
      if (!skipDir(full)) walk(full)
    } else if (/\.(ts|tsx|css)$/.test(items[i].name)) {
      const p = full.split(path.sep).join('/')
      if (/^src\/lib\//.test(p) && (!/(cart|store|utils|format)/i.test(items[i].name) || /^mining/i.test(items[i].name))) continue
      wanted.push(full)
    }
  }
}
walk('src')

;['prisma/schema.prisma', 'tailwind.config.ts', 'tailwind.config.js', 'package.json', 'next.config.js', 'next.config.mjs'].forEach((f) => {
  if (fs.existsSync(f)) wanted.push(f)
})

let out = ''
let skipped = []
wanted.forEach((f) => {
  const size = fs.statSync(f).size
  if (size > MAX_FILE) { skipped.push(f + ' (' + Math.round(size / 1024) + ' KB)'); return }
  const text = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n')
  out += '\n===== FILE: ' + f.split(path.sep).join('/') + ' =====\n' + text + '\n'
})

const dest = path.join(os.homedir(), 'Downloads', 'kirim-file.txt')
fs.writeFileSync(dest, out, 'utf8')
console.log('Selesai. ' + (wanted.length - skipped.length) + ' file dikumpulkan (' + Math.round(out.length / 1024) + ' KB).')
if (skipped.length) console.log('Dilewati karena terlalu besar: ' + skipped.join(', '))
console.log('Hasil: ' + dest)
console.log('Kirim file kirim-file.txt itu ke saya.')
