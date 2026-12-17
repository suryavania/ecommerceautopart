import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import UserManager from '@/components/admin/UserManager'

export const dynamic = 'force-dynamic'

export default async function AdminUsersPage() {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') redirect('/')

  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  })

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-6">
        <Link href="/admin" className="text-xs font-semibold text-gray-500 hover:text-gray-900">← Dashboard</Link>
        <h1 className="text-2xl font-black text-gray-900 mt-1">Kelola Pengguna</h1>
        <p className="text-sm text-gray-500 mt-1">Ubah role pengguna atau hapus akun. Akun Anda sendiri tidak bisa diubah/dihapus dari sini.</p>
      </div>

      <UserManager
        users={JSON.parse(JSON.stringify(users))}
        currentEmail={session.user.email ?? ''}
      />
    </div>
  )
}
