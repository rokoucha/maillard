import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./env', () => ({
  NEXT_PHASE: 'phase-production-build',
  SCRAPBOX_BASE_URL: 'https://scrapbox.io/',
  SCRAPBOX_PERSONAL_ACCESS_TOKEN: 'pat_test-token',
  SCRAPBOX_PROJECT: 'project',
  SCRAPBOX_PROXY_URL: undefined,
}))

type Cosense = typeof import('./cosense')
let cosense: Cosense

beforeEach(async () => {
  vi.resetModules()
  cosense = await import('./cosense')
  vi.stubGlobal('fetch', vi.fn())
})

const makeResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json',
    },
  })

const makePage = () => ({
  id: 'page-1',
  title: 'Test Page',
  image: null,
  descriptions: [],
  users: [],
  lastUpdateUser: { id: 'u-1' },
  pin: 0,
  views: 0,
  linked: 0,
  created: 1700000000,
  updated: 1700000001,
  accessed: 1700000002,
  snapshotCreated: null,
  pageRank: 0,
  lastAccessed: null,
  persistent: true,
  lines: [],
  links: [],
  icons: [],
  files: [],
  infoboxDefinition: [],
  infoboxResult: [],
  infoboxDisableLinks: [],
})

describe('links1hop', () => {
  it('pagination.nextIdがある間links1hopを取得する', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        makeResponse({
          links1hop: [
            {
              id: 'page-1',
              title: 'Page One',
              titleLc: 'page_one',
              image: null,
              descriptions: [],
              linksLc: ['collect'],
              linked: 1,
              pageRank: 1,
              infoboxDisableLinks: [],
              created: 1700000000,
              updated: 1700000001,
              accessed: 1700000002,
            },
          ],
          pagination: {
            perPage: 1000,
            total: 2,
            hasNext: true,
            nextId: 'page-2',
          },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          links1hop: [
            {
              id: 'page-2',
              title: 'Page Two',
              titleLc: 'page_two',
              image: null,
              descriptions: [],
              linksLc: ['collect'],
              linked: 1,
              pageRank: 1,
              infoboxDisableLinks: [],
              created: 1700000000,
              updated: 1700000001,
              accessed: 1700000002,
            },
          ],
          pagination: {
            perPage: 1000,
            total: 2,
            hasNext: false,
            nextId: null,
          },
        }),
      )

    const result = await cosense.links1hop('Collect Page')

    expect(result.map((p) => p.title)).toEqual(['Page One', 'Page Two'])
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      new URL(
        'https://scrapbox.io/api/pages/v2/project/Collect Page/links1hop?perPage=1000',
      ),
      expect.anything(),
    )
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      new URL(
        'https://scrapbox.io/api/pages/v2/project/Collect Page/links1hop?perPage=1000&nextId=page-2',
      ),
      expect.anything(),
    )
    expect(fetch).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      expect.objectContaining({
        headers: expect.objectContaining({
          'x-personal-access-token': 'pat_test-token',
        }),
      }),
    )
  })
})

describe('links2hop', () => {
  const hop = (id: string, title: string) => ({
    id,
    title,
    titleLc: title.toLowerCase().replaceAll(' ', '_'),
    image: null,
    descriptions: [],
    linksLc: ['collect'],
    linked: 1,
    pageRank: 1,
    created: 1700000000,
    updated: 1700000001,
    accessed: 1700000002,
  })

  it('先頭100件のみを1回で取得する(次ページは取得しない)', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      makeResponse({
        links2hop: [hop('page-1', 'Page One'), hop('page-2', 'Page Two')],
        pagination: {
          perPage: 100,
          total: 200,
          hasNext: true,
          nextId: 'page-3',
        },
      }),
    )

    const result = await cosense.links2hop('Collect Page')

    expect(result.map((p) => p.title)).toEqual(['Page One', 'Page Two'])
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch).toHaveBeenCalledWith(
      new URL(
        'https://scrapbox.io/api/pages/v2/project/Collect Page/links2hop?perPage=100',
      ),
      expect.anything(),
    )
  })

  it('Too many requestsのときバックオフしてリトライする', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        makeResponse({
          name: 'TooManyRequestsError',
          message: 'Too many requests. Please try again later.',
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          links2hop: [hop('page-1', 'Page One')],
          pagination: {
            perPage: 1000,
            total: 1,
            hasNext: false,
            nextId: null,
          },
        }),
      )

    const result = await cosense.links2hop('Collect Page')

    expect(result.map((p) => p.title)).toEqual(['Page One'])
    expect(fetch).toHaveBeenCalledTimes(2)
    // リトライ時はsignal付きで再送信する (force-cacheは維持し静的生成を壊さない)
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      expect.objectContaining({
        cache: 'force-cache',
        signal: expect.any(AbortSignal),
      }),
    )
  }, 10000)
})

