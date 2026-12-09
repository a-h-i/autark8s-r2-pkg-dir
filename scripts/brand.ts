// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Copies autark8s.org's brand files into public/_pkg-dir/brand/ (sync), or fails when the copy differs (check).
// Usage: bun scripts/brand.ts sync|check

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const UPSTREAM = "https://raw.githubusercontent.com/a-h-i/autark8s.org/main/brand/";
const TARGET = fileURLToPath(new URL("../public/_pkg-dir/brand/", import.meta.url));

export const BRAND_FILES = [
  "tokens.css",
  "fonts.css",
  "fonts/space-grotesk.woff2",
  "fonts/inter.woff2",
  "fonts/jetbrains-mono.woff2",
  "fonts/OFL-space-grotesk.txt",
  "fonts/OFL-inter.txt",
  "fonts/OFL-jetbrains-mono.txt",
  "wordmark-dark.svg",
  "wordmark-light.svg",
  "favicon.svg",
];

async function upstream(file: string): Promise<Uint8Array> {
  const res = await fetch(UPSTREAM + file);
  if (!res.ok) throw new Error(`${UPSTREAM + file}: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

async function local(file: string): Promise<Uint8Array | undefined> {
  try {
    return new Uint8Array(await readFile(join(TARGET, file)));
  } catch {
    return undefined;
  }
}

const mode = process.argv[2];
if (mode === "sync") {
  for (const file of BRAND_FILES) {
    const path = join(TARGET, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, await upstream(file));
  }
  console.log(`synced ${BRAND_FILES.length} files into ${TARGET}`);
} else if (mode === "check") {
  const differ: string[] = [];
  for (const file of BRAND_FILES) {
    const [want, have] = await Promise.all([upstream(file), local(file)]);
    if (!have || Buffer.compare(Buffer.from(want), Buffer.from(have)) !== 0) differ.push(file);
  }
  for (const file of differ) console.error(`differs from autark8s.org: ${file}`);
  if (differ.length) {
    console.error("run: mise run brand-sync");
    process.exit(1);
  }
  console.log("brand files match autark8s.org");
} else {
  console.error("usage: bun scripts/brand.ts sync|check");
  process.exit(2);
}
