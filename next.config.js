/**
 * @type {import('next').NextConfig}
 */
export default {
  output: 'export',

  // Cosense APIの429リトライ待機 (最大約3分) をページ生成タイムアウトに収める
  staticPageGenerationTimeout: 300,

  // Optional: Change links `/me` -> `/me/` and emit `/me.html` -> `/me/index.html`
  // trailingSlash: true,

  // Optional: Prevent automatic `/me` -> `/me/`, instead preserve `href`
  // skipTrailingSlashRedirect: true,

  logging: {
    fetches: {
      fullUrl: true,
    },
  },
}
