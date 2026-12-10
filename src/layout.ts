// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { html, hrefFor, type Safe } from "./html";
import type { Site } from "./sites";

export const CSP =
  "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const AUTARK8S = "https://github.com/a-h-i/autark8s";
const THIS_REPO = "https://github.com/a-h-i/autark8s-r2-pkg-dir";

function breadcrumbs(site: Site, path: string): Safe {
  const parts = path.split("/").filter(Boolean);
  const crumbs = parts.map((part, i) => {
    const href = hrefFor(parts.slice(0, i + 1).join("/")) + "/";
    return i === parts.length - 1
      ? html`<span aria-current="page">${part}</span>`
      : html`<a href="${href}">${part}</a>`;
  });
  const root = parts.length ? html`<a href="/">${site.host}</a>` : html`<span aria-current="page">${site.host}</span>`;
  return html`<nav class="crumbs" aria-label="Breadcrumbs">
    ${[root, ...crumbs].map((c) => html`${c}<span class="sep">/</span>`)}
  </nav>`;
}

function document(site: Site, path: string, title: string, body: Safe): string {
  return html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${title}</title>
        <link rel="icon" href="/_pkg-dir/brand/favicon.svg" type="image/svg+xml" />
        <link rel="stylesheet" href="/_pkg-dir/brand/fonts.css" />
        <link rel="stylesheet" href="/_pkg-dir/brand/tokens.css" />
        <link rel="stylesheet" href="/_pkg-dir/tokens-light.css" />
        <link rel="stylesheet" href="/_pkg-dir/site.css" />
      </head>
      <body>
        <header class="sn">
          <a class="sn-brand" href="https://autark8s.org" aria-label="autark8s home"
            ><picture>
              <source srcset="/_pkg-dir/brand/wordmark-light.svg" media="(prefers-color-scheme: light)" />
              <img src="/_pkg-dir/brand/wordmark-dark.svg" alt="autark8s" height="20" /> </picture
          ></a>
          <a class="sn-gh" href="${AUTARK8S}">GitHub</a>
        </header>
        <main>${breadcrumbs(site, path)} ${body}</main>
        <footer class="sf">
          <span>${site.title}, served from Cloudflare R2.</span>
          <nav aria-label="Contact">
            <a href="mailto:hello@autark8s.org">hello@autark8s.org</a>
            <a href="${AUTARK8S}/blob/main/SECURITY.md">Report a vulnerability</a>
            <a href="${THIS_REPO}">Source of these pages</a>
          </nav>
        </footer>
      </body>
    </html> `.value;
}

function headers(): Headers {
  return new Headers({
    "content-type": "text/html; charset=utf-8",
    "cache-control": "public, max-age=60",
    "content-security-policy": CSP,
    "x-content-type-options": "nosniff",
  });
}

export function page(site: Site, path: string, title: string, body: Safe): Response {
  return new Response(document(site, path, title, body), { status: 200, headers: headers() });
}

export function notFound(site: Site, path: string): Response {
  const parent = hrefFor(path.split("/").filter(Boolean).slice(0, -1).join("/")).replace(/\/?$/, "/");
  const body = html`<h1>Not found</h1>
    <p>Nothing is published at this path. <a href="${parent}">Go up a folder</a>.</p>`;
  return new Response(document(site, path, `Not found · ${site.title}`, body), { status: 404, headers: headers() });
}
