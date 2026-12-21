'use client'
// Memeriksa stok terbaru produk di keranjang ke server, lalu memperbarui keranjang.
// Dipanggil saat halaman dibuka dan setiap kali tab kembali aktif.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useCartStore } from '@/store/cartStore'

export function useStockSync() {
  const syncStock = useCartStore((s) => s.syncStock)
  const [checked, setChecked] = useState(false)
  const idsRef = useRef('')
  idsRef.current = useCartStore((s) => s.items.map((i) => i.product.id).join(','))

  const refresh = useCallback(async () => {
    if (!idsRef.current) { setChecked(true); return }
    try {
      const res = await fetch('/api/stock?ids=' + idsRef.current, { cache: 'no-store' })
      if (res.ok) syncStock(await res.json())
    } catch {
      /* tanpa koneksi: pakai data yang ada, server tetap memeriksa saat pesanan dibuat */
    } finally {
      setChecked(true)
    }
  }, [syncStock])

  useEffect(() => {
    refresh()
    const onFocus = () => { refresh() }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [refresh])

  return { checked, refresh }
}

// Item di keranjang yang bermasalah: stok habis, atau jumlahnya melebihi stok.
export function stockProblems(items: { product: { id: number; name: string; stock: number }; quantity: number }[]) {
  return items.filter((i) => i.product.stock <= 0 || i.quantity > i.product.stock)
}
