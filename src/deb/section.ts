// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { formatSize, type Section } from "../folder";
import { html, hrefFor } from "../html";
import { keyBlock } from "../keyblock";
import { parsePackages, type DebPackage } from "./packages";
import { compareDebVersions } from "./version";

export const KEY_FILE = "autark8s.asc";
const KEYRING = `/etc/apt/keyrings/${KEY_FILE}`;
const INDEX = "main/binary-amd64/Packages";

/** The distribution folder a prefix is in or under ("debian"), and the suites its dists/ holds. */
async function suitesOf(bucket: R2Bucket, prefix: string): Promise<{ dist: string; suites: string[] } | undefined> {
  const dist = prefix.split("/")[0];
  if (!dist) return undefined;
  const page = await bucket.list({ prefix: `${dist}/dists/`, delimiter: "/" });
  const suites = page.delimitedPrefixes.map((folder) => folder.slice(`${dist}/dists/`.length, -1));
  return suites.length ? { dist, suites } : undefined;
}

/** The add-repo commands and the signing key, in and under a distribution's folder; the key alone at the root. */
export const aptSection: Section = async ({ site, prefix, deps }) => {
  const none = { html: html``, hide: new Set<string>() };
  const keyUrl = `https://${site.host}/${KEY_FILE}`;
  if (prefix === "") {
    return (await deps.bucket.head(KEY_FILE))
      ? { html: await keyBlock(site, deps.bucket, [keyUrl]), hide: new Set() }
      : none;
  }
  const found = await suitesOf(deps.bucket, prefix);
  if (!found) return none;
  const base = `https://${site.host}${hrefFor(found.dist)}`;
  const lines = found.suites.map((suite) => `deb [signed-by=${KEYRING}] ${base} ${suite} main`);
  const command = `sudo install -d -m 0755 /etc/apt/keyrings\nsudo curl -fsSLo ${KEYRING} ${keyUrl}`;
  return {
    html: html`<h2>Add this repository</h2>
      <pre><code>${command}</code></pre>
      <p>Then add the line for your release to a file in <code>/etc/apt/sources.list.d/</code>:</p>
      <pre><code>${lines.join("\n")}</code></pre>
      ${await keyBlock(site, deps.bucket, [keyUrl])}`,
    hide: new Set(),
  };
};

function suiteFolder(prefix: string): boolean {
  const parts = prefix.split("/").filter(Boolean);
  return parts.length === 3 && parts[1] === "dists";
}

/** The packages in a suite's folder and in its binary-amd64 folder, by name, newest version first. */
export const debPackagesSection: Section = async ({ prefix, listing, deps }) => {
  const none = { html: html``, hide: new Set<string>() };
  const here = listing.files.some((file) => file.name === "Packages") && prefix.endsWith("/binary-amd64/");
  if (!here && !suiteFolder(prefix)) return none;
  const object = await deps.bucket.get(here ? prefix + "Packages" : prefix + INDEX);
  if (!object) return none;

  const dist = prefix.split("/")[0];
  const groups = new Map<string, DebPackage[]>();
  for (const pkg of parsePackages(await object.text())) groups.set(pkg.name, [...(groups.get(pkg.name) ?? []), pkg]);
  const rows = [...groups.keys()].sort().flatMap((name) =>
    (groups.get(name) as DebPackage[])
      .sort((a, b) => compareDebVersions(b.version, a.version))
      .map((pkg, i) => {
        const label = i === 0 ? (pkg.homepage ? html`<a href="${pkg.homepage}">${name}</a>` : name) : "";
        const version = pkg.filename
          ? html`<a href="${hrefFor(`${dist}/${pkg.filename}`)}">${pkg.version}</a>`
          : pkg.version;
        return html`<tr>
          <td>${label}</td>
          <td class="mono">${version}</td>
          <td class="mono">${pkg.arch}</td>
          <td>${pkg.description}</td>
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
            <th>Description</th>
            <th class="num">Size</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
      <h2>Files</h2>`,
    hide: new Set(),
  };
};
