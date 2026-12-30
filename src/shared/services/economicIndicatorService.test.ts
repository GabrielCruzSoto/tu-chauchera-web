import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { MindicadorResponse } from './economicIndicatorService'

const sampleResponse: MindicadorResponse = {
  version: '1.7.0',
  autor: 'mindicador.cl',
  fecha: '2026-01-10T00:00:00.000Z',
  uf: {
    codigo: 'uf',
    nombre: 'Unidad de fomento',
    unidad_medida: 'Pesos',
    fecha: '2026-01-10T00:00:00.000Z',
    valor: 38500.5,
  },
  dolar: {
    codigo: 'dolar',
    nombre: 'Dólar observado',
    unidad_medida: 'Pesos',
    fecha: '2026-01-10T00:00:00.000Z',
    valor: 980.25,
  },
}

describe('economicIndicatorService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.resetModules()
    localStorage.clear()
  })

  it('fetches from mindicador.cl, caches in memory and localStorage, and returns helpers', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(sampleResponse), { status: 200 }))

    const { economicIndicatorService } = await import('./economicIndicatorService')
    const data = await economicIndicatorService.getIndicators()
    expect(data).toEqual(sampleResponse)
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    // Subsequent calls hit memory cache
    expect(await economicIndicatorService.getDolarObserved()).toBe(980.25)
    expect(await economicIndicatorService.getUfObserved()).toBe(38500.5)
    expect(fetchSpy).toHaveBeenCalledTimes(1)
  })

  it('reads valid fresh cache from localStorage without calling fetch', async () => {
    localStorage.setItem(
      'tc_mindicador_cache',
      JSON.stringify({ timestamp: Date.now(), data: sampleResponse }),
    )
    const fetchSpy = vi.spyOn(globalThis, 'fetch')

    const { economicIndicatorService } = await import('./economicIndicatorService')
    const data = await economicIndicatorService.getIndicators()
    expect(data).toEqual(sampleResponse)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('falls back to stale localStorage cache when fetch fails and handles missing storage gracefully', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
    localStorage.setItem(
      'tc_mindicador_cache',
      JSON.stringify({ timestamp: 0, data: sampleResponse }),
    )
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('error', { status: 503, statusText: 'Service Unavailable' }),
    )

    const { economicIndicatorService } = await import('./economicIndicatorService')
    const data = await economicIndicatorService.getIndicators()
    expect(data).toEqual(sampleResponse)
    expect(warnSpy).toHaveBeenCalled()
  })

  it('returns stale memoryCache when TTL expires and fetch fails', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-10T00:00:00Z'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(sampleResponse), { status: 200 }))
      .mockRejectedValueOnce(new Error('offline'))

    const { economicIndicatorService } = await import('./economicIndicatorService')
    expect(await economicIndicatorService.getIndicators()).toEqual(sampleResponse)

    // Advance past 2-hour TTL
    vi.advanceTimersByTime(1000 * 60 * 60 * 3)
    expect(await economicIndicatorService.getIndicators()).toEqual(sampleResponse)
    expect(fetchSpy).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('returns null and null helpers when fetch fails with no cache and ignores storage errors', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage full')
    })
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('network down'))

    const { economicIndicatorService } = await import('./economicIndicatorService')
    expect(await economicIndicatorService.getIndicators()).toBeNull()
    expect(await economicIndicatorService.getDolarObserved()).toBeNull()
    expect(await economicIndicatorService.getUfObserved()).toBeNull()
  })

  it('ignores localStorage.setItem error after a successful fetch', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded')
    })
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(sampleResponse), { status: 200 }),
    )

    const { economicIndicatorService } = await import('./economicIndicatorService')
    expect(await economicIndicatorService.getIndicators()).toEqual(sampleResponse)
  })
})
