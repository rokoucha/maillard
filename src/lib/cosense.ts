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

const MAX_RETRIES = 8
const MAX_CONCURRENT_FETCHES = 2

let activeFetches = 0
const fetchQueue: Array<() => void> = []

async function acquireFetchSlot(): Promise<void> {
  if (activeFetches < MAX_CONCURRENT_FETCHES) {
    activeFetches++
    return
  }
  await new Promise<void>((resolve) => {
    fetchQueue.push(resolve)
  })
  activeFetches++
}

function releaseFetchSlot(): void {
  activeFetches--
  fetchQueue.shift()?.()
}

function isRateLimitResponse(res: Response, json: unknown): boolean {
  if (res.status === 429) {
    return true
  }
  return (
    typeof json === 'object' &&
    json !== null &&
    'message' in json &&
    typeof json.message === 'string' &&
    /too many requests/i.test(json.message)
  )
}

async function fetchJson(url: URL): Promise<{ res: Response; json: unknown }> {
  let delay = 1000
  for (let attempt = 0; ; attempt++) {
    await acquireFetchSlot()
    const res = await fetch(url, { cache: 'force-cache', headers })
    const json: unknown = await res.json().catch(() => null)
    releaseFetchSlot()

    if (!isRateLimitResponse(res, json) || attempt >= MAX_RETRIES) {
      return { res, json }
    }

    const retryAfter = Number(res.headers.get('Retry-After'))
    const wait =
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : delay
    await new Promise((resolve) => setTimeout(resolve, wait))
    delay = Math.min(delay * 2, 60000)
  }
}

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

    const { res, json } = await fetchJson(url)

    const data = await v.parseAsync(SearchTitleResponse, json)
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
  const { res, json } = await fetchJson(url)

  if (res.status === 404) {
    return null
  }

  const data = await v.parseAsync(GetPageResponse, json)
  if ('message' in data) {
    throw new Error(data.message)
  }

  return data
}

async function linksHop(
  title: string,
  hop: 'links1hop' | 'links2hop',
  perPage: number,
  paginate: boolean,
): Promise<LinksHop[]> {
  const pages: LinksHop[] = []
  let nextId: string | null = null

  do {
    const url = buildUrl(
      BASE_URL,
      `api/pages/v2/${SCRAPBOX_PROJECT}/${cosensePageTitleEscape(title)}/${hop}`,
    )
    url.searchParams.set('perPage', String(perPage))
    if (nextId) {
      url.searchParams.set('nextId', nextId)
    }

    const { json } = await fetchJson(url)

    if (hop === 'links1hop') {
      const data = await v.parseAsync(Links1HopResponse, json)
      if ('message' in data) {
        throw new Error(data.message)
      }
      pages.push(...data.links1hop)
      nextId =
        paginate && data.pagination.hasNext ? data.pagination.nextId : null
    } else {
      const data = await v.parseAsync(Links2HopResponse, json)
      if ('message' in data) {
        throw new Error(data.message)
      }
      pages.push(...data.links2hop)
      nextId =
        paginate && data.pagination.hasNext ? data.pagination.nextId : null
    }
  } while (nextId)

  return pages
}

export async function links1hop(title: string): Promise<LinksHop[]> {
  return linksHop(title, 'links1hop', 1000, true)
}

// links2hop は重いクエリのため先頭100件のみ取得する (表示は絞り込み済みの関連ページのみ)
export async function links2hop(title: string): Promise<LinksHop[]> {
  return linksHop(title, 'links2hop', 100, false)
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
