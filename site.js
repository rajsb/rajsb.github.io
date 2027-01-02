// The page takes its colours from the time of day in Chennai. This part runs
// before the first paint, so the colours never jump.
const DAY = 24
const SKIES = [
  { name: 'morning', from: 5, stop: 7.5 },
  { name: 'day', from: 10, stop: 13 },
  { name: 'evening', from: 16, stop: 17.5 },
  { name: 'night', from: 19, stop: 21.5 },
]

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function hourInChennai() {
  const [hours, minutes] = clock.format(new Date()).split(':').map(Number)

  return hours + minutes / 60
}

const skyAt = (hour) => SKIES.findLast((sky) => hour >= sky.from) ?? SKIES.at(-1)

function paint(hour) {
  const { name } = skyAt(hour)

  if (document.documentElement.dataset.sky !== name) document.documentElement.dataset.sky = name
}

function timeText(hour) {
  const minutes = Math.round(hour * 60) % (DAY * 60)
  const hours = Math.floor(minutes / 60)

  return `${hours % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hours < 12 ? 'am' : 'pm'} in Chennai`
}

paint(hourInChennai())

document.addEventListener('DOMContentLoaded', () => {
  const button = document.querySelector('.sky')
  const disc = button.querySelector('.disc')
  const shade = button.querySelector('.shade')
  const time = button.querySelector('.time')
  const themeColor = document.querySelector('meta[name="theme-color"]')
  const isCalm = matchMedia('(prefers-reduced-motion: reduce)')

  let shown = 0
  let skipped = 0
  let frame = 0

  function draw(hour) {
    shown = hour % DAY

    // The sun crosses from 6 to 18, and the moon from 18 to 6. Both rest on the
    // horizon at each end, so they are never cut off.
    const isDay = shown >= 6 && shown < 18
    const way = ((shown + 18) % 12) / 12
    const height = Math.sin(Math.PI * way)
    const x = 32 - 27 * Math.cos(Math.PI * way)
    const y = 27 - 21 * height

    disc.setAttribute('cx', x)
    disc.setAttribute('cy', y)
    shade.setAttribute('cx', isDay ? -20 : x + 3.5)
    shade.setAttribute('cy', y - 2)
    disc.style.opacity = Math.min(1, 0.25 + height * 4)
    time.textContent = timeText(shown)
    paint(shown)
  }

  function settle() {
    button.setAttribute('aria-label', `${time.textContent}. Skip ahead in the day`)
  }

  function goTo(hour) {
    cancelAnimationFrame(frame)

    const from = shown
    const distance = (hour - from + DAY) % DAY
    const start = performance.now()
    const length = isCalm.matches ? 0 : 1100

    const step = (now) => {
      const part = length ? Math.min(1, Math.max(0, now - start) / length) : 1
      const eased = part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2

      draw(from + distance * eased)
      if (part < 1) frame = requestAnimationFrame(step)
      else settle()
    }

    frame = requestAnimationFrame(step)
  }

  // Three presses show the other skies, and the fourth goes back to now.
  button.addEventListener('click', () => {
    skipped = (skipped + 1) % SKIES.length

    const now = hourInChennai()
    const current = SKIES.indexOf(skyAt(now))

    goTo(skipped ? SKIES[(current + skipped) % SKIES.length].stop : now)
  })

  function keepTime() {
    if (skipped || document.hidden) return

    cancelAnimationFrame(frame)
    draw(hourInChennai())
    settle()
  }

  function colourBrowser() {
    themeColor.content = getComputedStyle(document.documentElement).getPropertyValue('--paper')
  }

  setInterval(keepTime, 15_000)
  document.addEventListener('visibilitychange', keepTime)
  document.documentElement.addEventListener('transitionend', (event) => {
    if (event.propertyName === '--paper') colourBrowser()
  })

  draw(hourInChennai())
  settle()
  colourBrowser()
  button.hidden = false
})
