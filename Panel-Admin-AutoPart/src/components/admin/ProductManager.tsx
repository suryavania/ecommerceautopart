'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { FieldMeta } from '@/lib/adminModel'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>

export default function ProductManager({
  fields,
  idName,
  rows,
}: {
  fields: FieldMeta[]
  idName: string
  rows: Row[]
}) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const [form, setForm] = useState<Record<string, string | boolean>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const columns = fields.slice(0, 6)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) =>
      Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(q))
    )
  }, [rows, query])

  function openNew() {
    const init: Record<string, string | boolean> = {}
    for (const f of fields) {
      if (f.type === 'Boolean') init[f.name] = f.defaultValue === true
      else if (f.defaultValue !== undefined) init[f.name] = String(f.defaultValue)
      else init[f.name] = f.isEnum ? (f.options?.[0] ?? '') : ''
    }
    setForm(init)
    setError('')
    setEditing('new')
  }

  function openEdit(row: Row) {
    const init: Record<string, string | boolean> = {}
    for (const f of fields) {
      const v = row[f.name]
      init[f.name] = f.type === 'Boolean' ? Boolean(v) : v === null || v === undefined ? '' : String(v)
    }
    setForm(init)
    setError('')
    setEditing(row)
  }

  function close() {
    if (!saving) setEditing(null)
  }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!editing) return
    setSaving(true)
    setError('')
    try {
      const isNew = editing === 'new'
      const url = isNew ? '/api/admin/products' : `/api/admin/products/${editing[idName]}`
      const res = await fetch(url, {
        method: isNew ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan')
      setEditing(null)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan')
    } finally {
      setSaving(false)
    }
  }

  async function remove(row: Row) {
    if (!confirm(`Hapus produk #${row[idName]}? Tindakan ini tidak bisa dibatalkan.`)) return
    const res = await fetch(`/api/admin/products/${row[idName]}`, { method: 'DELETE' })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      alert(json.error || 'Gagal menghapus')
      return
    }
    router.refresh()
  }

  function renderCell(f: FieldMeta, v: unknown) {
    if (f.type === 'Boolean') return v ? '✓' : '✗'
    if (v === null || v === undefined || v === '') return <span className="text-gray-300">—</span>
    return <span className="block max-w-[220px] truncate" title={String(v)}>{String(v)}</span>
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari produk…"
          className="w-full sm:w-72 rounded-xl border border-gray-200 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
        />
        <button
          onClick={openNew}
          className="bg-red-600 text-white text-sm font-bold px-4 py-2.5 rounded-xl hover:bg-red-700 transition-colors"
        >
          + Tambah Produk
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-widest">
                <th className="text-left px-4 py-3 font-semibold">{idName}</th>
                {columns.map((f) => (
                  <th key={f.name} className="text-left px-4 py-3 font-semibold">{f.name}</th>
                ))}
                <th className="text-right px-4 py-3 font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map((row) => (
                <tr key={row[idName]} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 font-bold text-gray-900">#{row[idName]}</td>
                  {columns.map((f) => (
                    <td key={f.name} className="px-4 py-3 text-gray-700">{renderCell(f, row[f.name])}</td>
                  ))}
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => openEdit(row)} className="text-blue-600 font-semibold hover:underline mr-3">Edit</button>
                    <button onClick={() => remove(row)} className="text-red-600 font-semibold hover:underline">Hapus</button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={columns.length + 2} className="text-center text-gray-400 py-12">Tidak ada produk</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-gray-400 mt-3">{filtered.length} dari {rows.length} produk</p>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={close}>
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={save}>
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="font-black text-gray-900">
                  {editing === 'new' ? 'Tambah Produk' : `Edit Produk #${editing[idName]}`}
                </h2>
              </div>

              <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fields.map((f) => (
                  <label key={f.name} className={`block ${f.multiline ? 'sm:col-span-2' : ''}`}>
                    <span className="block text-xs font-semibold text-gray-600 mb-1">
                      {f.name}{f.required && <span className="text-red-600"> *</span>}
                    </span>

                    {f.type === 'Boolean' ? (
                      <input
                        type="checkbox"
                        checked={Boolean(form[f.name])}
                        onChange={(e) => setForm({ ...form, [f.name]: e.target.checked })}
                        className="h-5 w-5 accent-red-600"
                      />
                    ) : f.isEnum ? (
                      <select
                        value={String(form[f.name] ?? '')}
                        onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                        className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                      >
                        {f.nullable && <option value="">—</option>}
                        {f.options?.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    ) : f.multiline ? (
                      <textarea
                        rows={4}
                        value={String(form[f.name] ?? '')}
                        onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                        className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                      />
                    ) : (
                      <input
                        type={f.type === 'String' ? 'text' : 'number'}
                        step={f.type === 'Int' ? '1' : 'any'}
                        value={String(form[f.name] ?? '')}
                        onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                        className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                      />
                    )}
                  </label>
                ))}
              </div>

              {error && <p className="px-6 pb-2 text-sm text-red-600">{error}</p>}

              <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3">
                <button type="button" onClick={close} className="px-4 py-2.5 text-sm font-semibold text-gray-600 hover:text-gray-900">
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-red-600 text-white text-sm font-bold px-5 py-2.5 rounded-xl hover:bg-red-700 disabled:opacity-50"
                >
                  {saving ? 'Menyimpan…' : 'Simpan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
