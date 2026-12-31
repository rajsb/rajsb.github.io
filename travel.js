// The travel photos: five prints that spread out when you reach them, and a
// viewer that picks a print up from its place and puts it back there.
const prints = document.querySelector('.prints')
const links = [...prints.querySelectorAll('a')]
const viewer = document.querySelector('.viewer')
const slides = viewer.querySelector('.slides')
const place = viewer.querySelector('.place')
const back = viewer.querySelector('.back')
const next = viewer.querySelector('.next')
const isStill = matchMedia('(prefers-reduced-motion: reduce)')

const OPEN = { duration: 420, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }
const CLOSE = { duration: 280, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }
const DEAL = { duration: 640, easing: 'cubic-bezier(0.34, 1.2, 0.64, 1)', fill: 'backwards' }

const photos = links.map((link) => {
  const small = link.querySelector('img')
  const slide = document.createElement('li')
  const photo = new Image(1440, 1800)

  photo.alt = small.alt
  slide.append(photo)
  slides.append(slide)

  return photo
})

let shown = 0
let wanted = 0
let flight = null
let isClosing = false
let isMoving = false

// The small print fills in while the full photo loads.
function load(index) {
  const photo = photos[index]

  if (!photo || photo.src) return

  photo.style.backgroundImage = `url("${links[index].querySelector('img').currentSrc}")`
  photo.src = links[index].href
}

function show(index) {
  links[shown].classList.remove('taken')
  links[index].classList.add('taken')
  shown = index
  place.textContent = links[index].dataset.place
  back.setAttribute('aria-disabled', index === 0)
  next.setAttribute('aria-disabled', index === links.length - 1)
  load(index)
  load(index - 1)
  load(index + 1)
}

// Where the print lies on the table, as a transform of the big photo.
function onTable(index) {
  const from = links[index].getBoundingClientRect()
  const to = slides.children[index].getBoundingClientRect()
  const photo = photos[index]
  const lie = new DOMMatrix(getComputedStyle(links[index]).transform)
  const x = from.x + from.width / 2 - (to.x + photo.offsetLeft + photo.offsetWidth / 2)
  const y = from.y + from.height / 2 - (to.y + photo.offsetTop + photo.offsetHeight / 2)
  const scale = (links[index].offsetWidth * Math.hypot(lie.a, lie.b)) / photo.offsetWidth

  return `translate(${x}px, ${y}px) rotate(${Math.atan2(lie.b, lie.a)}rad) scale(${scale})`
}

function open(index) {
  viewer.showModal()
  slides.scrollLeft = index * slides.clientWidth
  wanted = index
  isClosing = false
  isMoving = false

  const table = onTable(index)

  show(index)
  viewer.classList.add('lit')
  if (!isStill.matches) {
    flight = photos[index].animate([{ transform: table }, { transform: 'none' }], OPEN)
  }
}

async function close() {
  if (isClosing) return
  isClosing = true

  // It can turn around halfway, so it starts from where it is now.
  const photo = photos[shown]
  const now = getComputedStyle(photo).transform
  const end = isStill.matches ? { opacity: 0 } : { transform: onTable(shown) }
  const start = isStill.matches ? { opacity: 1 } : { transform: now }

  flight?.cancel()
  viewer.classList.remove('lit')
  flight = photo.animate([start, end], { ...CLOSE, fill: 'forwards' })
  await flight.finished.catch(() => {})
  viewer.close()
}

// Quick presses add up, so each one counts from the photo it is on its way to.
function move(by, behavior) {
  isMoving = true
  wanted = Math.min(links.length - 1, Math.max(0, wanted + by))
  slides.scrollTo({
    left: wanted * slides.clientWidth,
    behavior: isStill.matches ? 'instant' : behavior,
  })
}

links.forEach((link, index) => {
  link.addEventListener('pointerenter', () => load(index))
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

    event.preventDefault()
    open(index)
  })
})

slides.addEventListener('scroll', () => {
  if (!viewer.open || isClosing) return

  const position = slides.scrollLeft / slides.clientWidth
  const index = Math.round(position)

  if (index !== shown) show(index)
  if (!isMoving) wanted = index
})

for (const type of ['pointerdown', 'wheel']) {
  slides.addEventListener(type, () => (isMoving = false), { passive: true })
}

back.addEventListener('click', () => move(-1, 'smooth'))
next.addEventListener('click', () => move(1, 'smooth'))

viewer.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return

  event.preventDefault()
  move(event.key === 'ArrowLeft' ? -1 : 1, 'instant')
})

viewer.addEventListener('click', (event) => {
  if (event.target.closest('.close') || !event.target.closest('img, button')) close()
})

viewer.addEventListener('cancel', (event) => {
  event.preventDefault()
  close()
})

viewer.addEventListener('close', () => {
  flight?.cancel()
  flight = null
  viewer.classList.remove('lit')
  links[shown].classList.remove('taken')
  links[shown].focus({ preventScroll: true })
})

function pile([entry], observer) {
  if (!entry.isIntersecting) return

  observer.disconnect()
  prints.classList.add('piled')
  new IntersectionObserver(deal, { threshold: 0.7 }).observe(prints)
}

function deal([entry], observer) {
  if (!entry.isIntersecting) return

  const piled = links.map((link) => getComputedStyle(link).transform)

  observer.disconnect()
  prints.classList.remove('piled')
  links.forEach((link, index) => {
    const spread = `rotate(${getComputedStyle(link.parentElement).getPropertyValue('--tilt')})`

    link.animate([{ transform: piled[index] }, { transform: `translate(0) ${spread}` }], {
      ...DEAL,
      delay: 120 + Math.abs(index - 2) * 50,
    })
  })
}

// They are piled up only when you are about to reach them.
if (!isStill.matches) {
  new IntersectionObserver(pile, { rootMargin: '100px' }).observe(prints)
}
