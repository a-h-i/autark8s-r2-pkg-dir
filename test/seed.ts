// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { FIXTURE } from "./fixture.gen";

/** Bytes of a fixture file, by its path under test/fixture/. */
export function fixture(path: string): Uint8Array<ArrayBuffer> {
  const base64 = FIXTURE[path];
  if (base64 === undefined) throw new Error(`no fixture ${path}`);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

export function fixtureText(path: string): string {
  return new TextDecoder().decode(fixture(path));
}

/** Puts the live tree from test/fixture/rpm/ into the bucket, plus keys the tests need that it lacks. */
export async function seedBucket(bucket: R2Bucket): Promise<void> {
  const puts = Object.keys(FIXTURE)
    .filter((path) => path.startsWith("rpm/"))
    .map((path) => bucket.put(path.slice("rpm/".length), fixture(path)));
  puts.push(bucket.put("odd/a file+%é.txt", "odd"));
  for (let i = 1; i <= 5; i++) puts.push(bucket.put(`many/file-${i}.txt`, String(i)));
  await Promise.all(puts);
}

/** Puts the tree from test/fixture/deb/ into the bucket. */
export async function seedDeb(bucket: R2Bucket): Promise<void> {
  await Promise.all(
    Object.keys(FIXTURE)
      .filter((path) => path.startsWith("deb/"))
      .map((path) => bucket.put(path.slice("deb/".length), fixture(path))),
  );
}
