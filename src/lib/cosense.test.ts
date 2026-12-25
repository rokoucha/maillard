import { beforeEach, describe, expect, it, vi } from 'vitest'
import { links1hop, links2hop, page } from './cosense'

vi.mock('./env', () => ({
  SCRAPBOX_BASE_URL: 'https://scrapbox.io/',
  SCRAPBOX_PERSONAL_ACCESS_TOKEN: 'pat_test-token',
  SCRAPBOX_PROJECT: 'project',
  SCRAPBOX_PROXY_URL: undefined,
}))

const makeResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    headers: {
      'Content-Type': 'application/json',
    },
  })

describe('links1hop', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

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

    const result = await links1hop('Collect Page')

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
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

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

  it('pagination.nextIdがある間links2hopを取得する', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        makeResponse({
          links2hop: [hop('page-1', 'Page One')],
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
          links2hop: [hop('page-2', 'Page Two')],
          pagination: {
            perPage: 1000,
            total: 2,
            hasNext: false,
            nextId: null,
          },
        }),
      )

    const result = await links2hop('Collect Page')

    expect(result.map((p) => p.title)).toEqual(['Page One', 'Page Two'])
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      new URL(
        'https://scrapbox.io/api/pages/v2/project/Collect Page/links2hop?perPage=1000&nextId=page-2',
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

    const result = await links2hop('Collect Page')

    expect(result.map((p) => p.title)).toEqual(['Page One'])
    expect(fetch).toHaveBeenCalledTimes(2)
  }, 10000)
})

describe('page', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  it('v2エンドポイントからページを取得する', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      makeResponse({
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
      }),
    )

    const result = await page('Test Page')

    expect(result?.title).toBe('Test Page')
    expect(fetch).toHaveBeenCalledWith(
      new URL('https://scrapbox.io/api/pages/v2/project/Test Page'),
      expect.anything(),
    )
  })

  it('404のときnullを返す', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 404 }))

    expect(await page('Missing')).toBeNull()
  })
})
