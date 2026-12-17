'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const STATUS_COLORS: Record<string, string> = {
  PENDING:    'bg-yellow-100 text-yellow-700',
  PAID:       'bg-blue-100   text-blue-700',
  PROCESSING: 'bg-purple-100 text-purple-700',
  SHIPPED:    'bg-indigo-100 text-indigo-700',
  DELIVERED:  'bg-green-100  text-green-700',
  CANCELLED:  'bg-red-100    text-red-700',
}
const STATUS_LABEL: Record<string, string> = {
  PENDING: 'Menunggu', PAID: 'Dibayar', PROCESSING: 'Diproses',
  SHIPPED: 'Dikirim', DELIVERED: 'Selesai', CANCELLED: 'Batal',
}
const STATUS_OPTIONS = Object.keys(STATUS_LABEL)

export default function OrderStatusSelect({
  orderId,
  currentStatus,
}: {
  orderId: number
  currentStatus: string
}) {
  const [status, setStatus] = useState(currentStatus)
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleChange(newStatus: string) {
    const prevStatus = status
    setStatus(newStatus)
    setLoading(true)

    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      })
      if (!res.ok) throw new Error('Gagal update')
      router.refresh()
    } catch {
      setStatus(prevStatus)
      alert('Gagal mengubah status. Coba lagi.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <select
      value={status}
      disabled={loading}
      onChange={(e) => handleChange(e.target.value)}
      className={`text-xs font-bold px-2.5 py-1 rounded-full border-0 cursor-pointer ${STATUS_COLORS[status] ?? 'bg-gray-100 text-gray-700'} ${loading ? 'opacity-50' : ''}`}
    >
      {STATUS_OPTIONS.map((s) => (
        <option key={s} value={s}>{STATUS_LABEL[s]}</option>
      ))}
    </select>
  )
}
