// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import type { Deps } from "./handle";
import { html, hrefFor, type Safe } from "./html";
import { notFound, page } from "./layout";
import { listFolder, type Listing } from "./listing";
import type { Site } from "./sites";

export type SectionContext = { site: Site; prefix: string; listing: Listing; deps: Deps };
/** A block shown above the file list; hide names the entries it already shows. */
export type Section = (ctx: SectionContext) => Promise<{ html: Safe; hide: Set<string> }>;

const UNITS = ["B", "KiB", "MiB", "GiB"];

export function formatSize(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  return unit === 0 ? `${value} B` : `${value.toFixed(1)} ${UNITS[unit]}`;
}

export function formatDate(date: Date): string {
  return date.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

/** The page for path, a decoded URL path ending in "/". */
export async function renderFolder(site: Site, path: string, deps: Deps, sections: Section[]): Promise<Response> {
  const prefix = path.slice(1);
  const listing = await listFolder(deps.bucket, prefix);
  if (path !== "/" && !listing.folders.length && !listing.files.length) return notFound(site, path);

  const blocks = await Promise.all(sections.map((section) => section({ site, prefix, listing, deps })));
  const hidden = new Set(blocks.flatMap((block) => [...block.hide]));
  const rows = [
    ...listing.folders
      .filter((name) => !hidden.has(name))
      .map(
        (name) =>
          html`<tr>
            <td><a href="${hrefFor(prefix + name)}/">${name}/</a></td>
            <td></td>
            <td></td>
          </tr>`,
      ),
    ...listing.files
      .filter((file) => !hidden.has(file.name))
      .map(
        (file) =>
          html`<tr>
            <td><a href="${hrefFor(prefix + file.name)}">${file.name}</a></td>
            <td class="num">${formatSize(file.size)}</td>
            <td>${formatDate(file.uploaded)}</td>
          </tr>`,
      ),
  ];
  const title = path === "/" ? site.title : `${path} · ${site.title}`;
  const body = html` <h1>${path === "/" ? site.title : path}</h1>
    ${path === "/" && html`<p class="intro">${site.intro}</p>`} ${blocks.map((block) => block.html)}
    ${
      rows.length > 0 &&
      html`<table class="files">
        <thead>
          <tr>
            <th>Name</th>
            <th class="num">Size</th>
            <th>Modified</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>`
    }`;
  return page(site, path, title, body);
}