describe('page', () => {
  it('v2エンドポイントからページを取得する', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(makeResponse(makePage()))

    const result = await cosense.page('Test Page')

    expect(result?.title).toBe('Test Page')
    expect(fetch).toHaveBeenCalledWith(
      new URL('https://scrapbox.io/api/pages/v2/project/Test Page'),
      expect.anything(),
    )
  })

  it('404のときnullを返す', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 404 }))

    expect(await cosense.page('Missing')).toBeNull()
  })

  it('ビルド時は同一タイトルの取得をメモ化する', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(makeResponse(makePage()))
      .mockResolvedValueOnce(makeResponse(makePage()))

    expect((await cosense.page('Test Page'))?.title).toBe('Test Page')
    expect((await cosense.page('Test Page'))?.title).toBe('Test Page')
    expect(fetch).toHaveBeenCalledTimes(1)

    await cosense.page('Another Page')
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('429のクールダウン中はキュー待ちのリクエストも送信を止める', async () => {
    const startedAt = Date.now()
    const fetchedAt = new Map<string, number[]>()
    let first = true
    vi.mocked(fetch).mockImplementation(async (input) => {
      const url = String(input)
      fetchedAt.set(url, [
        ...(fetchedAt.get(url) ?? []),
        Date.now() - startedAt,
      ])
      if (first) {
        first = false
        return makeResponse({
          message: 'Too many requests. Please try again later.',
        })
      }
      return makeResponse(makePage())
    })

    await Promise.all([
      cosense.page('Test Page'),
      cosense.page('Page B'),
      cosense.page('Page C'),
    ])

    // スロット待ちだったPage Cは、クールダウン明けまで送信されない
    const pageCUrl = [...fetchedAt.keys()].find((u) =>
      decodeURIComponent(u).includes('Page C'),
    )
    expect(pageCUrl).toBeDefined()
    expect(
      Math.min(...(fetchedAt.get(pageCUrl!) ?? [])),
    ).toBeGreaterThanOrEqual(900)
    expect(fetch).toHaveBeenCalledTimes(4)
  }, 10000)

  it('fetchがrejectしてもスロットを返し、以降の取得ができる', async () => {
    vi.mocked(fetch)
      .mockRejectedValueOnce(new Error('network error'))
      .mockRejectedValueOnce(new Error('network error'))
      .mockResolvedValueOnce(makeResponse(makePage()))

    await expect(cosense.page('Page A')).rejects.toThrow('network error')
    await expect(cosense.page('Page B')).rejects.toThrow('network error')
    expect((await cosense.page('Test Page'))?.title).toBe('Test Page')
  }, 10000)
})

describe('headInternalImage', () => {
  it('429のときバックオフしてリトライする', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(
        new Response(null, {
          headers: { 'Content-Type': 'image/png' },
          status: 200,
        }),
      )

    const res = await cosense.headInternalImage(
      'https://scrapbox.io/api/pages/project/Test Page/icon',
    )

    expect(res.status).toBe(200)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      expect.objectContaining({
        cache: 'force-cache',
        method: 'HEAD',
        signal: expect.any(AbortSignal),
      }),
    )
  }, 10000)
})
