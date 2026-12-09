// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { handle } from "./handle";
import { siteFor } from "./sites";

type Env = Cloudflare.Env;

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    ctx.passThroughOnException();
    const site = siteFor(new URL(req.url).hostname);
    if (!site) return fetch(req);
    return handle(req, site, { bucket: env[site.bucket as keyof Env], origin: (r) => fetch(r), cache: caches.default });
  },
} satisfies ExportedHandler<Env>;
