// Grafik garis SVG murni (tanpa library) untuk deret waktu, elbow, dan perbandingan ramalan.
export interface LineSeries {
  name: string
  color: string
  values: (number | null)[]
  offset?: number // indeks x tempat deret ini mulai
  dashed?: boolean
  width?: number
  dots?: boolean
}

interface Props {
  series: LineSeries[]
  total: number // jumlah titik pada sumbu x
  xLabels?: string[]
  markerAt?: number // garis vertikal pembatas (mis. awal data uji)
  markerLabel?: string
  height?: number
  yFormat?: (n: number) => string
  xTitle?: string
  yTitle?: string
}

const W = 760
const ML = 64
const MR = 16
const MT = 12
const MB = 34
const MB_TITLE = 50

export default function LineChart({ series, total, xLabels, markerAt, markerLabel, height = 280, yFormat, xTitle, yTitle }: Props) {
  let min = Infinity
  let max = -Infinity
  for (let s = 0; s < series.length; s++) {
    for (let i = 0; i < series[s].values.length; i++) {
      const v = series[s].values[i]
      if (v === null || !isFinite(v)) continue
      if (v < min) min = v
      if (v > max) max = v
    }
  }
  if (!isFinite(min)) {
    min = 0
    max = 1
  }
  if (min > 0) min = 0
  if (max === min) max = min + 1
  const span = max - min
  max += span * 0.06
  const H = height
  const pw = W - ML - MR
  const mb = xTitle ? MB_TITLE : MB
  const ph = H - MT - mb
  const x = (i: number) => ML + (total <= 1 ? pw / 2 : (i / (total - 1)) * pw)
  const y = (v: number) => MT + ph - ((v - min) / (max - min)) * ph
  const fmtY = yFormat || ((n: number) => String(Math.round(n * 100) / 100))

  const grid: number[] = []
  for (let g = 0; g <= 4; g++) grid.push(min + ((max - min) * g) / 4)
  const ticks: number[] = []
  if (total <= 12) {
    for (let t = 0; t < total; t++) ticks.push(t) // sedikit titik (mis. elbow k = 1..8): tampilkan semuanya
  } else {
    const nt = 6
    for (let t = 0; t < nt; t++) ticks.push(Math.round((t * (total - 1)) / (nt - 1)))
  }

  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mb-2">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-1.5 text-xs text-gray-600">
            <svg width="22" height="8" aria-hidden="true">
              <line x1="0" y1="4" x2="22" y2="4" stroke={s.color} strokeWidth="3" strokeDasharray={s.dashed ? '5 3' : undefined} />
            </svg>
            {s.name}
          </span>
        ))}
      </div>
      <svg viewBox={'0 0 ' + W + ' ' + H} className="w-full h-auto" role="img" aria-label="Grafik">
        {grid.map((g, i) => (
          <g key={i}>
            <line x1={ML} x2={W - MR} y1={y(g)} y2={y(g)} stroke="#e5e7eb" strokeWidth="1" />
            <text x={ML - 8} y={y(g) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{fmtY(g)}</text>
          </g>
        ))}
        {ticks.map((t, i) => (
          <text key={i} x={x(t)} y={H - mb + 18} textAnchor={i === 0 ? 'start' : i === ticks.length - 1 ? 'end' : 'middle'} fontSize="11" fill="#6b7280">
            {xLabels && xLabels[t] !== undefined ? xLabels[t] : String(t + 1)}
          </text>
        ))}
        {markerAt !== undefined && markerAt > 0 && markerAt < total && (
          <g>
            <line x1={x(markerAt - 0.5)} x2={x(markerAt - 0.5)} y1={MT} y2={H - mb} stroke="#9ca3af" strokeDasharray="4 4" />
            {markerLabel && <text x={x(markerAt - 0.5) + 6} y={MT + 12} fontSize="11" fill="#6b7280">{markerLabel}</text>}
          </g>
        )}
        {series.map((s) => {
          const off = s.offset || 0
          let d = ''
          let pen = false
          const dots: { cx: number; cy: number }[] = []
          for (let i = 0; i < s.values.length; i++) {
            const v = s.values[i]
            if (v === null || !isFinite(v)) {
              pen = false
              continue
            }
            const px = x(off + i)
            const py = y(v)
            d += (pen ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1) + ' '
            pen = true
            if (s.dots) dots.push({ cx: px, cy: py })
          }
          return (
            <g key={s.name}>
              <path d={d} fill="none" stroke={s.color} strokeWidth={s.width || 2} strokeDasharray={s.dashed ? '6 4' : undefined} strokeLinejoin="round" strokeLinecap="round" />
              {dots.map((p, i) => <circle key={i} cx={p.cx} cy={p.cy} r="3.5" fill={s.color} />)}
            </g>
          )
        })}
        {yTitle && <text x="12" y={MT + ph / 2} fontSize="11" fill="#6b7280" transform={'rotate(-90 12 ' + (MT + ph / 2) + ')'} textAnchor="middle">{yTitle}</text>}
        {xTitle && <text x={ML + pw / 2} y={H - 1} fontSize="11" fill="#6b7280" textAnchor="middle">{xTitle}</text>}
      </svg>
    </div>
  )
}
