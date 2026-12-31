import { writeFile } from 'node:fs/promises'

const response = await fetch('https://github.com/users/Reina710/contributions', {
  headers: { Accept: 'text/html' },
  signal: AbortSignal.timeout(30000),
})
if (!response.ok) throw new Error('Calendar request failed: ' + response.status)

// Only read the public calendar's day and intensity. Never use a personal token.
const days = []
for (const [cell] of (await response.text()).matchAll(/<td\b[^>]*>/gi)) {
  const date = cell.match(/\bdata-date="(\d{4}-\d\d-\d\d)"/)?.[1]
  const level = cell.match(/\bdata-level="([0-4])"/)?.[1]
  if (date && level) days.push({ date, level: Number(level), time: Date.parse(date) })
}
days.sort((a, b) => a.time - b.time)
const dayMs = 86400000
if (days.length < 365 || days.length > 371 || days.some(({ time }, i) =>
  !Number.isFinite(time) || time !== days[0].time + i * dayMs
)) throw new Error('Incomplete calendar. Keeping the previous animation.')

const firstSunday = days[0].time - new Date(days[0].time).getUTCDay() * dayMs
const width = 990, height = 190, pitch = 18, top = 35, floor = 162
const center = week => 27 + week * pitch
const month = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' })
const colors = ['#275479', '#127356', '#1da472', '#42d594', '#9cfaca']
const labels = [], dots = [], blocks = [], lit = []
let lastLabel = -100
for (const d of days) {
  const n = (d.time - firstSunday) / dayMs
  const x = center(Math.floor(n / 7)), y = top + n % 7 * 16
  if (x >= width - 9) throw new Error('Unexpected calendar width')
  if (d.date.endsWith('-01') && x > lastLabel + 35) {
    labels.push('<text x="' + x + '" y="17">' + month.format(d.time) + '</text>')
    lastLabel = x
  }
  if (d.level) {
    blocks.push('<rect x="' + (x - 7) + '" y="' + (y - 7) + '" width="14" height="14" rx="3" fill="' + colors[d.level] + '"><title>' + d.date + '</title></rect>')
    lit.push({ x, y })
  } else {
    dots.push('M' + (x - 1) + ' ' + (y - 1) + 'h2v2h-2z')
  }
}

// Keep the starfield deterministic so a refresh only changes the calendar.
let seed = 710
const random = max => Math.floor((seed = seed * 48271 % 2147483647) / 2147483647 * max)
const stars = [[], [], [], []]
for (let i = 0; i < 135; i++) {
  const x = 10 + random(width - 20), y = 24 + random(154)
  const glyph = i % 13 ? 'h2v2h-2z' : 'h2v3h3v2h-3v3h-2v-3h-3v-2h3z'
  stars[i % 4].push('M' + x + ' ' + y + glyph)
}
const starfield = stars.map((paths, i) =>
  '<path class="star" style="animation-delay:-' + i * 0.93 + 's" fill="' +
  ['#f7d99e', '#cdd9ff', '#bcedff', '#b9b9ff'][i] + '" d="' + paths.join('') + '"/>'
)

// The ship visits a sample of active days. The board itself always stays intact.
const route = []
const count = Math.min(lit.length, 9)
for (let i = 0; i < count; i++) {
  const target = lit[Math.round(i * (lit.length - 1) / Math.max(1, count - 1))]
  if (i % 2) route.push(target)
  else route.unshift(target)
}
if (!route.length) route.push({ x: 270 }, { x: 720 })
const loop = 1.65 * route.length
const frames = [], shots = [], rules = []
const percent = step => (step / route.length * 100).toFixed(3) + '%'
for (const [i, { x, y }] of route.entries()) {
  const stop = percent(i) + ',' + percent(i + .35)
  frames.push(stop + '{transform:translateX(' + x + 'px)}')
  if (!y) continue
  const start = percent(i + .18), hit = percent(i + .55), end = percent(i + .78)
  rules.push('@keyframes fire' + i + '{0%,' + start + '{opacity:0;transform:translateY(0)}' +
    percent(i + .19) + '{opacity:1}' + hit + '{opacity:1;transform:translateY(' + (y - floor + 14) + 'px)}' +
    percent(i + .56) + ',100%{opacity:0}}')
  rules.push('@keyframes ping' + i + '{0%,' + hit + '{opacity:0;transform:scale(.7)}' +
    percent(i + .58) + '{opacity:1}' + end + ',100%{opacity:0;transform:scale(1.45)}}')
  shots.push('<g transform="translate(' + x + ' ' + (floor - 14) + ')">' +
    '<g class="shot" style="animation-name:fire' + i + '"><path fill="#4abfff" d="M-2 0h4v9h-4z"/>' +
    '<path fill="#fff9d8" d="M-1 -2h2v8h-2z"/></g></g>' +
    '<g transform="translate(' + x + ' ' + y + ')"><path class="shot" style="animation-name:ping' + i +
    '" fill="none" stroke="#fef6b5" stroke-width="2" d="M-8-3v-5h5M3-8h5v5M8 3v5H3M-3 8h-5V3"/></g>')
}
frames.push('100%{transform:translateX(' + route[0].x + 'px)}')

