// Snow at the end of December, and fireworks for the new year. The dates have
// no year, so both come back by themselves. Like the sky, they follow Chennai.
const SNOW = { from: 1220, to: 102 }
const FIREWORKS = { from: 1231, to: 101 }

// The gathered snow is a row of points, one every few pixels. Each goes from 0,
// bare, to 1, as deep as the snow gets there. A flake adds a little where it
// lands, and the pointer melts what it touches.
const GAP = 8
const MOUND = { share: 0.08, spread: 34 }
const FILL_SECONDS = 60
const WARMTH = { speed: 14, spread: 38 }

const calendar = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  month: 'numeric',
  day: 'numeric',
})

// 31 December is 1231, and 1 January is 101.
function today() {
  const parts = calendar.formatToParts(new Date())
  const number = (type) => Number(parts.find((part) => part.type === type).value)

  return number('month') * 100 + number('day')
}

// Both start in one year and end in the next.
const isOn = ({ from, to }, date) => date >= from || date <= to

const between = (low, high) => low + Math.random() * (high - low)

const root = document.documentElement
const viewer = document.querySelector('.viewer')
const wantsLessMotion = matchMedia('(prefers-reduced-motion: reduce)')
const canvas = document.createElement('canvas')
const button = document.createElement('button')
const pen = canvas.getContext('2d')

let width = 0
let height = 0
let colours = {}
let flakes = []
let fallen = []
let ground = []
let deepest = []
let warm = null
let rockets = []
let sparks = []
let hasFireworks = false
let isStopped = false
let untilNext = 0
let last = 0
let frame = 0

function measure() {
  const ratio = Math.min(2, devicePixelRatio)

  width = canvas.clientWidth
  height = canvas.clientHeight
  canvas.width = width * ratio
  canvas.height = height * ratio
  pen.scale(ratio, ratio)
  pen.lineCap = 'round'
  flakes = Array.from({ length: Math.min(220, (width * height) / 13_000) }, () => ({
    x: between(0, width),
    y: between(0, height),
    size: between(1, 2.8),
    sway: between(0, 6),
  }))

  // A new window size keeps the snow that is already there.
  const points = Math.ceil(width / GAP) + 1
  const stretch = (row) => Array.from({ length: points }, (_, index) => row[Math.floor((index / points) * row.length)] ?? 0)

  fallen = stretch(fallen)
  ground = stretch(ground)
  deepest = drifts(points)
}

// Two slow waves make some places deeper than others.
function drifts(points) {
  const most = Math.min(100, Math.max(56, height * 0.09))

  return Array.from({ length: points }, (_, index) => {
    const x = index * GAP

    return most * (0.76 + 0.15 * Math.sin(x / 190 + 1) + 0.09 * Math.sin(x / 83))
  })
}

const depthAt = (x) => {
  const index = Math.min(ground.length - 1, Math.max(0, Math.round(x / GAP)))

  return ground[index] * deepest[index]
}

function mixColours() {
  const style = getComputedStyle(root)

  colours = {
    snow: style.getPropertyValue('--snow'),
    ground: style.getPropertyValue('--ground'),
    crest: style.getPropertyValue('--crest'),
    sparks: style.getPropertyValue('--sparks').split(', '),
  }
}

const anyColour = () => colours.sparks[Math.floor(between(0, colours.sparks.length))]

// On a wide screen they go up beside the text, and on a phone behind it.
function launch() {
  const column = document.querySelector('.page').getBoundingClientRect()
  const isWide = column.left > 160
  const side = between(60, column.left - 40)

  rockets.push({
    x: isWide ? (Math.random() < 0.5 ? side : width - side) : between(width * 0.15, width * 0.85),
    top: between(height * 0.12, height * 0.45),
    age: 0,
    colour: anyColour(),
    force: isWide ? between(210, 300) : between(150, 210),
    strength: isWide ? 1 : 0.55,
  })
}

// Most sparks fly to the edge, and a second colour fills the middle.
function burst({ x, top, colour, force, strength }) {
  const middle = anyColour()

  for (let index = 0; index < 72; index++) {
    const isMiddle = index % 3 === 0
    const angle = between(0, Math.PI * 2)
    const speed = force * (isMiddle ? between(0.15, 0.55) : between(0.72, 1))

    sparks.push({
      x,
      y: top,
      right: Math.cos(angle) * speed,
      down: Math.sin(angle) * speed,
      age: 0,
      life: between(1.2, 2.2),
      colour: isMiddle ? middle : colour,
      strength,
    })
  }
}

const near = (distance, spread) => Math.exp(-((distance / spread) ** 2) / 2)

function land(x) {
  fallen = fallen.map((full, index) => full + (1 - full) * MOUND.share * near(index * GAP - x, MOUND.spread))
}

// A hidden tab draws nothing, so the snow that fell meanwhile is added at once.
function catchUp(seconds) {
  fallen = fallen.map((full) => 1 - (1 - full) * Math.exp(-seconds / FILL_SECONDS))
  ground = [...fallen]
}

// A fast pointer skips pixels, so this melts everything between two frames.
function melt(seconds) {
  if (!warm) return

  const from = Math.min(warm.x, warm.before)
  const to = Math.max(warm.x, warm.before)

  fallen = fallen.map((full, index) => {
    const x = index * GAP
    const away = Math.max(from - x, x - to, 0)

    return full * Math.exp(-seconds * WARMTH.speed * near(away, WARMTH.spread))
  })
  warm.before = warm.x
}

// A phone hides its toolbar as you scroll, so the bottom of the window moves.
const bottomEdge = () => Math.min(height, innerHeight)

