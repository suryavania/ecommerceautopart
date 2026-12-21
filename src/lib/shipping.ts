// src/lib/shipping.ts - aturan ongkos kirim (dipakai di browser dan di server agar hasilnya sama)

export const ONGKIR = 25000
export const FREE_SHIPPING_MIN = 500000

export function calcShipping(subtotal: number): number {
  return subtotal >= FREE_SHIPPING_MIN ? 0 : ONGKIR
}
