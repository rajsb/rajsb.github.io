// Snow at the end of December, and fireworks for the new year. The dates have
// no year, so both come back by themselves. Like the sky, they follow Chennai.
const SNOW = { from: 1220, to: 102 }
const FIREWORKS = { from: 1231, to: 101 }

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
  flakes = Array.from({ length: Math.min(80, (width * height) / 13_000) }, () => ({
    x: between(0, width),
    y: between(0, height),
    size: between(1, 2.8),
    sway: between(0, 6),
  }))
}

function mixColours() {
  const style = getComputedStyle(root)

  colours = {
    snow: style.getPropertyValue('--snow'),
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

function snow(seconds) {
  pen.fillStyle = colours.snow
  pen.beginPath()

  for (const flake of flakes) {
    flake.sway += seconds * 0.7
    flake.x += Math.sin(flake.sway) * 9 * seconds
    flake.y += (12 + flake.size * 11) * seconds
    if (flake.y > height + 4) {
      flake.y = -4
      flake.x = between(0, width)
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

  // After a hidden tab or an open photo, it goes on from where it was.
  const seconds = Math.min(0.05, (now - last) / 1000)

  last = now
  if (viewer.open) return

  pen.clearRect(0, 0, width, height)
  snow(seconds)
  fireworks(seconds)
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
