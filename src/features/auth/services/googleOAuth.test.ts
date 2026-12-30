import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  fetchGoogleUserProfile,
  loadGoogleIdentityScript,
  requestGoogleAccessToken,
  type TokenResponse,
} from './googleOAuth'

describe('googleOAuth', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    delete window.google
    document.getElementById('google-gis-script')?.remove()
  })

  describe('loadGoogleIdentityScript', () => {
    it('resolves immediately when window.google.accounts.oauth2 is already present', async () => {
      window.google = {
        accounts: {
          oauth2: {
            initTokenClient: vi.fn(),
          },
        },
      }
      await expect(loadGoogleIdentityScript()).resolves.toBeUndefined()
    })

    it('reuses existing script tag and resolves on load or rejects on error', async () => {
      const existing = document.createElement('script')
      existing.id = 'google-gis-script'
      document.head.appendChild(existing)

      const loadPromise = loadGoogleIdentityScript()
      existing.dispatchEvent(new Event('load'))
      await expect(loadPromise).resolves.toBeUndefined()

      const errPromise = loadGoogleIdentityScript()
      existing.dispatchEvent(new Event('error'))
      await expect(errPromise).rejects.toThrow('No se pudo cargar Google Identity Services.')
    })

    it('injects a new GIS script tag and resolves on onload / rejects on onerror', async () => {
      const loadPromise = loadGoogleIdentityScript()
      const script = document.getElementById('google-gis-script') as HTMLScriptElement
      expect(script).not.toBeNull()
      expect(script.src).toBe('https://accounts.google.com/gsi/client')
      expect(script.async).toBe(true)
      expect(script.defer).toBe(true)
      script.onload?.(new Event('load'))
      await expect(loadPromise).resolves.toBeUndefined()

      script.remove()
      const errPromise = loadGoogleIdentityScript()
      const script2 = document.getElementById('google-gis-script') as HTMLScriptElement
      script2.onerror?.(new Event('error'))
      await expect(errPromise).rejects.toThrow('No se pudo cargar Google Identity Services.')
    })
  })

  describe('requestGoogleAccessToken', () => {
    it('throws if GIS script finishes loading without initializing window.google.accounts.oauth2', async () => {
      const existing = document.createElement('script')
      existing.id = 'google-gis-script'
      document.head.appendChild(existing)

      const promise = requestGoogleAccessToken('client-id')
      existing.dispatchEvent(new Event('load'))
      await expect(promise).rejects.toThrow('Google Identity Services script failed to initialize')
    })

    it('resolves with access_token on successful callback', async () => {
      const requestAccessToken = vi.fn()
      window.google = {
        accounts: {
          oauth2: {
            initTokenClient: config => {
              requestAccessToken.mockImplementation(() => {
                config.callback({
                  access_token: 'tok-abc',
                  expires_in: 3600,
                  scope: 'openid',
                  token_type: 'Bearer',
                })
              })
              return { requestAccessToken }
            },
          },
        },
      }

      const token = await requestGoogleAccessToken('client-id')
      expect(token).toBe('tok-abc')
      expect(requestAccessToken).toHaveBeenCalledWith({ prompt: 'select_account' })
    })

    it('rejects with error_description or error when callback returns error', async () => {
      let capturedCallback: ((res: TokenResponse) => void) | undefined
      window.google = {
        accounts: {
          oauth2: {
            initTokenClient: config => {
              capturedCallback = config.callback
              return {
                requestAccessToken: () => {
                  capturedCallback?.({
                    access_token: '',
                    expires_in: 0,
                    scope: '',
                    token_type: '',
                    error: 'access_denied',
                    error_description: 'User cancelled',
                  })
                },
              }
            },
          },
        },
      }
      await expect(requestGoogleAccessToken('client-id')).rejects.toThrow('User cancelled')

      window.google.accounts.oauth2.initTokenClient = config => ({
        requestAccessToken: () => {
          config.callback({
            access_token: '',
            expires_in: 0,
            scope: '',
            token_type: '',
            error: 'popup_closed',
          })
        },
      })
      await expect(requestGoogleAccessToken('client-id')).rejects.toThrow('popup_closed')
    })

    it('rejects when error_callback is triggered', async () => {
      window.google = {
        accounts: {
          oauth2: {
            initTokenClient: config => ({
              requestAccessToken: () => {
                config.error_callback?.(new Error('popup blocked'))
              },
            }),
          },
        },
      }
      await expect(requestGoogleAccessToken('client-id')).rejects.toThrow('popup blocked')
    })
  })

  describe('fetchGoogleUserProfile', () => {
    it('returns mapped GoogleUser profile on ok response', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            sub: 'sub-1',
            email: 'a@b.com',
            name: 'Alice',
            picture: 'https://example.com/pic.png',
          }),
          { status: 200 },
        ),
      )

      const user = await fetchGoogleUserProfile('tok-abc')
      expect(user).toEqual({
        sub: 'sub-1',
        email: 'a@b.com',
        name: 'Alice',
        picture: 'https://example.com/pic.png',
      })
    })

    it('throws when response is not ok', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('nope', { status: 401 }))
      await expect(fetchGoogleUserProfile('bad-tok')).rejects.toThrow(
        'Failed to fetch user profile: 401',
      )
    })
  })
})
