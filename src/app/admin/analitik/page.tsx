// src/app/admin/analitik/page.tsx - halaman lama, kini diarahkan ke K-Means
import { redirect } from 'next/navigation'

export default function AnalitikPage() {
  redirect('/admin/kmeans')
}