const render = animate => [
  '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '" viewBox="0 0 990 190" role="img" aria-labelledby="title">',
  '<title id="title">Reina710 · GitHub contributions from ' + days[0].date + ' to ' + days.at(-1).date + '</title>',
  '<defs>',
  '<linearGradient id="space" x2=".45" y2="1"><stop stop-color="#050916"/><stop offset=".65" stop-color="#0b1127"/><stop offset="1" stop-color="#142143"/></linearGradient>',
  '<radialGradient id="glow"><stop stop-color="#4166cd" stop-opacity=".34"/><stop offset="1" stop-color="#506ee1" stop-opacity="0"/></radialGradient>',
  '</defs>',
  '<style>',
  '.shot{opacity:0}.star{opacity:.68}.ship{transform:translateX(' + route[0].x + 'px)}',
  ...(animate ? [
  '@keyframes sparkle{0%,100%{opacity:.26}50%{opacity:.96}}',
  '@keyframes thrust{from{transform:scaleY(.55)}to{transform:scaleY(1)}}',
  '@keyframes flight{' + frames.join('') + '}',
  ...rules,
  '@media(prefers-reduced-motion:no-preference){',
  '.star{animation:sparkle 3.8s ease-in-out infinite}',
  '.jet{animation:thrust .25s steps(3) infinite alternate}',
  '.ship{animation:flight ' + loop + 's ease-in-out infinite}',
  '.shot{animation-duration:' + loop + 's;animation-iteration-count:infinite;animation-timing-function:linear}',
  '}',
  ] : []),
  '</style>',
  '<rect width="990" height="190" rx="10" fill="url(#space)"/>',
  '<ellipse cx="185" cy="111" rx="184" ry="78" fill="url(#glow)"/>',
  '<g fill="#bdcce8" font-family="Segoe UI,Arial,sans-serif" font-size="12" text-anchor="middle">' + labels.join('') + '</g>',
  '<path fill="#81a1cb" opacity=".17" d="' + dots.join('') + '"/>',
  ...starfield,
  '<g transform="translate(164 87)" shape-rendering="crispEdges" opacity=".86">',
  '<path fill="#786bb7" d="M-40 12h6V9h8V6h10V3h9V0H4v-3h9v-3h9v-3h8v-3h9v2h-7v4h-8v3h-8v3H6v3H-6v4h-9v3h-10v3h-9v3h-6z"/>',
  '<path fill="#484892" d="M-9-21H8v3h6v4h4v5h3V8h-3v6h-5v4H7v3H-8v-3h-6v-4h-4V8h-3V-8h3v-6h4v-4h5z"/>',
  '<path fill="#9671cb" d="M-9-21H8v3h6v4h-26v4h-6v-4h4v-4h5zM-21-7h17v3H8v3h-29zM-15 10H7v3H-15z"/>',
  '<path fill="#d3a3f1" d="M-9-21H6v3h-15zM-14-18h5v4h-5zM-18-14h4v4h-4z"/>',
  '<path fill="#e4a884" d="M-40 12h3v4h8v-2h9v-2h10V9H0V6h10V3h8V0h7v-3h6v-3h5v-4h3v6h-4v3h-6v3h-7v3h-8v3H4v3H-6v3h-10v2h-10v2h-14z"/>',
  '<path fill="#ffe49f" d="M-24 14h8v-2h9V9H3V6h8V3h8v3h-7v3H4v3H-6v3h-9v2h-9z"/>',
  '</g>',
  ...blocks, ...(animate ? shots : []),
  '<g transform="translate(0 ' + floor + ')" shape-rendering="crispEdges"><g class="ship">',
  '<g transform="translate(0 8)"><g class="jet"><path fill="#ff744d" d="M-4 0h8v6H2v5h-4V6h-2z"/><path fill="#ffeb88" d="M-2 0h4v6h-4z"/></g></g>',
  '<path fill="#678df8" d="M-2-13h4v5h3v6h4v3h3v3h3v8h-4V9H5v1H-5V9h-6v3h-4V4h3V1h3v-3h4v-6h3z"/>',
  '<path fill="#f9f8ec" d="M-2-14h4v6h2v9h3v3h3v3H5V5H2v3h-4V5h-3v2h-5V4h3V1h3v-9h2z"/>',
  '<path fill="#25c2ee" d="M-2-7h4v6h-4z"/><path fill="#ec6264" d="M-15 0h3v8h-3zM12 0h3v8h-3zM-2-14h4v4h-4z"/>',
  '</g></g></svg>',
].join('\n') + '\n'

await writeFile(new URL('../assets/activity.svg', import.meta.url), render(true))
await writeFile(new URL('../assets/calendar.svg', import.meta.url), render(false))
console.log('Rendered %d days, %d active, through %s', days.length, lit.length, days.at(-1).date)
