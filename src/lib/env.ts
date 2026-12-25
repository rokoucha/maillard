import * as v from 'valibot'

const SCRAPBOX_DEFAULT_BASE_URL = 'https://scrapbox.io/'

const emptyString = v.pipe(
  v.optional(v.string()),
  v.transform((s) => (s === '' || s === undefined ? undefined : s)),
)

const baseUrlString = v.pipe(
  v.string(),
  v.transform((u) => (u.endsWith('/') ? u : u + '/')),
)

const emptyBaseUrlString = v.pipe(
  emptyString,
  v.transform((u) =>
    u === undefined ? undefined : u.endsWith('/') ? u : u + '/',
  ),
)

export const {
  BASE_URL,
  SCRAPBOX_BASE_URL,
  SCRAPBOX_COLLECT_PAGE,
  SCRAPBOX_INDEX_PAGE,
  SCRAPBOX_PERSONAL_ACCESS_TOKEN,
  SCRAPBOX_PROJECT,
  SCRAPBOX_PROXY_URL,
  SITE_LANG,
  SITE_NAME,
  NEXT_PHASE,
} = v.parse(
  v.object({
    BASE_URL: baseUrlString,
    NEXT_PHASE: emptyString,
    SCRAPBOX_BASE_URL: v.optional(baseUrlString, SCRAPBOX_DEFAULT_BASE_URL),
    SCRAPBOX_COLLECT_PAGE: v.string(),
    SCRAPBOX_INDEX_PAGE: v.string(),
    SCRAPBOX_PERSONAL_ACCESS_TOKEN: emptyString,
    SCRAPBOX_PROJECT: v.string(),
    SCRAPBOX_PROXY_URL: emptyBaseUrlString,
    SITE_LANG: emptyString,
    SITE_NAME: v.string(),
  }),
  {
    BASE_URL: process.env.BASE_URL,
    NEXT_PHASE: process.env.NEXT_PHASE,
    SCRAPBOX_BASE_URL: process.env.SCRAPBOX_BASE_URL,
    SCRAPBOX_COLLECT_PAGE: process.env.SCRAPBOX_COLLECT_PAGE,
    SCRAPBOX_INDEX_PAGE: process.env.SCRAPBOX_INDEX_PAGE,
    SCRAPBOX_PERSONAL_ACCESS_TOKEN: process.env.SCRAPBOX_PERSONAL_ACCESS_TOKEN,
    SCRAPBOX_PROJECT: process.env.SCRAPBOX_PROJECT,
    SCRAPBOX_PROXY_URL: process.env.SCRAPBOX_PROXY_URL,
    SITE_LANG: process.env.SITE_LANG,
    SITE_NAME: process.env.SITE_NAME,
  },
)
