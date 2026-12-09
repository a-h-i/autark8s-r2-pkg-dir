// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Copies the live rpm.autark8s.org tree the tests use into test/fixture/rpm/, keys as paths.
// Usage: bun scripts/fetch-fixture.ts

import { decompress } from "fzstd";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = "https://rpm.autark8s.org/";
const TARGET = fileURLToPath(new URL("../test/fixture/rpm/", import.meta.url));
const ARCH = "almalinux/10/x86_64/";

async function get(key: string): Promise<Uint8Array> {
  const res = await fetch(BASE + key);
  if (!res.ok) throw new Error(`${BASE + key}: HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  await mkdir(dirname(TARGET + key), { recursive: true });
  await writeFile(TARGET + key, bytes);
  return bytes;
}

function hrefs(xml: string): string[] {
  return [...xml.matchAll(/<location href="([^"]+)"/g)].map((m) => m[1]);
}

await rm(TARGET, { recursive: true, force: true });
for (const key of ["RPM-GPG-KEY-autark8s", "almalinux/autark8s.repo", "fedora/autark8s.repo"]) await get(key);
const repomd = new TextDecoder().decode(await get(ARCH + "repodata/repomd.xml"));
await get(ARCH + "repodata/repomd.xml.asc");
for (const href of hrefs(repomd)) {
  const bytes = await get(ARCH + href);
  if (href.includes("-primary.xml")) {
    const primary = new TextDecoder().decode(href.endsWith(".zst") ? decompress(bytes) : bytes);
    for (const rpm of hrefs(primary)) await get(ARCH + rpm);
  }
}
console.log(`fixture written to ${TARGET}`);
