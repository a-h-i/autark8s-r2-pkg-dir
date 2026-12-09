// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Puts test/fixture/rpm/ into wrangler dev's local copy of the rpm bucket.
// Usage: bun scripts/seed-local.ts

import { execFileSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../test/fixture/rpm/", import.meta.url));
const files = (await readdir(ROOT, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));
for (const file of files) {
  const key = relative(ROOT, file);
  execFileSync("bunx", ["wrangler", "r2", "object", "put", `rpm/${key}`, "--file", file, "--local"], {
    stdio: "ignore",
  });
  console.log(`seeded ${key}`);
}
