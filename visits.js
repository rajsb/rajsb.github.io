// Counts visits with Cloudflare Web Analytics, which uses no cookies. Each
// address has its own counter, and a local copy of the site has none.
const COUNTERS = {
  'rajkumarsb.com': '432b949d452549f4a8869786d858335c',
  'rajsb.github.io': '4970b81021c3494a95071312352f01da',
}

const token = COUNTERS[location.hostname]

function count() {
  const beacon = document.createElement('script')

  beacon.type = 'module'
  beacon.src = 'https://static.cloudflareinsights.com/beacon.min.js'
  beacon.dataset.cfBeacon = JSON.stringify({ token })
  document.head.append(beacon)
}

// The page comes first, so this waits until everything else has loaded.
if (token) window.addEventListener('load', count)
