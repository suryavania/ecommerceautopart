import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'

// Mengembalikan session kalau yang login adalah ADMIN, selain itu null.
export async function getAdminSession() {
  const session = await getServerSession(authOptions)
  if (!session?.user || session.user.role !== 'ADMIN') return null
  return session
}
