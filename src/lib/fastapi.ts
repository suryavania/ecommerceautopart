// src/lib/fastapi.ts - pemanggil layanan FastAPI (Apriori dan K-Means) dari sisi server.
// Alamat diatur lewat FASTAPI_URL (dan FASTAPI_KEY bila layanan memakai API_KEY) di .env.
// Dipanggil hanya dari server (halaman admin), jadi kunci tidak pernah sampai ke browser.

export type FastApiResult<T> = { ok: true; data: T; ms: number } | { ok: false; error: string }

export function fastapiUrl(): string {
  return (process.env.FASTAPI_URL || '').trim().replace(/\/+$/, '')
}

export function fastapiConfigured(): boolean {
  return fastapiUrl() !== ''
}

export async function fastapiCall<T>(path: string, init?: { method?: 'GET' | 'POST'; body?: unknown; timeoutMs?: number }): Promise<FastApiResult<T>> {
  const base = fastapiUrl()
  if (!base) return { ok: false, error: 'FASTAPI_URL belum diisi di .env' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), (init && init.timeoutMs) || 15000)
  const started = Date.now()
  try {
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (process.env.FASTAPI_KEY) headers['X-API-Key'] = process.env.FASTAPI_KEY
    if (init && init.body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetch(base + path, {
      method: (init && init.method) || 'GET',
      headers,
      body: init && init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
      signal: controller.signal,
    })
    const text = await res.text()
    if (!res.ok) {
      let detail = text.slice(0, 200)
      try { const j = JSON.parse(text); if (j && typeof j.detail === 'string') detail = j.detail } catch (e) { /* bukan JSON */ }
      return { ok: false, error: 'HTTP ' + res.status + ': ' + detail }
    }
    return { ok: true, data: JSON.parse(text) as T, ms: Date.now() - started }
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError'
    return { ok: false, error: aborted ? 'Waktu habis: layanan FastAPI tidak menjawab' : 'Tidak dapat menghubungi layanan FastAPI (apakah sudah dijalankan?)' }
  } finally {
    clearTimeout(timer)
  }
}
