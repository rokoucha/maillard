import * as v from 'valibot'

export const ErrorResponse = v.object({
  name: v.string(),
  message: v.string(),
  details: v.optional(
    v.union([
      v.object({
        linkTo: v.string(),
      }),
      v.object({
        project: v.string(),
        loginStrategies: v.array(v.string()),
      }),
    ]),
  ),
})
export type ErrorResponse = v.InferOutput<typeof ErrorResponse>

export const SearchTitlePage = v.object({
  id: v.string(),
  title: v.string(),
  links: v.array(v.string()),
  updated: v.number(),
  image: v.optional(v.nullable(v.string())),
})
export type SearchTitlePage = v.InferOutput<typeof SearchTitlePage>

export const SearchTitleResponse = v.union([
  ErrorResponse,
  v.array(SearchTitlePage),
])

const User = v.object({
  id: v.string(),
})

const LinksHop = v.object({
  id: v.string(),
  title: v.string(),
  titleLc: v.string(),
  image: v.nullable(v.string()),
  descriptions: v.array(v.string()),
  linksLc: v.array(v.string()),
  linked: v.number(),
  pageRank: v.number(),
  infoboxDisableLinks: v.optional(v.array(v.any())),
  created: v.number(),
  updated: v.number(),
  accessed: v.number(),
  lastAccessed: v.optional(v.nullable(v.number())),
  infoboxResult: v.optional(v.array(v.any())),
})
export type LinksHop = v.InferOutput<typeof LinksHop>

const Pagination = v.object({
  perPage: v.number(),
  total: v.number(),
  hasNext: v.boolean(),
  nextId: v.nullable(v.string()),
})

export const Links1HopResponse = v.union([
  ErrorResponse,
  v.object({
    links1hop: v.array(LinksHop),
    pagination: Pagination,
  }),
])

export const Links2HopResponse = v.union([
  ErrorResponse,
  v.object({
    links2hop: v.array(LinksHop),
    pagination: Pagination,
  }),
])

export const GetPage = v.object({
  id: v.string(),
  title: v.string(),
  image: v.nullable(v.string()),
  descriptions: v.array(v.string()),
  users: v.array(User),
  lastUpdateUser: User,
  pin: v.number(),
  views: v.number(),
  linked: v.number(),
  commitId: v.optional(v.string()),
  created: v.number(),
  updated: v.number(),
  accessed: v.number(),
  snapshotCreated: v.nullable(v.number()),
  snapshotCount: v.optional(v.number()),
  pageRank: v.number(),
  lastAccessed: v.nullable(v.number()),
  linesCount: v.optional(v.number()),
  charsCount: v.optional(v.number()),
  persistent: v.boolean(),
  lines: v.array(
    v.object({
      id: v.string(),
      text: v.string(),
      userId: v.string(),
      created: v.number(),
      updated: v.number(),
    }),
  ),
  links: v.array(v.string()),
  linksLc: v.optional(v.array(v.string())),
  projectLinks: v.optional(v.array(v.string())),
  projectLinksLc: v.optional(v.array(v.string())),
  icons: v.array(v.string()),
  iconsLc: v.optional(v.array(v.string())),
  files: v.array(v.string()),
  infoboxDefinition: v.array(v.any()),
  infoboxResult: v.array(v.any()),
  infoboxDisableLinks: v.array(v.any()),
})
export type GetPage = v.InferOutput<typeof GetPage>

export const GetPageResponse = v.union([ErrorResponse, GetPage])
