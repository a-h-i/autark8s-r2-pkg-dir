// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

export type Entry = { name: string; size: number; uploaded: Date };
export type Listing = { folders: string[]; files: Entry[] };

/** Entries directly under prefix (which is "" or ends in "/"), names relative to it. */
export async function listFolder(bucket: R2Bucket, prefix: string, pageLimit?: number): Promise<Listing> {
  const listing: Listing = { folders: [], files: [] };
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, delimiter: "/", cursor, limit: pageLimit });
    for (const folder of page.delimitedPrefixes) listing.folders.push(folder.slice(prefix.length, -1));
    for (const object of page.objects) {
      listing.files.push({ name: object.key.slice(prefix.length), size: object.size, uploaded: object.uploaded });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return listing;
}
