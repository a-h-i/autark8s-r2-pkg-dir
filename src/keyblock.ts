// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { html, type Safe } from "./html";
import { formatFingerprint, primaryFingerprints } from "./openpgp";
import type { Site } from "./sites";

const CHECKED_BY: Record<Site["kind"], string> = {
  rpm: "Packages and the repository metadata are signed with this key; dnf checks both.",
  deb: "Each suite's index carries the packages' checksums and is signed with this key; apt checks the signature on the index.",
};

const COPY: Record<Site["kind"], string> = {
  rpm: "the copy autark8s ships to its hosts",
  deb: "the copy in the autark8s repository",
};

async function keyFingerprints(bucket: R2Bucket, pathname: string): Promise<string[]> {
  let key: string;
  try {
    key = decodeURIComponent(pathname.slice(1));
  } catch {
    return [];
  }
  const armored = await (await bucket.get(key))?.text();
  return armored ? primaryFingerprints(armored) : [];
}

/** The signing keys at urls, each with its fingerprint when the file is in the site's own bucket. */
export async function keyBlock(site: Site, bucket: R2Bucket, urls: string[]): Promise<Safe> {
  const items = await Promise.all(
    urls.map(async (url) => {
      const parsed = URL.canParse(url) ? new URL(url) : undefined;
      if (parsed?.host !== site.host) return html`<li><a href="${url}">${url}</a></li>`;
      const fingerprints = await keyFingerprints(bucket, parsed.pathname);
      const shown = fingerprints.length
        ? fingerprints.map((fpr) => html`<br /><code>${formatFingerprint(fpr)}</code>`)
        : html`<br /><span class="notice">Fingerprint unavailable.</span>`;
      return html`<li><a href="${url}">${url}</a>${shown}</li>`;
    }),
  );
  return html`<h2>Signing key</h2>
    <p>${CHECKED_BY[site.kind]}</p>
    <ul class="keys">
      ${items}
    </ul>
    <p>Check the fingerprint against <a href="${site.keyCheck}">${COPY[site.kind]}</a>.</p>`;
}
