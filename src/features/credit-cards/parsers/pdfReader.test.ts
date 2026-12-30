import { describe, it, expect, vi, beforeEach } from 'vitest'

const getDocumentMock = vi.fn()

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: getDocumentMock,
}))

describe('pdfReader', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('extracts multi-page text grouping items by Y coordinate and skipping non-text items', async () => {
    const pages = [
      {
        getTextContent: vi.fn().mockResolvedValue({
          items: [
            { str: 'LINEA', transform: [1, 0, 0, 1, 0, 100] },
            { str: 'UNO', transform: [1, 0, 0, 1, 50, 101] },
            { hasEOL: true }, // non-str item skipped
            { str: '   ', transform: [1, 0, 0, 1, 0, 80] }, // whitespace-only line skipped on next Y jump
            { str: 'LINEA DOS', transform: [1, 0, 0, 1, 0, 60] },
            { str: 'NO-Y', transform: [] }, // missing transform[5] defaults to 0
          ],
        }),
      },
      {
        getTextContent: vi.fn().mockResolvedValue({
          items: [{ str: '   ', transform: [1, 0, 0, 1, 0, 10] }], // trailing whitespace line skipped
        }),
      },
    ]

    getDocumentMock.mockReturnValue({
      promise: Promise.resolve({
        numPages: pages.length,
        getPage: vi.fn((num: number) => Promise.resolve(pages[num - 1])),
      }),
    })

    const { extractTextFromPdf } = await import('./pdfReader')
    const text = await extractTextFromPdf(new ArrayBuffer(8))

    expect(getDocumentMock).toHaveBeenCalledTimes(1)
    expect(text).toContain('LINEA UNO')
    expect(text).toContain('LINEA DOS')
    expect(text).toContain('NO-Y')

    // Re-importing when workerSrc is already configured skips reassignment
    vi.resetModules()
    await import('./pdfReader')
  })
})
