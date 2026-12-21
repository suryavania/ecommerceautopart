-- Menandai apakah stok sudah dikurangi untuk sebuah pesanan.
-- NULL  = pesanan lama (dibuat sebelum fitur stok), stok tidak dihitung ulang
-- TRUE  = stok sudah dikurangi
-- FALSE = stok sudah dikembalikan (pesanan dibatalkan)
ALTER TABLE `orders` ADD COLUMN `stockDeducted` BOOLEAN NULL;
