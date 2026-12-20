// src/app/admin/page.tsx — Dashboard admin

import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { formatRupiah } from '@/lib/utils'
import OrderStatusSelect from '@/components/admin/OrderStatusSelect'
import {
  ShoppingBagIcon,
  UsersIcon,
  CurrencyDollarIcon,
  ArchiveBoxIcon,
} from '@heroicons/react/24/outline'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')

  // Statistik
  const [totalOrders, totalUsers, totalProducts, revenueResult, recentOrders] = await Promise.all([
    prisma.order.count(),
    prisma.user.count(),
    prisma.product.count(),
    prisma.order.aggregate({ where: { status: { in: ['PAID','DELIVERED'] } }, _sum: { totalAmount: true } }),
    prisma.order.findMany({
      take: 10,
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true, email: true } } },
    }),
  ])

  const revenue = revenueResult._sum.totalAmount ?? 0

  const stats = [
    { label: 'Total Pesanan',   value: totalOrders,            icon: ShoppingBagIcon,    color: 'bg-blue-50   text-blue-600'   },
    { label: 'Total Pengguna',  value: totalUsers,             icon: UsersIcon,           color: 'bg-green-50  text-green-600'  },
    { label: 'Total Produk',    value: totalProducts,          icon: ArchiveBoxIcon,      color: 'bg-purple-50 text-purple-600' },
    { label: 'Pendapatan',      value: formatRupiah(revenue),  icon: CurrencyDollarIcon,  color: 'bg-red-50    text-red-600'    },
  ]

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Dashboard Admin</h1>
          <p className="text-sm text-gray-500 mt-1">Selamat datang, {session.user.name} 👋</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/admin/orders" className="bg-white border border-gray-200 text-gray-800 text-sm font-bold px-4 py-2.5 rounded-xl hover:bg-gray-50 transition-colors">
            Kelola Pesanan
          </Link>
          <Link href="/admin/users" className="bg-white border border-gray-200 text-gray-800 text-sm font-bold px-4 py-2.5 rounded-xl hover:bg-gray-50 transition-colors">
            Kelola Pengguna
          </Link>
          <Link href="/admin/association" className="bg-white border border-gray-200 text-gray-800 text-sm font-bold px-4 py-2.5 rounded-xl hover:bg-gray-50 transition-colors">
            Analisis Asosiasi
          </Link>
          <Link href="/admin/analitik" className="bg-white border border-gray-200 text-gray-800 text-sm font-bold px-4 py-2.5 rounded-xl hover:bg-gray-50 transition-colors">
            Analitik Data Mining
          </Link>
          <Link href="/admin/products" className="bg-red-600 text-white text-sm font-bold px-4 py-2.5 rounded-xl hover:bg-red-700 transition-colors">
            Kelola Produk
          </Link>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <div className={`w-10 h-10 ${color.split(' ')[0]} rounded-xl flex items-center justify-center mb-3`}>
              <Icon className={`h-5 w-5 ${color.split(' ')[1]}`} />
            </div>
            <p className="text-2xl font-black text-gray-900">{typeof value === 'number' ? value.toLocaleString('id-ID') : value}</p>
            <p className="text-sm text-gray-500 mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Tabel pesanan terbaru */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h2 className="font-black text-gray-900">Pesanan Terbaru</h2>
          <Link href="/admin/orders" className="text-xs font-semibold text-red-600 hover:underline">Lihat semua</Link>
        </div>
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
              {recentOrders.map((order) => (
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
                    {new Date(order.createdAt).toLocaleDateString('id-ID', { day:'numeric', month:'short', year:'numeric' })}
                  </td>
                </tr>
              ))}
              {recentOrders.length === 0 && (
                <tr><td colSpan={7} className="text-center text-gray-400 py-12">Belum ada pesanan</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
