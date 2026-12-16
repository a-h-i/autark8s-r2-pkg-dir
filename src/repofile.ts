// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import type { Section } from "./folder";
import { html, hrefFor } from "./html";
import { keyBlock } from "./keyblock";
import type { Site } from "./sites";

function parents(prefix: string): string[] {
  const parts = prefix.split("/").filter(Boolean);
  return parts.map((_, i) => parts.slice(0, parts.length - i).join("/") + "/").concat("");
}

/** Key of the first .repo file in prefix or, failing that, in the nearest folder above it. */
export async function findRepoFile(bucket: R2Bucket, prefix: string): Promise<string | undefined> {
  for (const folder of parents(prefix)) {
    const page = await bucket.list({ prefix: folder, delimiter: "/" });
    const repo = page.objects.find((object) => object.key.endsWith(".repo"));
    if (repo) return repo.key;
  }
  return undefined;
}

/** Every URL named by a gpgkey= line, which may list several, separated by spaces or commas. */
export function gpgKeyUrls(repoText: string): string[] {
  return repoText
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*gpgkey\s*=\s*(.*)$/)?.[1] ?? "")
    .flatMap((value) => value.split(/[\s,]+/))
    .filter(Boolean);
}

async function text(bucket: R2Bucket, key: string): Promise<string | undefined> {
  return (await bucket.get(key))?.text();
}

/** The add-repo snippet and the signing key, for folders in or under one with a .repo file; the key alone at the root. */
export const repoSection: Section = async ({ site, prefix, listing, deps }) => {
  const none = { html: html``, hide: new Set<string>() };
  const key = await findRepoFile(deps.bucket, prefix);
  if (key) {
    const repo = (await text(deps.bucket, key)) ?? "";
    const name = key.split("/").pop() as string;
    const command = `sudo curl -fsSLo /etc/yum.repos.d/${name} https://${site.host}${hrefFor(key)}`;
    return {
      html: html`<h2>Add this repository</h2>
        <pre><code>${command}</code></pre>
        <p><a href="${hrefFor(key)}">${name}</a>:</p>
        <pre><code>${repo}</code></pre>
        ${await keyBlock(site, deps.bucket, gpgKeyUrls(repo))}`,
      hide: new Set(),
    };
  }
  if (prefix !== "") return none;
  const repos = await Promise.all(listing.folders.map((folder) => findRepoFile(deps.bucket, folder + "/")));
  const texts = await Promise.all([...new Set(repos.filter((k) => k !== undefined))].map((k) => text(deps.bucket, k)));
  const urls = [...new Set(texts.flatMap((t) => gpgKeyUrls(t ?? "")))];
  return urls.length ? { html: await keyBlock(site, deps.bucket, urls), hide: new Set() } : none;
};
