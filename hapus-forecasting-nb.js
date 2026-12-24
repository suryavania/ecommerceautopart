// hapus-forecasting-nb.js
// Menghapus halaman dan file Forecasting serta Naive Bayes dari proyek,
// supaya website hanya berfokus pada Apriori dan K-Means Clustering.
// Aman dijalankan berulang kali. Hanya menghapus file yang memang ada.
//
//   node hapus-forecasting-nb.js

const fs = require('fs')
const path = require('path')

if (!fs.existsSync('src')) {
  console.log('GAGAL: folder "src" tidak ditemukan. Jalankan perintah ini dari folder utama proyek.')
  process.exit(1)
}

const targets = [
  path.join('src', 'app', 'admin', 'forecasting'),
  path.join('src', 'app', 'admin', 'naive-bayes'),
  path.join('src', 'lib', 'forecasting.ts'),
  path.join('src', 'lib', 'forecastExplain.ts'),
  path.join('src', 'lib', 'naiveBayes.ts'),
]

let removed = 0
targets.forEach((t) => {
  if (fs.existsSync(t)) {
    fs.rmSync(t, { recursive: true, force: true })
    console.log('Dihapus : ' + t)
    removed++
  } else {
    console.log('Sudah tidak ada : ' + t)
  }
})
console.log(removed > 0 ? 'Selesai. ' + removed + ' item dihapus.' : 'Tidak ada yang perlu dihapus.')