function gather(seconds) {
  const bottom = bottomEdge()

  melt(seconds)
  ground = ground.map((full, index) => {
    const speed = fallen[index] < full ? 9 : 1.5

    return full + (fallen[index] - full) * Math.min(1, seconds * speed)
  })

  const drift = new Path2D()

  ground.forEach((full, index) => drift.lineTo(index * GAP, bottom - full * deepest[index]))
  drift.lineTo(width + GAP, height + GAP)
  drift.lineTo(-GAP, height + GAP)
  drift.closePath()

  // The top catches the light, and each lower layer fades it a little more.
  pen.save()
  pen.fillStyle = colours.crest
  pen.fill(drift)
  pen.fillStyle = colours.ground
  pen.globalAlpha = 0.24
  for (let layer = 0; layer < 14; layer++) {
    pen.translate(0, 1.75)
    pen.fill(drift)
  }
  pen.restore()
}

function snow(seconds) {
  const bottom = bottomEdge()

  pen.fillStyle = colours.snow
  pen.beginPath()

  for (const flake of flakes) {
    flake.sway += seconds * 0.7
    flake.x += Math.sin(flake.sway) * 9 * seconds
    flake.y += (12 + flake.size * 11) * seconds
    if (flake.y > bottom - depthAt(flake.x)) {
      land(flake.x)
      flake.y = -4
      flake.x = between(-MOUND.spread, width + MOUND.spread)
    }

    pen.moveTo(flake.x + flake.size, flake.y)
    pen.arc(flake.x, flake.y, flake.size, 0, Math.PI * 2)
  }

  pen.fill()
}

function line(fromX, fromY, toX, toY, colour, alpha) {
  pen.globalAlpha = alpha
  pen.strokeStyle = colour
  pen.beginPath()
  pen.moveTo(fromX, fromY)
  pen.lineTo(toX, toY)
  pen.stroke()
}

function fireworks(seconds) {
  untilNext -= seconds
  if (hasFireworks && untilNext <= 0) {
    launch()
    untilNext = between(0.8, 2.2)
  }

  pen.lineWidth = 1.75

  for (const rocket of rockets) {
    rocket.age += seconds

    // It slows down on the way up.
    const y = rocket.top + (height - rocket.top) * Math.max(0, 1 - rocket.age) ** 3

    if (rocket.age < 1) {
      line(rocket.x, y, rocket.x, y + 26 * (1 - rocket.age), rocket.colour, rocket.strength)
    } else {
      burst(rocket)
    }
  }

  for (const spark of sparks) {
    const slower = Math.exp(-1.9 * seconds)

    spark.age += seconds
    spark.right *= slower
    spark.down = spark.down * slower + 52 * seconds
    spark.x += spark.right * seconds
    spark.y += spark.down * seconds

    const left = Math.max(0, 1 - spark.age / spark.life)
    const tail = 0.13

    line(
      spark.x - spark.right * tail,
      spark.y - spark.down * tail,
      spark.x,
      spark.y,
      spark.colour,
      left * spark.strength,
    )
  }

  pen.globalAlpha = 1
  rockets = rockets.filter((rocket) => rocket.age < 1)
  sparks = sparks.filter((spark) => spark.age < spark.life)
}

function draw(now) {
  frame = requestAnimationFrame(draw)

  if (viewer.open) return

  const since = (now - last) / 1000
  const seconds = Math.min(0.05, since)

  last = now
  if (since > 1) catchUp(since)

  pen.clearRect(0, 0, width, height)
  snow(seconds)
  fireworks(seconds)
  gather(seconds)
}

function play() {
  cancelAnimationFrame(frame)
  last = performance.now()
  frame = requestAnimationFrame(draw)
  canvas.classList.add('on')
}

function stop() {
  cancelAnimationFrame(frame)
  canvas.classList.remove('on')
}

function label() {
  button.textContent = `${isStopped ? 'Start' : 'Stop'} the ${hasFireworks ? 'fireworks' : 'snow'}`
}

// The page can stay open past midnight, so this runs every minute.
function keepSeason() {
  const date = today()
  const isSeason = isOn(SNOW, date) && !wantsLessMotion.matches

  hasFireworks = isOn(FIREWORKS, date)
  label()

  if (isSeason && !canvas.isConnected) {
    document.body.prepend(canvas)
    document.querySelector('header').append(button)
    mixColours()
    measure()
    if (!isStopped) play()
  }

  if (!isSeason && canvas.isConnected) {
    stop()
    canvas.remove()
    button.remove()
  }
}

canvas.className = 'season'
canvas.setAttribute('aria-hidden', 'true')
button.className = 'stop'
button.type = 'button'

button.addEventListener('click', () => {
  isStopped = !isStopped
  if (isStopped) stop()
  else play()
  label()
})

// The canvas is behind the page, so the window listens for it.
function feel({ x, y }) {
  const isInSnow = y > bottomEdge() - Math.max(...deepest) - 16

  warm = isInSnow ? { x, before: warm?.x ?? x } : null
}

const letGo = () => {
  warm = null
}

window.addEventListener('pointermove', feel, { passive: true })
window.addEventListener('pointerdown', feel, { passive: true })
window.addEventListener('pointercancel', letGo)
window.addEventListener('pointerup', (event) => event.pointerType === 'touch' && letGo())
root.addEventListener('pointerleave', letGo)

new MutationObserver(mixColours).observe(root, { attributeFilter: ['data-sky'] })
new ResizeObserver(() => canvas.isConnected && measure()).observe(canvas)
wantsLessMotion.addEventListener('change', keepSeason)

// The page comes first, so this waits until everything else has loaded.
function begin() {
  keepSeason()
  setInterval(keepSeason, 60_000)
}

if (document.readyState === 'complete') begin()
else window.addEventListener('load', begin)
