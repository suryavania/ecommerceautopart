'use client'
// src/components/AddressBook.tsx - Buku alamat: tambah, ubah, hapus, dan pilih alamat utama.
import { useCallback, useEffect, useState } from 'react'
import { PROVINCES } from '@/lib/provinces'

export interface SavedAddress {
  id: number
  label: string
  recipientName: string
  phone: string
  address: string
  city: string
  province: string
  postalCode: string
  isDefault: boolean
}

const EMPTY = {
  label: 'Rumah', recipientName: '', phone: '', address: '',
  city: '', province: '', postalCode: '', isDefault: false,
}
type Form = typeof EMPTY

const inputCls =
  'w-full px-4 py-3 border-2 border-gray-200 rounded-xl text-sm focus:outline-none focus:border-red-500 transition-colors bg-white'

export default function AddressBook({ defaultName = '' }: { defaultName?: string }) {
  const [items, setItems] = useState<SavedAddress[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [editing, setEditing] = useState<number | 'new' | null>(null)
  const [form, setForm] = useState<Form>(EMPTY)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/addresses')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setLoadError(data.error || 'Gagal memuat alamat.'); setItems([]) }
      else { setLoadError(''); setItems(Array.isArray(data.items) ? data.items : []) }
    } catch {
      setLoadError('Gagal memuat alamat. Periksa koneksi internet.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const openNew = () => {
    setForm({ ...EMPTY, recipientName: defaultName, isDefault: items.length === 0 })
    setFormError(''); setNotice(''); setEditing('new')
  }
  const openEdit = (a: SavedAddress) => {
    setForm({
      label: a.label, recipientName: a.recipientName, phone: a.phone, address: a.address,
      city: a.city, province: a.province, postalCode: a.postalCode, isDefault: a.isDefault,
    })
    setFormError(''); setNotice(''); setEditing(a.id)
  }
  const closeForm = () => { setEditing(null); setFormError('') }
  const set = (k: keyof Form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))

  const save = async () => {
    setSaving(true); setFormError('')
    try {
      const isNew = editing === 'new'
      const res = await fetch(isNew ? '/api/addresses' : `/api/addresses/${editing}`, {
        method: isNew ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setFormError(data.error || 'Gagal menyimpan alamat.'); return }
      setEditing(null)
      setNotice(isNew ? 'Alamat berhasil ditambahkan.' : 'Alamat berhasil diperbarui.')
      await load()
    } catch {
      setFormError('Terjadi kesalahan jaringan.')
    } finally {
      setSaving(false)
    }
  }

  const makeDefault = async (a: SavedAddress) => {
    setBusyId(a.id); setNotice('')
    try {
      const res = await fetch(`/api/addresses/${a.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault: true }),
      })
      if (res.ok) { setNotice('Alamat utama diganti.'); await load() }
      else { const d = await res.json().catch(() => ({})); setNotice(d.error || 'Gagal mengganti alamat utama.') }
    } finally { setBusyId(null) }
  }

  const remove = async (a: SavedAddress) => {
    if (!window.confirm(`Hapus alamat "${a.label}"?`)) return
    setBusyId(a.id); setNotice('')
    try {
      const res = await fetch(`/api/addresses/${a.id}`, { method: 'DELETE' })
      if (res.ok) { setNotice('Alamat dihapus.'); await load() }
      else { const d = await res.json().catch(() => ({})); setNotice(d.error || 'Gagal menghapus alamat.') }
    } finally { setBusyId(null) }
  }

  if (loading) return <div className="h-40 rounded-2xl bg-gray-100 animate-pulse" />

  return (
    <div>
      {loadError && (
        <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">{loadError}</p>
      )}
      {notice && (
        <p className="text-sm text-green-700 bg-green-50 border border-green-200 rounded-xl px-4 py-3 mb-4">{notice}</p>
      )}

      {!loadError && items.length === 0 && editing === null && (
        <div className="text-center bg-white rounded-2xl border border-dashed border-gray-300 py-12 px-4 mb-4">
          <p className="font-semibold text-gray-700">Belum ada alamat tersimpan</p>
          <p className="text-sm text-gray-500 mt-1">Simpan alamatmu sekali, lalu pilih saat checkout tanpa mengetik ulang.</p>
        </div>
      )}

      <div className="space-y-3">
        {items.map((a) => (
          <div key={a.id} className={`bg-white rounded-2xl border shadow-sm p-5 ${a.isDefault ? 'border-red-300' : 'border-gray-100'}`}>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="font-black text-gray-900">{a.label}</span>
              {a.isDefault && (
                <span className="text-[11px] font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-full">Utama</span>
              )}
            </div>
            <p className="text-sm font-semibold text-gray-800">{a.recipientName} <span className="font-normal text-gray-500">- {a.phone}</span></p>
            <p className="text-sm text-gray-600 mt-0.5">{a.address}, {a.city}, {a.province} {a.postalCode}</p>
            <div className="flex flex-wrap gap-2 mt-3 text-xs font-bold">
              <button type="button" onClick={() => openEdit(a)} disabled={busyId === a.id}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50">Ubah</button>
              {!a.isDefault && (
                <button type="button" onClick={() => makeDefault(a)} disabled={busyId === a.id}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50">Jadikan Utama</button>
              )}
              <button type="button" onClick={() => remove(a)} disabled={busyId === a.id}
                className="px-3 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50">Hapus</button>
            </div>
          </div>
        ))}
      </div>

      {editing === null && !loadError && (
        <button type="button" onClick={openNew}
          className="mt-4 w-full sm:w-auto bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl transition-colors">
          + Tambah Alamat
        </button>
      )}

      {editing !== null && (
        <div className="mt-4 bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <h2 className="font-black text-gray-900 text-lg mb-4">{editing === 'new' ? 'Tambah Alamat' : 'Ubah Alamat'}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Label</label>
              <input className={inputCls} value={form.label} maxLength={30} placeholder="Rumah, Kantor, ..."
                onChange={(e) => set('label', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Nama Penerima</label>
              <input className={inputCls} value={form.recipientName} maxLength={100}
                onChange={(e) => set('recipientName', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">No. Telepon</label>
              <input className={inputCls} type="tel" value={form.phone} placeholder="08xxxxxxxxxx"
                onChange={(e) => set('phone', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Kota/Kabupaten</label>
              <input className={inputCls} value={form.city} placeholder="Semarang" maxLength={100}
                onChange={(e) => set('city', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Provinsi</label>
              <select className={inputCls} value={form.province} onChange={(e) => set('province', e.target.value)}>
                <option value="">-- Pilih Provinsi --</option>
                {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Kode Pos</label>
              <input className={inputCls} inputMode="numeric" value={form.postalCode} placeholder="50131" maxLength={5}
                onChange={(e) => set('postalCode', e.target.value.replace(/\D/g, ''))} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm font-semibold text-gray-700 mb-1.5">Alamat Lengkap</label>
              <textarea className={`${inputCls} resize-none`} rows={3} value={form.address} maxLength={500}
                placeholder="Nama jalan, nomor, RT/RW, kelurahan, kecamatan..."
                onChange={(e) => set('address', e.target.value)} />
            </div>
          </div>
          <label className="flex items-center gap-2 mt-4 text-sm text-gray-700">
            <input type="checkbox" className="accent-red-600" checked={form.isDefault}
              onChange={(e) => set('isDefault', e.target.checked)} />
            Jadikan alamat utama
          </label>
          {formError && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-3 mt-4">{formError}</p>
          )}
          <div className="flex gap-3 mt-5">
            <button type="button" onClick={closeForm} disabled={saving}
              className="flex-1 sm:flex-none border-2 border-gray-200 text-gray-700 font-bold px-6 py-3 rounded-xl hover:bg-gray-50 disabled:opacity-50">Batal</button>
            <button type="button" onClick={save} disabled={saving}
              className="flex-1 sm:flex-none bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-bold px-8 py-3 rounded-xl transition-colors">
              {saving ? 'Menyimpan...' : 'Simpan Alamat'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
