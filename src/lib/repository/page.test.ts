import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GetPage, LinksHop } from '../../schema/cosense'
import * as cosense from '../cosense'
import * as domainPage from '../domain/page'
import { findByTitle, findSummaryByTitle } from './page'

vi.mock('../cosense', () => ({
  links1hop: vi.fn(),
  links2hop: vi.fn(),
  page: vi.fn(),
}))

vi.mock('../domain/page', () => ({
  parseDescription: vi.fn(),
  parseLines: vi.fn(),
}))

const mockLinksHop = (overrides: Partial<LinksHop> = {}): LinksHop => ({
  id: 'hop-1',
  title: 'Related Page',
  titleLc: 'related page',
  image: null,
  descriptions: ['related desc'],
  linksLc: ['some link'],
  linked: 1,
  pageRank: 0,
  infoboxDisableLinks: [],
  created: 1700000000,
  updated: 1700000001,
  accessed: 1700000002,
  ...overrides,
})

const mockGetPage = (overrides: Partial<GetPage> = {}): GetPage => ({
  id: 'page-1',
  title: 'Test Page',
  image: null,
  descriptions: ['This is a test page'],
  users: [{ id: 'u-1' }],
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
  lines: [
    {
      id: 'l-1',
      text: 'Test Page',
      userId: 'u-1',
      created: 1700000000,
      updated: 1700000001,
    },
    {
      id: 'l-2',
      text: 'body text',
      userId: 'u-1',
      created: 1700000000,
      updated: 1700000001,
    },
  ],
  links: ['Other Page', 'Another Page'],
  icons: [],
  files: [],
  infoboxDefinition: [],
  infoboxResult: [],
  infoboxDisableLinks: [],
  ...overrides,
})

describe('findSummaryByTitle', () => {
  beforeEach(() => {
    vi.mocked(cosense.page).mockReset()
  })

  it('ページが存在しない場合はnullを返す', async () => {
    vi.mocked(cosense.page).mockResolvedValue(null)

    const result = await findSummaryByTitle('Test Page')

    expect(result).toBeNull()
    expect(cosense.page).toHaveBeenCalledOnce()
    expect(cosense.page).toHaveBeenCalledWith('Test Page')
  })

  it('cosense.pageを1回だけ呼ぶ', async () => {
    vi.mocked(cosense.page).mockResolvedValue(mockGetPage())

    await findSummaryByTitle('Test Page')

    expect(cosense.page).toHaveBeenCalledOnce()
  })

  it('parseLinesを呼ばない', async () => {
    vi.mocked(cosense.page).mockResolvedValue(mockGetPage())

    await findSummaryByTitle('Test Page')

    expect(domainPage.parseLines).not.toHaveBeenCalled()
  })

  it('ページのメタデータが正しくマッピングされる', async () => {
    vi.mocked(cosense.page).mockResolvedValue(
      mockGetPage({
        id: 'page-xyz',
        title: 'My Page',
        links: ['Link A', 'Link B'],
        created: 1700000000,
        updated: 1700001000,
      }),
    )

    const result = await findSummaryByTitle('My Page')

    expect(result).not.toBeNull()
    expect(result!.id).toBe('page-xyz')
    expect(result!.title).toBe('My Page')
    expect(result!.links).toEqual(['Link A', 'Link B'])
    expect(result!.created).toEqual(new Date(1700000000 * 1000))
    expect(result!.updated).toEqual(new Date(1700001000 * 1000))
  })

  it('Gyazo画像URLの末尾の/rawを除去する', async () => {
    vi.mocked(cosense.page).mockResolvedValue(
      mockGetPage({ image: 'https://i.gyazo.com/abc123/raw' }),
    )

    const result = await findSummaryByTitle('Test Page')

    expect(result!.image).toBe('https://i.gyazo.com/abc123')
  })

  it('Gyazo以外の画像URLはそのまま返す', async () => {
    vi.mocked(cosense.page).mockResolvedValue(
      mockGetPage({ image: 'https://example.com/image.png' }),
    )

    const result = await findSummaryByTitle('Test Page')

    expect(result!.image).toBe('https://example.com/image.png')
  })
})

