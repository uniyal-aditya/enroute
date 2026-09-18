/**
 * overflowGuard.js — dev-only runtime layout guard.
 *
 * Polls the current view for horizontal overflow (the #1 mobile-layout
 * regression for a driver-first UI) and console.warns when it appears,
 * listing the widest offending elements so the culprit is obvious.
 *
 * - Dev only: no-ops when import.meta.env.DEV is false. Never ships to prod.
 * - Rect-based: catches overflow that scrollWidth misses (fixed/absolute
 *   elements poking past the viewport edge).
 * - Deduped: one warning per route per overflow signature — no spam while
 *   the user scrolls; warns again if the offender set changes.
 * - Opt-out: add `data-overflow-ignore` to an element (or an ancestor) that
 *   intentionally extends past the viewport (e.g. decorative gradients).
 *
 * Usage — call once from main.jsx:
 *   import { installOverflowGuard } from './utils/overflowGuard'
 *   installOverflowGuard()
 */

const CHECK_MS = 1200

let installed = false
let timer = null
let cleanup = null

function isIgnored(el) {
  for (let node = el; node && node !== document.body; node = node.parentElement) {
    if (node.hasAttribute && node.hasAttribute('data-overflow-ignore')) return true
  }
  return false
}

function describe(el) {
  let cls = typeof el.className === 'string' ? el.className : el.className?.baseVal || ''
  cls = cls.replace(/\s+/g, ' ').trim().split(' ').filter((c) => !/^(hover|focus|active|disabled|group)/.test(c)).slice(0, 5).join('.')
  return `<${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}>`
}

/** Find elements extending past the visual viewport (left or right). */
export function findOverflows() {
  const vw = window.innerWidth
  const docW = document.documentElement.scrollWidth
  const offenders = []

  document.body.querySelectorAll('*').forEach((el) => {
    if (isIgnored(el)) return
    const r = el.getBoundingClientRect()
    if (r.width > 0 && (r.right > vw + 1 || r.left < -1)) {
      offenders.push({ el, right: Math.round(r.right), left: Math.round(r.left) })
    }
  })

  // Most interesting offenders = the ones poking out furthest to the right.
  offenders.sort((a, b) => b.right - a.right)

  return {
    vw,
    docW,
    overflows: docW > vw + 1,
    offenders,
    // Signature = top few offenders' right edges; change in set → re-warn.
    signature: offenders.slice(0, 4).map((o) => `${describe(o.el)}@${o.right}`).join('|'),
  }
}

export function installOverflowGuard() {
  if (installed || typeof window === 'undefined' || !import.meta.env?.DEV) return
  installed = true

  let lastSignature = ''
  let lastPath = ''

  const check = () => {
    const path = window.location?.pathname || ''
    const { vw, docW, overflows, offenders, signature } = findOverflows()
    const pathChanged = path !== lastPath
    lastPath = path

    if (!overflows && offenders.length === 0) {
      // View became clean — allow a fresh warning if it breaks again later.
      if (pathChanged) lastSignature = ''
      return
    }
    if (signature === lastSignature && !pathChanged) return
    lastSignature = signature

    const style = 'background:#7f1d1d;color:#fecaca;padding:1px 6px;border-radius:4px;font-weight:700'
    console.groupCollapsed(
      `%cOVERFLOW%c ${path || '/'} — doc ${docW}px vs viewport ${vw}px${offenders.length ? '' : ' (scrollWidth only)'}`,
      style,
      ''
    )
    console.warn(
      `${offenders.length || 'some'} element(s) extend horizontally past the viewport. ` +
        'Widest offenders (right edge px → element):'
    )
    offenders.slice(0, 6).forEach((o) => console.warn(`@R${o.right}`, describe(o.el), o.el))
    console.groupEnd()
  }

  timer = setInterval(check, CHECK_MS)
  cleanup = () => {
    clearInterval(timer)
    timer = null
  }
}

export function uninstallOverflowGuard() {
  if (cleanup) cleanup()
  installed = false
}
