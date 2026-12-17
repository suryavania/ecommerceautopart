import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getModelMeta } from '@/lib/adminModel'
import ProductManager from '@/components/admin/ProductManager'

export const dynamic = 'force-dynamic'

export default async function AdminProductsPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')

  const { fields, idName } = getModelMeta('Product')
  const products = await prisma.product.findMany({ orderBy: { id: 'asc' } })

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <Link href="/admin" className="text-xs font-semibold text-gray-500 hover:text-gray-900">← Dashboard</Link>
        <h1 className="text-2xl font-black text-gray-900 mt-1">Kelola Produk</h1>
        <p className="text-sm text-gray-500 mt-1">Tambah, ubah, atau hapus produk. Perubahan langsung tampil di toko.</p>
      </div>

      <ProductManager
        fields={fields}
        idName={idName}
        rows={JSON.parse(JSON.stringify(products))}
      />
    </div>
  )
}