describe('findByTitle', () => {
  beforeEach(() => {
    vi.mocked(cosense.page).mockReset()
    vi.mocked(cosense.links1hop).mockReset()
    vi.mocked(cosense.links2hop).mockReset()
    vi.mocked(cosense.links1hop).mockResolvedValue([])
    vi.mocked(cosense.links2hop).mockResolvedValue([])
  })

  it('ページが存在しない場合はnullを返す', async () => {
    vi.mocked(cosense.page).mockResolvedValue(null)

    const result = await findByTitle('Test Page')

    expect(result).toBeNull()
    expect(cosense.page).toHaveBeenCalledOnce()
    expect(cosense.links1hop).not.toHaveBeenCalled()
    expect(cosense.links2hop).not.toHaveBeenCalled()
  })

  it('関連ページをlinks1hop/links2hopから個別取得する', async () => {
    vi.mocked(cosense.page).mockResolvedValue(mockGetPage())

    await findByTitle('Test Page')

    expect(cosense.page).toHaveBeenCalledOnce()
    expect(cosense.links1hop).toHaveBeenCalledWith('Test Page')
    expect(cosense.links2hop).toHaveBeenCalledWith('Test Page')
  })

  it('links1hopからdirect related pagesを構築する', async () => {
    vi.mocked(cosense.page).mockResolvedValue(mockGetPage())
    vi.mocked(cosense.links1hop).mockResolvedValue([
      mockLinksHop({
        id: 'hop-1',
        title: 'Direct Page',
        titleLc: 'direct page',
        image: null,
        descriptions: ['direct desc'],
        linksLc: ['test page'],
        created: 1700000100,
        updated: 1700000200,
      }),
    ])

    const result = await findByTitle('Test Page')

    expect(result!.relatedPages.direct).toHaveLength(1)
    expect(result!.relatedPages.direct[0].id).toBe('hop-1')
    expect(result!.relatedPages.direct[0].title).toBe('Direct Page')
    expect(result!.relatedPages.direct[0].created).toEqual(
      new Date(1700000100 * 1000),
    )
    expect(result!.relatedPages.direct[0].updated).toEqual(
      new Date(1700000200 * 1000),
    )
  })

  it('links2hopからindirect related pagesを構築する', async () => {
    vi.mocked(cosense.page).mockResolvedValue(mockGetPage())
    vi.mocked(cosense.links2hop).mockResolvedValue([
      mockLinksHop({
        id: 'hop-2',
        title: 'Indirect Page',
        titleLc: 'indirect page',
        linksLc: ['direct page'],
      }),
    ])

    const result = await findByTitle('Test Page')

    expect(result!.relatedPages.indirect).toHaveLength(1)
    expect(result!.relatedPages.indirect[0].id).toBe('hop-2')
    expect(result!.relatedPages.indirect[0].title).toBe('Indirect Page')
  })

  it('linksLcをそのまま返す(解決はusecase層で行う)', async () => {
    vi.mocked(cosense.page).mockResolvedValue(mockGetPage())
    vi.mocked(cosense.links1hop).mockResolvedValue([
      mockLinksHop({
        linksLc: ['direct page', 'test page', 'unknown page'],
      }),
    ])

    const result = await findByTitle('Test Page')

    expect(result!.relatedPages.direct[0].links).toEqual([
      'direct page',
      'test page',
      'unknown page',
    ])
  })

  it('Gyazo画像URLの/rawを除去する', async () => {
    vi.mocked(cosense.page).mockResolvedValue(mockGetPage())
    vi.mocked(cosense.links1hop).mockResolvedValue([
      mockLinksHop({ image: 'https://i.gyazo.com/abc/raw' }),
    ])

    const result = await findByTitle('Test Page')

    expect(result!.relatedPages.direct[0].image).toBe('https://i.gyazo.com/abc')
  })
})
