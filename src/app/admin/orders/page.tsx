import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { formatRupiah } from '@/lib/utils'
import OrderStatusSelect from '@/components/admin/OrderStatusSelect'

export const dynamic = 'force-dynamic'

export default async function AdminOrdersPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')

  const orders = await prisma.order.findMany({
    take: 300,
    orderBy: { createdAt: 'desc' },
    include: { user: { select: { name: true, email: true } } },
  })

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <Link href="/admin" className="text-xs font-semibold text-gray-500 hover:text-gray-900">← Dashboard</Link>
          <h1 className="text-2xl font-black text-gray-900 mt-1">Kelola Pesanan</h1>
          <p className="text-sm text-gray-500 mt-1">Ubah status pesanan lewat dropdown di kolom Status.</p>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-widest">
                <th className="text-left px-6 py-3 font-semibold">ID</th>
                <th className="text-left px-6 py-3 font-semibold">Pelanggan</th>
                <th className="text-left px-6 py-3 font-semibold">Kota</th>
                <th className="text-left px-6 py-3 font-semibold">Total</th>
                <th className="text-left px-6 py-3 font-semibold">Pembayaran</th>
                <th className="text-left px-6 py-3 font-semibold">Status</th>
                <th className="text-left px-6 py-3 font-semibold">Tanggal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {orders.map((order) => (
                <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 font-bold text-gray-900">#{order.id}</td>
                  <td className="px-6 py-4">
                    <p className="font-medium text-gray-800">{order.user.name}</p>
                    <p className="text-xs text-gray-500">{order.user.email}</p>
                  </td>
                  <td className="px-6 py-4 text-gray-600">{order.city}</td>
                  <td className="px-6 py-4 font-bold text-red-600">{formatRupiah(order.totalAmount)}</td>
                  <td className="px-6 py-4 text-gray-600 text-xs">{order.paymentMethod}</td>
                  <td className="px-6 py-4">
                    <OrderStatusSelect orderId={order.id} currentStatus={order.status} />
                  </td>
                  <td className="px-6 py-4 text-gray-500 text-xs">
                    {new Date(order.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr><td colSpan={7} className="text-center text-gray-400 py-12">Belum ada pesanan</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
