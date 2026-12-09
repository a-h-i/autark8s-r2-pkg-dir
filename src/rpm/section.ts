// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { decompress } from "fzstd";
import { formatDate, formatSize, type Section } from "../folder";
import type { Deps } from "../handle";
import { html, hrefFor } from "../html";
import { parsePrimary, type RpmPackage } from "./primary";
import { primaryRef } from "./repomd";
import { compareEvr } from "./version";

async function inflate(href: string, bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  if (href.endsWith(".zst")) return decompress(bytes);
  if (href.endsWith(".gz")) {
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  return bytes;
}

async function packages(host: string, deps: Deps, prefix: string): Promise<RpmPackage[] | undefined> {
  const repomd = await deps.bucket.get(prefix + "repodata/repomd.xml");
  if (!repomd) return undefined;
  const ref = primaryRef(await repomd.text());
  if (!ref) throw new Error("repomd.xml names no primary metadata");
  const key = new Request(`https://${host}/_pkg-dir/cache/primary/${encodeURIComponent(ref.checksum)}`);
  const cached = await deps.cache.match(key);
  if (cached) return cached.json();
  const object = await deps.bucket.get(prefix + ref.href);
  if (!object) throw new Error(`${ref.href} is missing`);
  const xml = new TextDecoder().decode(await inflate(ref.href, new Uint8Array(await object.arrayBuffer())));
  const parsed = parsePrimary(xml);
  const headers = { "content-type": "application/json", "cache-control": "max-age=31536000" };
  await deps.cache.put(key, new Response(JSON.stringify(parsed), { headers }));
  return parsed;
}

function evr(pkg: RpmPackage): string {
  return (pkg.epoch && pkg.epoch !== "0" ? `${pkg.epoch}:` : "") + `${pkg.ver}-${pkg.rel}`;
}

/** The packages of an RPM repository's architecture folder, by name, newest version first. */
export const rpmSection: Section = async ({ site, prefix, listing, deps }) => {
  const none = { html: html``, hide: new Set<string>() };
  if (!listing.folders.includes("repodata")) return none;
  let found: RpmPackage[] | undefined;
  try {
    found = await packages(site.host, deps, prefix);
  } catch {
    return {
      html: html`<h2>Packages</h2>
        <p class="notice">Package metadata could not be read.</p>`,
      hide: new Set(),
    };
  }
  if (!found) return none;

  const groups = new Map<string, RpmPackage[]>();
  for (const pkg of found) groups.set(pkg.name, [...(groups.get(pkg.name) ?? []), pkg]);
  const rows = [...groups.keys()].sort().flatMap((name) =>
    (groups.get(name) as RpmPackage[])
      .sort((a, b) => compareEvr(b, a))
      .map((pkg, i) => {
        const label = i === 0 ? (pkg.url ? html`<a href="${pkg.url}">${name}</a>` : name) : "";
        return html`<tr>
          <td>${label}</td>
          <td class="mono"><a href="${hrefFor(prefix + pkg.href)}">${evr(pkg)}</a></td>
          <td class="mono">${pkg.arch}</td>
          <td>${pkg.summary}</td>
          <td>${formatDate(new Date(pkg.buildTime * 1000))}</td>
          <td class="num">${formatSize(pkg.size)}</td>
        </tr>`;
      }),
  );
  return {
    html: html`<h2>Packages</h2>
      <table class="packages">
        <thead>
          <tr>
            <th>Package</th>
            <th>Version</th>
            <th>Arch</th>
            <th>Summary</th>
            <th>Built</th>
            <th class="num">Size</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      <h2>Files</h2>`,
    hide: new Set(found.map((pkg) => pkg.href)),
  };
};
