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
  NEXT_PHASE,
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
const MAX_BACKOFF_MS = 60_000

let activeFetches = 0
const fetchQueue: Array<() => void> = []

async function acquireFetchSlot(): Promise<void> {
  if (activeFetches < MAX_CONCURRENT_FETCHES && fetchQueue.length === 0) {
    activeFetches++
    return
  }
  // スロットは待機者へそのまま移譲されるため、ここで加算しない
  await new Promise<void>((resolve) => {
    fetchQueue.push(resolve)
  })
}

function releaseFetchSlot(): void {
  const next = fetchQueue.shift()
  if (next) {
    next()
  } else {
    activeFetches--
  }
}

// 429を受けたときの待機をプロセス全体で共有し、制限中は新規送信を止める
let rateLimitedUntil = 0

async function waitForCooldown(): Promise<void> {
  let wait = rateLimitedUntil - Date.now()
  while (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait))
    wait = rateLimitedUntil - Date.now()
  }
}

function startCooldown(res: Response, delay: number): number {
  const retryAfter = Number(res.headers.get('Retry-After'))
  const retryAfterMs =
    Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 0
  const wait =
    Math.min(Math.max(retryAfterMs, delay), MAX_BACKOFF_MS) +
    Math.floor(Math.random() * 250)
  rateLimitedUntil = Math.max(rateLimitedUntil, Date.now() + wait)
  return Math.min(delay * 2, MAX_BACKOFF_MS)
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
  let attempt = 0
  for (;;) {
    await waitForCooldown()
    await acquireFetchSlot()
    // スロット待ちの間に制限された場合は、送信せず待機に戻る
    if (Date.now() < rateLimitedUntil) {
      releaseFetchSlot()
      continue
    }
    let res!: Response
    let json: unknown
    try {
      res = await fetch(url, {
        cache: 'force-cache',
        headers,
        // リトライ時はsignalを付けて描画中の重複キャッシュを避け、実際に対象へ再送信する
        signal: attempt === 0 ? undefined : new AbortController().signal,
      })
      json = await res.json().catch(() => null)
    } finally {
      releaseFetchSlot()
    }

    if (!isRateLimitResponse(res, json) || attempt >= MAX_RETRIES) {
      return { res, json }
    }

    delay = startCooldown(res, delay)
    attempt++
  }
}

// 画像取得用。本文は読まずステータスのみで429を判定する
async function fetchWithRateLimitRetry(
  url: URL,
  init: RequestInit,
): Promise<Response> {
  let delay = 1000
  let attempt = 0
  for (;;) {
    await waitForCooldown()
    await acquireFetchSlot()
    if (Date.now() < rateLimitedUntil) {
      releaseFetchSlot()
      continue
    }
    let res!: Response
    try {
      res = await fetch(url, {
        ...init,
        signal: attempt === 0 ? init.signal : new AbortController().signal,
      })
    } finally {
      releaseFetchSlot()
    }

    if (res.status !== 429) {
      return res
    }
    if (attempt >= MAX_RETRIES) {
      throw new Error('Too many requests. Please try again later.')
    }

    delay = startCooldown(res, delay)
    attempt++
    try {
      await res.body?.cancel()
    } catch {
      // 本文の破棄に失敗しても再試行を続ける
    }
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

// ビルド中の同一ページ取得の重複を防ぐ。本番ビルド時だけ有効にし、devでは都度取得する
const BUILD_PHASE = 'phase-production-build'
const isBuildPhase = NEXT_PHASE === BUILD_PHASE

function memoize<K, V>(
  cache: Map<K, Promise<V>>,
  key: K,
  factory: () => Promise<V>,
): Promise<V> {
  const existing = cache.get(key)
  if (existing) {
    return existing
  }
  const promise = factory()
  cache.set(key, promise)
  // 失敗した結果は残さず、次回取得できるようにする
  promise.catch(() => {
    if (cache.get(key) === promise) {
      cache.delete(key)
    }
  })
  return promise
}

const pageCache = new Map<string, Promise<GetPage | null>>()

export function page(title: string): Promise<GetPage | null> {
  if (!isBuildPhase) {
    return fetchPage(title)
  }
  return memoize(pageCache, title, () => fetchPage(title))
}

async function fetchPage(title: string): Promise<GetPage | null> {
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

const linksCache = new Map<string, Promise<LinksHop[]>>()

export function links1hop(title: string): Promise<LinksHop[]> {
  if (!isBuildPhase) {
    return linksHop(title, 'links1hop', 1000, true)
  }
  return memoize(linksCache, `links1hop:${title}`, () =>
    linksHop(title, 'links1hop', 1000, true),
  )
}

// links2hop は重いクエリのため先頭100件のみ取得する (表示は絞り込み済みの関連ページのみ)
export function links2hop(title: string): Promise<LinksHop[]> {
  if (!isBuildPhase) {
    return linksHop(title, 'links2hop', 100, false)
  }
  return memoize(linksCache, `links2hop:${title}`, () =>
    linksHop(title, 'links2hop', 100, false),
  )
}

export async function headInternalImage(url: string): Promise<Response> {
  if (!url.startsWith(SCRAPBOX_BASE_URL)) {
    throw new Error(`Invalid internal image URL: ${url}`)
  }

  const u = rebaseUrl(url, SCRAPBOX_BASE_URL, BASE_URL)

  return fetchWithRateLimitRetry(u, {
    cache: 'force-cache',
    headers,
    method: 'HEAD',
  })
}

export async function getInternalImage(url: string): Promise<Response> {
  if (!url.startsWith(SCRAPBOX_BASE_URL)) {
    throw new Error(`Invalid internal image URL: ${url}`)
  }

  const u = rebaseUrl(url, SCRAPBOX_BASE_URL, BASE_URL)

  return fetchWithRateLimitRetry(u, { cache: 'force-cache', headers })
}
