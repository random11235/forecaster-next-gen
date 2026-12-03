// PROTOTYPE, throwaway (#435). The floating bar: ← → cycle the variants, the menu picks a scenario. Both live in the
// URL, so a variant is shareable and survives a reload.

const VARIANTS = { A: 'Its own section', B: 'One answer', C: 'Setups compared' }
const RENDER = { A: variantA, B: variantB, C: variantC }
const params = new URLSearchParams(location.search)
let variant = VARIANTS[params.get('variant')] ? params.get('variant') : 'A'
let scenario = SCENARIOS[params.get('scenario')] ? params.get('scenario') : 'three'
let picked = params.get('setup')

function go(v, s) {
  variant = v
  if (s && s !== scenario) {
    scenario = s
    picked = null
  }
  const p = new URLSearchParams(location.search)
  p.set('variant', variant)
  p.set('scenario', scenario)
  if (picked) p.set('setup', picked)
  else p.delete('setup')
  history.replaceState(null, '', '?' + p)
  const ctx = { ...makeContext(scenario), picked }
  document.getElementById('proto').innerHTML = RENDER[variant](ctx)
  document.getElementById('switcher').innerHTML =
    `<button onclick="cycle(-1)" aria-label="Previous variant">←</button><b>${variant} (${VARIANTS[variant]})</b><button onclick="cycle(1)" aria-label="Next variant">→</button>` +
    `<select onchange="go(variant, this.value)">${Object.entries(SCENARIOS)
      .map(([k, sc]) => `<option value="${k}"${k === scenario ? ' selected' : ''}>${sc.name}</option>`)
      .join('')}</select>`
}

function cycle(d) {
  const ks = Object.keys(VARIANTS)
  go(ks[(ks.indexOf(variant) + d + ks.length) % ks.length])
}

function pickSetup(id) {
  picked = id
  go(variant)
}

document.addEventListener('keydown', (e) => {
  if (e.target.closest('input, textarea, select, [contenteditable]')) return
  if (e.key === 'ArrowLeft') cycle(-1)
  if (e.key === 'ArrowRight') cycle(1)
})

go(variant)
