// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createApp, type App } from 'vue'
import { retryDelay, useWebSocket } from './useWebSocket'

class FakeSocket {
  static all: FakeSocket[] = []
  onopen: any
  onmessage: any
  onclose: any
  constructor() {
    FakeSocket.all.push(this)
  }
  close() {
    this.onclose?.()
  }
  open() {
    this.onopen()
    this.push()
  }
  push() {
    this.onmessage({ data: '{}' })
  }
}
const sockets = FakeSocket.all
const latest = () => sockets[sockets.length - 1]
let app: App

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(1) // longest jitter
  vi.stubGlobal('WebSocket', FakeSocket)
  sockets.length = 0
  app = createApp({ setup: () => (useWebSocket('ws://test'), () => null) })
  app.mount(document.createElement('div'))
})

afterEach(() => {
  app.unmount()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('the retry delay doubles up to 30 s and never drops below half', () => {
  expect([0, 1, 2, 3, 4, 5, 50].map(retryDelay)).toEqual([1000, 2000, 4000, 8000, 16000, 30000, 30000])
  vi.mocked(Math.random).mockReturnValue(0)
  expect(retryDelay(50)).toBe(15000)
})

test('keeps retrying for as long as the server is down, and starts over once it is back', () => {
  for (let i = 0; i < 20; i++) {
    latest().close()
    vi.advanceTimersToNextTimer()
    expect(sockets).toHaveLength(i + 2)
  }
  latest().open()
  latest().close()
  vi.advanceTimersByTime(1000)
  expect(sockets).toHaveLength(22)
})

test('reconnects at once when the network returns or the tab is shown again', () => {
  for (let i = 0; i < 6; i++) {
    latest().close()
    vi.advanceTimersToNextTimer()
  }
  latest().close()
  window.dispatchEvent(new Event('online'))
  expect(sockets).toHaveLength(8)

  latest().close()
  document.dispatchEvent(new Event('visibilitychange'))
  expect(sockets).toHaveLength(9)

  latest().open()
  document.dispatchEvent(new Event('visibilitychange'))
  expect(sockets).toHaveLength(9) // healthy, left alone
})

test('replaces a silent socket, waiting longer each time until the server pushes again', () => {
  latest().open()
  for (const seconds of [45, 90, 180, 300, 300]) {
    const before = sockets.length
    vi.advanceTimersByTime(seconds * 1000 - 1)
    expect(sockets).toHaveLength(before)
    vi.advanceTimersByTime(1)
    expect(sockets).toHaveLength(before + 1)
    latest().open()
  }
  latest().push()
  const before = sockets.length
  vi.advanceTimersByTime(45_000)
  expect(sockets).toHaveLength(before + 1)
})
