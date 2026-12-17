'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

type UserRow = {
  id: number
  name: string
  email: string
  role: string
  createdAt: string
}

export default function UserManager({
  users,
  currentEmail,
}: {
  users: UserRow[]
  currentEmail: string
}) {
  const router = useRouter()
  const [busyId, setBusyId] = useState<number | null>(null)

  async function changeRole(user: UserRow, role: string) {
    setBusyId(user.id)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Gagal mengubah role')
      router.refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Gagal mengubah role')
      router.refresh() // kembalikan tampilan ke nilai asli
    } finally {
      setBusyId(null)
    }
  }

  async function remove(user: UserRow) {
    if (!confirm(`Hapus pengguna "${user.name}" (${user.email})? Tindakan ini tidak bisa dibatalkan.`)) return
    setBusyId(user.id)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: 'DELETE' })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Gagal menghapus')
      router.refresh()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Gagal menghapus')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-widest">
              <th className="text-left px-6 py-3 font-semibold">ID</th>
              <th className="text-left px-6 py-3 font-semibold">Nama</th>
              <th className="text-left px-6 py-3 font-semibold">Email</th>
              <th className="text-left px-6 py-3 font-semibold">Role</th>
              <th className="text-left px-6 py-3 font-semibold">Terdaftar</th>
              <th className="text-right px-6 py-3 font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {users.map((u) => {
              const isSelf = u.email === currentEmail
              return (
                <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 font-bold text-gray-900">#{u.id}</td>
                  <td className="px-6 py-4 font-medium text-gray-800">
                    {u.name} {isSelf && <span className="text-xs text-gray-400">(Anda)</span>}
                  </td>
                  <td className="px-6 py-4 text-gray-600">{u.email}</td>
                  <td className="px-6 py-4">
                    <select
                      value={u.role}
                      disabled={isSelf || busyId === u.id}
                      onChange={(e) => changeRole(u, e.target.value)}
                      className={`text-xs font-bold px-2.5 py-1 rounded-full border-0 ${
                        u.role === 'ADMIN' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'
                      } ${isSelf ? 'opacity-60' : 'cursor-pointer'}`}
                    >
                      <option value="CUSTOMER">CUSTOMER</option>
                      <option value="ADMIN">ADMIN</option>
                    </select>
                  </td>
                  <td className="px-6 py-4 text-gray-500 text-xs">
                    {new Date(u.createdAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => remove(u)}
                      disabled={isSelf || busyId === u.id}
                      className="text-red-600 font-semibold hover:underline disabled:opacity-30 disabled:no-underline"
                    >
                      Hapus
                    </button>
                  </td>
                </tr>
              )
            })}
            {users.length === 0 && (
              <tr><td colSpan={6} className="text-center text-gray-400 py-12">Belum ada pengguna</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
