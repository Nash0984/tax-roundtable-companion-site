import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

import {
  canonicalUrlForPath,
  DEFAULT_SITE_TITLE,
  getFormattedPageMetadata,
  PAGE_METADATA_PATHS,
} from './src/components/page-metadata.ts';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function setMetaContent(html: string, selector: string, content: string): string {
  const escapedContent = escapeHtml(content);
  const [attribute, value] = selector.startsWith('meta[property="')
    ? ['property', selector.slice(15, -2)]
    : ['name', selector.slice(11, -2)];
  const metaPattern = new RegExp(
    `<meta\\s+${attribute}="${value}"\\s+content="[^"]*"\\s*\\/?>`,
    'i',
  );
  return html.replace(metaPattern, (tag) =>
    tag.replace(/content="[^"]*"/i, `content="${escapedContent}"`),
  );
}

function setLinkHref(html: string, rel: string, href: string): string {
  const escapedHref = escapeHtml(href);
  const linkPattern = new RegExp(`<link\\s+rel="${rel}"\\s+href="[^"]*"\\s*\\/?>`, 'i');
  return html.replace(linkPattern, (tag) =>
    tag.replace(/href="[^"]*"/i, `href="${escapedHref}"`),
  );
}

function injectPageMetadata(html: string, pathname: string): string {
  const page = getFormattedPageMetadata(pathname, [], DEFAULT_SITE_TITLE);
  const canonicalUrl = canonicalUrlForPath(pathname);
  let result = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(page.title)}</title>`);
  result = setMetaContent(result, 'meta[name="description"]', page.description);
  result = setMetaContent(result, 'meta[name="robots"]', page.noIndex ? 'noindex, nofollow' : 'index, follow');
  result = setMetaContent(result, 'meta[property="og:title"]', page.title);
  result = setMetaContent(result, 'meta[property="og:description"]', page.description);
  result = setMetaContent(result, 'meta[property="og:url"]', canonicalUrl);
  result = setMetaContent(result, 'meta[name="twitter:title"]', page.title);
  result = setMetaContent(result, 'meta[name="twitter:description"]', page.description);
  return setLinkHref(result, 'canonical', canonicalUrl);
}

function pageMetadataPlugin() {
  return {
    name: 'roundtable-page-metadata',
    transformIndexHtml: {
      order: 'pre' as const,
      handler(html: string, context: { path: string; originalUrl?: string }) {
        const requestUrl = context.originalUrl ?? context.path;
        let pathname = new URL(requestUrl, 'https://vite.local').pathname.replace(/\/index\.html$/, '/');
        while (pathname.length > 1 && pathname.endsWith('/')) {
          pathname = pathname.slice(0, -1);
        }
        return injectPageMetadata(html, pathname || '/');
      },
    },
    generateBundle: {
      order: 'post' as const,
      handler(
        this: { emitFile: (file: { type: 'asset'; fileName: string; source: string }) => void },
        _options: unknown,
        bundle: Record<string, { type: string; source?: string | Uint8Array }>,
      ) {
        const index = bundle['index.html'];
        if (!index || index.type !== 'asset' || index.source === undefined) return;
        const source = typeof index.source === 'string'
          ? index.source
          : Buffer.from(index.source).toString('utf8');

        for (const pathname of PAGE_METADATA_PATHS) {
          if (pathname === '/') continue;
          const directory = pathname.replace(/^\/|\/$/g, '');
          this.emitFile({
            type: 'asset',
            fileName: `${directory}/index.html`,
            source: injectPageMetadata(source, pathname),
          });
        }

        this.emitFile({
          type: 'asset',
          fileName: '__route-metadata/guide/index.html',
          source: injectPageMetadata(source, '/guides/__guide__'),
        });
        this.emitFile({
          type: 'asset',
          fileName: '__route-metadata/print-guide/index.html',
          source: injectPageMetadata(source, '/guides/__guide__/print'),
        });
        this.emitFile({
          type: 'asset',
          fileName: '__route-metadata/handout/index.html',
          source: injectPageMetadata(source, '/handouts/__handout__'),
        });
        this.emitFile({
          type: 'asset',
          fileName: '__route-metadata/indexable-paths.json',
          source: JSON.stringify(
            PAGE_METADATA_PATHS.filter(
              (pathname) => !getFormattedPageMetadata(pathname, [], DEFAULT_SITE_TITLE).noIndex,
            ),
          ),
        });
      },
    },
  };
}

function apiFallbackPlugin() {
  return {
    name: 'roundtable-api-fallback',
    configureServer(server: {
      middlewares: {
        use: (fn: (req: any, res: any, next: () => void) => void) => void;
      };
    }) {
      server.middlewares.use((req, res, next) => {
        const url = req.url?.split('?')[0];
        if (url && (url === '/api' || url.startsWith('/api/'))) {
          res.setHeader('Content-Type', 'application/json');
          res.statusCode = 503;
          res.end(
            JSON.stringify({
              error:
                'DATABASE_URL is not configured. Mount DATABASE_URL (Cloud SQL) or NEON_DATABASE_URL via Secret Manager.',
              code: 'DB_NOT_CONFIGURED',
            }),
          );
          return;
        }
        next();
      });
    },
  };
}

function readServerPort(): number {
  const rawPort = process.env.PORT;

  if (!rawPort) {
    return 3000;
  }

  const port = Number(rawPort);

  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    return 3000;
  }

  return port;
}

export default defineConfig(async ({ command }) => {
  const basePath = process.env.BASE_PATH || '/';

  const serverConfig =
    command === 'serve'
      ? (() => {
          const port = readServerPort();
          const apiProxyTarget = process.env.API_PROXY_TARGET?.trim();
          return {
            server: {
              port,
              strictPort: true,
              host: '0.0.0.0',
              allowedHosts: true as const,
              fs: {
                strict: true,
              },
              ...(apiProxyTarget
                ? {
                    proxy: {
                      '/api': {
                        target: apiProxyTarget,
                        changeOrigin: true,
                      },
                    },
                  }
                : {}),
            },
            preview: {
              port,
              host: '0.0.0.0',
              allowedHosts: true as const,
            },
          };
        })()
      : {};

  return {
    base: basePath,
    plugins: [
      pageMetadataPlugin(),
      apiFallbackPlugin(),
      react(),
      tailwindcss({ optimize: false }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, 'src'),
        '@assets': path.resolve(
          import.meta.dirname,
          '..',
          '..',
          'attached_assets',
        ),
      },
      // One copy, or hooks from @workspace/api-client-react find no QueryClient.
      dedupe: ['react', 'react-dom', '@tanstack/react-query'],
    },
    root: path.resolve(import.meta.dirname),
    css: {
      preprocessorOptions: {
        scss: {
          loadPaths: [
            path.resolve(import.meta.dirname, 'node_modules/@uswds/uswds/packages'),
          ],
          // USWDS 3.14.0 emits internal Sass deprecation notices that are upstream.
          quietDeps: true,
          silenceDeprecations: [
            'legacy-js-api',
            'import',
            'global-builtin',
            'color-functions',
            'slash-div',
          ],
        },
      },
    },
    build: {
      outDir: path.resolve(import.meta.dirname, 'dist/public'),
      emptyOutDir: true,
      // Inlined fonts land in the render-blocking CSS and download even when their
      // unicode-range never matches. As files, the browser fetches only the ones used.
      assetsInlineLimit: (filePath: string) => (/\.woff2?$/.test(filePath) ? false : undefined),
      rollupOptions: {
        onwarn(warning, warn) {
          if (
            warning.code === 'INVALID_ANNOTATION' &&
            warning.id?.includes('node_modules') &&
            warning.id.includes('zod')
          ) {
            return;
          }
          warn(warning);
        },
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('/node_modules/firebase/') ||
              id.includes('/node_modules/@firebase/')
            ) {
              return 'auth-vendor';
            }
            if (
              id.includes('/node_modules/react-dom/') ||
              id.includes('/node_modules/react/') ||
              id.includes('/node_modules/scheduler/') ||
              id.includes('/node_modules/wouter/')
            ) {
              return 'react-vendor';
            }
            if (id.includes('@tanstack/react-query')) {
              return 'query-vendor';
            }
            if (id.includes('lucide-react')) {
              return 'ui-vendor';
            }
            if (id.includes('/node_modules/ableplayer/')) {
              return 'ableplayer-vendor';
            }
            if (
              id.includes('/node_modules/jquery/') ||
              id.includes('/node_modules/dompurify/') ||
              id.includes('/node_modules/xml-js/') ||
              id.includes('/node_modules/js-cookie/')
            ) {
              return 'walkthrough-vendor';
            }
            return undefined;
          },
        },
      },
    },
    ...serverConfig,
  };
});
