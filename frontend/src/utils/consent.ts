/**
 * The visitor's cookie choice, and the Google tags that depend on it.
 * Nothing is requested from Google until the visitor accepts.
 */
import { ref } from 'vue'

const CONSENT_KEY = 'cookie_consent'
const ADS_TAG = 'AW-17926565438'
const GA4_PROPERTY = 'G-RJ6HKT1DMF'
const ADSENSE_CLIENT = 'ca-pub-7154517961345659'
const GOOGLE_COOKIES = /^(_ga|_gid|_gcl|FPAU|__gads|__gpi|__eoi)/

export const bannerOpen = ref(false)

let tagsLoaded = false

function loadScript(src: string, crossOrigin: string | null = null) {
  const script = document.createElement('script')
  script.async = true
  script.crossOrigin = crossOrigin
  script.src = src
  document.head.append(script)
}

function loadGoogleTags() {
  if (tagsLoaded) return
  tagsLoaded = true

  const dataLayer = ((window as any).dataLayer ||= [])
  // gtag.js reads `arguments` objects and ignores plain arrays.
  function gtag(..._args: unknown[]) {
    dataLayer.push(arguments)
  }
  gtag('js', new Date())
  // The Ads tag carries the GA4 property too, and GA4 reports every history
  // change itself. Sending page_view from the router would count each one twice.
  gtag('config', ADS_TAG)
  loadScript(`https://www.googletagmanager.com/gtag/js?id=${ADS_TAG}`)
  loadScript(
    `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`,
    'anonymous',
  )
}

function removeGoogleStorage() {
  // A cookie is only deleted when the domain matches the one it was set on.
  const labels = location.hostname.split('.')
  const domains = ['', ...labels.map((_, i) => `;domain=${labels.slice(i).join('.')}`)]
  for (const cookie of document.cookie.split(';')) {
    const name = cookie.split('=')[0].trim()
    if (!GOOGLE_COOKIES.test(name)) continue
    for (const domain of domains) {
      document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/${domain}`
    }
  }
  localStorage.removeItem('_gcl_ls')
}

export function initConsent() {
  const choice = localStorage.getItem(CONSENT_KEY)
  if (choice === 'accepted') {
    loadGoogleTags()
    return
  }
  removeGoogleStorage()
  bannerOpen.value = !choice
}

export function acceptCookies() {
  localStorage.setItem(CONSENT_KEY, 'accepted')
  bannerOpen.value = false
  loadGoogleTags()
}

export function rejectCookies() {
  localStorage.setItem(CONSENT_KEY, 'rejected')
  bannerOpen.value = false
  ;(window as any)[`ga-disable-${GA4_PROPERTY}`] = true
  removeGoogleStorage()
  // A tag that is already running cannot be unloaded, so start a page without it.
  if (tagsLoaded) location.reload()
}
