// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { aptSection, debPackagesSection } from "./deb/section";
import { renderFolder, type Section } from "./folder";
import { repoSection } from "./repofile";
import { rpmSection } from "./rpm/section";
import type { Site } from "./sites";

export type Deps = {
  bucket: R2Bucket;
  origin: (req: Request) => Promise<Response>;
  cache: Cache;
};

const SECTIONS: Record<Site["kind"], Section[]> = {
  rpm: [repoSection, rpmSection],
  deb: [aptSection, debPackagesSection],
};

async function folderPage(req: Request, url: URL, path: string, site: Site, deps: Deps): Promise<Response> {
  if (req.method === "HEAD") {
    const res = await renderFolder(site, path, deps, SECTIONS[site.kind]);
    return new Response(null, { status: res.status, headers: res.headers });
  }
  const key = new Request(url.origin + url.pathname);
  const cached = await deps.cache.match(key);
  if (cached) return cached;
  const res = await renderFolder(site, path, deps, SECTIONS[site.kind]);
  if (res.ok) await deps.cache.put(key, res.clone());
  return res;
}

const SECURITY_TXT = "/.well-known/security.txt";

export async function handle(req: Request, site: Site | undefined, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  const readOnly = req.method === "GET" || req.method === "HEAD";
  let path: string;
  try {
    path = decodeURIComponent(url.pathname);
  } catch {
    return deps.origin(req);
  }
  if (readOnly && path === SECURITY_TXT) {
    return new Response(null, { status: 301, headers: { location: `https://autark8s.org${SECURITY_TXT}` } });
  }
  if (site && readOnly && path.endsWith("/")) return folderPage(req, url, path, site, deps);

  const res = await deps.origin(req);
  if (site && readOnly && res.status === 404) {
    const children = await deps.bucket.list({ prefix: path.slice(1) + "/", limit: 1 });
    if (children.objects.length) {
      return new Response(null, { status: 301, headers: { location: url.pathname + "/" + url.search } });
    }
  }
  return res;
}
