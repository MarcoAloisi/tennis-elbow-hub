// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'

// The module remembers whether the tags are loaded, so every page load is a fresh import.
async function loadPage() {
  vi.resetModules()
  document.head.innerHTML = ''
  return await import('./consent')
}
const requested = () => [...document.head.querySelectorAll('script')].map((s) => new URL(s.src).host)
const reload = vi.fn()

beforeEach(() => {
  // Newer Node versions define a localStorage of their own, which hides the one from jsdom.
  vi.stubGlobal('localStorage', (globalThis as any).jsdom.window.localStorage)
  localStorage.clear()
  reload.mockClear()
  vi.stubGlobal('location', { hostname: 'localhost', reload })
})

test('requests nothing from Google until the visitor accepts, then loads the tags once', async () => {
  const page = await loadPage()
  page.initConsent()
  expect(page.bannerOpen.value).toBe(true)
  expect(requested()).toEqual([])

  page.acceptCookies()
  page.acceptCookies()
  expect(page.bannerOpen.value).toBe(false)
  expect(requested()).toEqual(['www.googletagmanager.com', 'pagead2.googlesyndication.com'])

  const nextVisit = await loadPage()
  nextVisit.initConsent()
  expect(nextVisit.bannerOpen.value).toBe(false)
  expect(requested()).toHaveLength(2)
})

test('"Essential only" loads nothing, now or on the next visit, and clears old Google storage', async () => {
  document.cookie = '_ga=1;path=/'
  document.cookie = '_gcl_au=1;path=/'
  document.cookie = 'other=1;path=/'
  localStorage.setItem('_gcl_ls', '1')

  const page = await loadPage()
  page.rejectCookies()
  expect(document.cookie).toBe('other=1')
  expect(localStorage.getItem('_gcl_ls')).toBeNull()
  expect(reload).not.toHaveBeenCalled()

  const nextVisit = await loadPage()
  nextVisit.initConsent()
  expect(nextVisit.bannerOpen.value).toBe(false)
  expect(requested()).toEqual([])
})

test('withdrawing consent stops GA4, removes its cookies and reloads without the tags', async () => {
  const page = await loadPage()
  page.acceptCookies()
  document.cookie = '_ga_RJ6HKT1DMF=1;path=/'

  page.rejectCookies()
  expect((window as any)['ga-disable-G-RJ6HKT1DMF']).toBe(true)
  expect(document.cookie).not.toContain('_ga')
  expect(reload).toHaveBeenCalledOnce()

  const reloaded = await loadPage()
  reloaded.initConsent()
  expect(requested()).toEqual([])
})
