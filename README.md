# Maillard

Browning reaction / inspired by ci7lus/caramelize.

![Maillard](https://scrapbox.io/files/698c995b453671c3062044a1.png)

Cosense [なのに] knowledge base

Description: [Maillard: Re Caramelize](https://rokoucha.net/Maillard:%20Re%20Caramelize)

## How to build

- `git clone https://github.com/rokoucha/maillard.git`
- `cd maillard`
- `pnpm i`
- Set environments
- `pnpm run build`

## Environments

| name                  | required? | description                    |
| --------------------- | --------- | ------------------------------ |
| BASE_URL              | ○         | Base URL of Maillard to deploy |
| SCRAPBOX_BASE_URL     |           | Scrapbox base URL              |
| SCRAPBOX_COLLECT_PAGE | ○         | Page title of to collect       |
| SCRAPBOX_PERSONAL_ACCESS_TOKEN |      | Cosense Personal Access Token (for private projects) |
| SCRAPBOX_INDEX_PAGE   | ○         | Page title of index page       |
| SCRAPBOX_PROJECT      | ○         | Project name of Cosense        |
| SCRAPBOX_PROXY_TTL    |           | TTL of proxying Scrapbox APIs  |
| SCRAPBOX_PROXY_URL    |           | URL of proxying Scrapbox APIs  |
| SITE_LANG             |           | Language of site               |
| SITE_NAME             | ○         | Name of site                   |
| WEBHOOK_URL           |           | Webhook URL                    |
| WEBHOOK_TIMEOUT       |           | Timeout of webhook(ms)         |

## License

Copyright (c) 2023 Rokoucha

Released under the MIT license, see LICENSE.
