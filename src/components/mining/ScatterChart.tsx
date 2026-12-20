// Diagram sebar SVG murni untuk hasil klaster (titik berwarna per klaster, centroid berupa cincin).
export interface ScatterPoint {
  x: number
  y: number
  c: number
}

interface Props {
  points: ScatterPoint[]
  centroids: ScatterPoint[]
  colors: string[]
  xTitle: string
  yTitle: string
  xFormat?: (n: number) => string
  yFormat?: (n: number) => string
  height?: number
}

const W = 760
const ML = 72
const MR = 18
const MT = 14
const MB = 40

export default function ScatterChart({ points, centroids, colors, xTitle, yTitle, xFormat, yFormat, height = 340 }: Props) {
  const all = points.concat(centroids)
  let x0 = Infinity
  let x1 = -Infinity
  let y0 = Infinity
  let y1 = -Infinity
  for (let i = 0; i < all.length; i++) {
    if (all[i].x < x0) x0 = all[i].x
    if (all[i].x > x1) x1 = all[i].x
    if (all[i].y < y0) y0 = all[i].y
    if (all[i].y > y1) y1 = all[i].y
  }
  if (!isFinite(x0)) {
    x0 = 0
    x1 = 1
    y0 = 0
    y1 = 1
  }
  if (x1 === x0) x1 = x0 + 1
  if (y1 === y0) y1 = y0 + 1
  const px = (x1 - x0) * 0.06
  const py = (y1 - y0) * 0.06
  const xNonNeg = x0 >= 0
  const yNonNeg = y0 >= 0
  x0 -= px
  x1 += px
  y0 -= py
  y1 += py
  if (xNonNeg && x0 < 0) x0 = 0 // data tidak mungkin negatif (frekuensi, rupiah)
  if (yNonNeg && y0 < 0) y0 = 0
  const H = height
  const pw = W - ML - MR
  const ph = H - MT - MB
  const X = (v: number) => ML + ((v - x0) / (x1 - x0)) * pw
  const Y = (v: number) => MT + ph - ((v - y0) / (y1 - y0)) * ph
  const fx = xFormat || ((n: number) => String(Math.round(n * 100) / 100))
  const fy = yFormat || ((n: number) => String(Math.round(n * 100) / 100))
  const g: number[] = [0, 1, 2, 3, 4]
  return (
    <svg viewBox={'0 0 ' + W + ' ' + H} className="w-full h-auto" role="img" aria-label="Diagram sebar klaster">
      {g.map((i) => {
        const gy = y0 + ((y1 - y0) * i) / 4
        const gx = x0 + ((x1 - x0) * i) / 4
        return (
          <g key={i}>
            <line x1={ML} x2={W - MR} y1={Y(gy)} y2={Y(gy)} stroke="#e5e7eb" />
            <text x={ML - 8} y={Y(gy) + 4} textAnchor="end" fontSize="11" fill="#6b7280">{fy(gy)}</text>
            <text x={X(gx)} y={H - MB + 16} textAnchor="middle" fontSize="11" fill="#6b7280">{fx(gx)}</text>
          </g>
        )
      })}
      {points.map((p, i) => (
        <circle key={i} cx={X(p.x)} cy={Y(p.y)} r="5" fill={colors[p.c % colors.length]} fillOpacity="0.7" stroke="#fff" strokeWidth="1" />
      ))}
      {centroids.map((p, i) => (
        <g key={'c' + i}>
          <circle cx={X(p.x)} cy={Y(p.y)} r="11" fill="none" stroke={colors[p.c % colors.length]} strokeWidth="3" />
          <circle cx={X(p.x)} cy={Y(p.y)} r="3" fill={colors[p.c % colors.length]} />
        </g>
      ))}
      <text x={ML + pw / 2} y={H - 4} textAnchor="middle" fontSize="12" fill="#374151">{xTitle}</text>
      <text x="14" y={MT + ph / 2} textAnchor="middle" fontSize="12" fill="#374151" transform={'rotate(-90 14 ' + (MT + ph / 2) + ')'}>{yTitle}</text>
    </svg>
  )
}
