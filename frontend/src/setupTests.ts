import { TextDecoder, TextEncoder } from 'util'

import '@testing-library/jest-dom'

if (typeof globalThis.TextEncoder === 'undefined') {
  Object.defineProperty(globalThis, 'TextEncoder', {
    value: TextEncoder,
  })
}

if (typeof globalThis.TextDecoder === 'undefined') {
  Object.defineProperty(globalThis, 'TextDecoder', {
    value: TextDecoder,
  })
}

class MockWebSocket {
  public static readonly CONNECTING = 0
  public static readonly OPEN = 1
  public static readonly CLOSING = 2
  public static readonly CLOSED = 3

  public readyState = MockWebSocket.CLOSED
  public onopen: (() => void) | null = null
  public onmessage: ((event: MessageEvent<string>) => void) | null = null
  public onclose: (() => void) | null = null
  public onerror: (() => void) | null = null

  public send(): void {
    // No-op in jsdom tests
  }

  public close(): void {
    this.readyState = MockWebSocket.CLOSED
  }
}

Object.defineProperty(globalThis, 'WebSocket', {
  writable: true,
  value: MockWebSocket,
})

Object.defineProperty(globalThis, 'fetch', {
  writable: true,
  value: () => Promise.reject(new Error('Offline in jsdom test')),
})