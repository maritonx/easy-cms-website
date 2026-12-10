import { createRouteHandlers } from '@easy-cms/next'
import config from '../../../../easy-cms.config'

// The Easy CMS REST API (routes.api in easy-cms.config.ts). trustProxy: the visitor's IP comes
// from X-Forwarded-For, which Caddy sets (deploy/Caddyfile) and replaces when a visitor sends
// one; the app's port is only reachable through Caddy. Login rate limits and unique visitors
// need it.
export const { GET, HEAD, POST, PATCH, PUT, DELETE, OPTIONS } = createRouteHandlers(config, { trustProxy: true })
