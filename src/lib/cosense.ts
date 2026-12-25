import * as v from 'valibot'
import pkg from '../../package.json' with { type: 'json' }
import {
  GetPage,
  GetPageResponse,
  Links1HopResponse,
  Links2HopResponse,
  LinksHop,
  SearchTitlePage,
  SearchTitleResponse,
} from '../schema/cosense'
import {
  SCRAPBOX_BASE_URL,
  SCRAPBOX_PERSONAL_ACCESS_TOKEN,
  SCRAPBOX_PROJECT,
  SCRAPBOX_PROXY_URL,
} from './env'
import { cosensePageTitleEscape } from './escape'
import { buildUrl, rebaseUrl } from './url'

const BASE_URL = SCRAPBOX_PROXY_URL ?? SCRAPBOX_BASE_URL

const headers = {
  ...(SCRAPBOX_PERSONAL_ACCESS_TOKEN && {
    'x-personal-access-token': SCRAPBOX_PERSONAL_ACCESS_TOKEN,
  }),
  'User-Agent': `${pkg.name}/${pkg.version}`,
} satisfies HeadersInit

export async function searchTitles(): Promise<SearchTitlePage[]> {
  const pages: SearchTitlePage[] = []
  let followingId = ''
  do {
    const url = buildUrl(
      BASE_URL,
      `api/pages/${SCRAPBOX_PROJECT}/search/titles`,
    )
    if (followingId) {
      url.searchParams.append('followingId', followingId)
    }

    const res = await fetch(url, { cache: 'force-cache', headers })

    const data = await v.parseAsync(SearchTitleResponse, await res.json())
    if ('message' in data) {
      throw new Error(data.message)
    }
    pages.push(...data.slice(followingId ? 1 : 0))

    followingId = res.headers.get('X-Following-Id') ?? ''
  } while (followingId)

  return pages
}

export async function page(title: string): Promise<GetPage | null> {
  const url = buildUrl(
    BASE_URL,
    `api/pages/v2/${SCRAPBOX_PROJECT}/${cosensePageTitleEscape(title)}`,
  )
  const res = await fetch(url, { cache: 'force-cache', headers })

  if (res.status === 404) {
    return null
  }

  const data = await v.parseAsync(GetPageResponse, await res.json())
  if ('message' in data) {
    throw new Error(data.message)
  }

  return data
}

async function linksHop(
  title: string,
  hop: 'links1hop' | 'links2hop',
): Promise<LinksHop[]> {
  const pages: LinksHop[] = []
  let nextId: string | null = null

  do {
    const url = buildUrl(
      BASE_URL,
      `api/pages/v2/${SCRAPBOX_PROJECT}/${cosensePageTitleEscape(title)}/${hop}`,
    )
    url.searchParams.set('perPage', '1000')
    if (nextId) {
      url.searchParams.set('nextId', nextId)
    }

    const res = await fetch(url, { cache: 'force-cache', headers })
    const json = await res.json()

    if (hop === 'links1hop') {
      const data = await v.parseAsync(Links1HopResponse, json)
      if ('message' in data) {
        throw new Error(data.message)
      }
      pages.push(...data.links1hop)
      nextId = data.pagination.hasNext ? data.pagination.nextId : null
    } else {
      const data = await v.parseAsync(Links2HopResponse, json)
      if ('message' in data) {
        throw new Error(data.message)
      }
      pages.push(...data.links2hop)
      nextId = data.pagination.hasNext ? data.pagination.nextId : null
    }
  } while (nextId)

  return pages
}

export async function links1hop(title: string): Promise<LinksHop[]> {
  return linksHop(title, 'links1hop')
}

export async function links2hop(title: string): Promise<LinksHop[]> {
  return linksHop(title, 'links2hop')
}

export async function headInternalImage(url: string): Promise<Response> {
  if (!url.startsWith(SCRAPBOX_BASE_URL)) {
    throw new Error(`Invalid internal image URL: ${url}`)
  }

  const u = rebaseUrl(url, SCRAPBOX_BASE_URL, BASE_URL)

  const res = await fetch(u, { cache: 'force-cache', headers, method: 'HEAD' })
  return res
}

export async function getInternalImage(url: string): Promise<Response> {
  if (!url.startsWith(SCRAPBOX_BASE_URL)) {
    throw new Error(`Invalid internal image URL: ${url}`)
  }

  const u = rebaseUrl(url, SCRAPBOX_BASE_URL, BASE_URL)

  const res = await fetch(u, { cache: 'force-cache', headers })
  return res
}
