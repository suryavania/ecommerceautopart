// pindah-kmeans.js
// Mengubah tombol "Analitik Data Mining" di dashboard admin menjadi tombol "Analisis K-Means",
// sehingga berdampingan dengan tombol "Analisis Asosiasi" (Apriori).
// Aman dijalankan berulang kali.
//
//   node pindah-kmeans.js

const fs = require('fs')
const path = require('path')

const file = path.join('src', 'app', 'admin', 'page.tsx')
if (!fs.existsSync(file)) {
  console.log('GAGAL: file ' + file + ' tidak ditemukan. Jalankan perintah ini dari folder utama proyek (yang ada folder src).')
  process.exit(1)
}

const raw = fs.readFileSync(file, 'utf8')
if (raw.indexOf('Analisis K-Means') >= 0) {
  console.log('Sudah terpasang, tidak ada yang diubah.')
  process.exit(0)
}

const re = /<Link href="\/admin\/analitik"([^>]*)>(\s*)Analitik Data Mining(\s*)<\/Link>/
if (!re.test(raw)) {
  console.log('GAGAL: tombol "Analitik Data Mining" tidak ditemukan di ' + file + '. File tidak diubah.')
  process.exit(1)
}
const out = raw.replace(re, (all, attrs, a, b) => '<Link href="/admin/kmeans"' + attrs + '>' + a + 'Analisis K-Means' + b + '</Link>')
fs.writeFileSync(file, out)
console.log('Berhasil: tombol sekarang "Analisis K-Means", berdampingan dengan "Analisis Asosiasi".')
