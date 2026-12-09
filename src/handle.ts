// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import type { Site } from "./sites";

export type Deps = {
  bucket: R2Bucket;
  origin: (req: Request) => Promise<Response>;
  cache: Cache;
};

export async function handle(req: Request, site: Site | undefined, deps: Deps): Promise<Response> {
  return deps.origin(req);
}
