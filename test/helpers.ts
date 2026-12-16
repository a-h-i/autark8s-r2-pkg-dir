// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { env } from "cloudflare:test";
import { handle, type Deps } from "../src/handle";
import { siteFor, type Site } from "../src/sites";

export const site = siteFor("rpm.autark8s.org") as Site;

/** Deps over the test bucket, an origin that answers 404 unless given a response, and a cache of the test's own. */
export async function testDeps(
  origin?: (req: Request) => Promise<Response>,
  bucket: R2Bucket = env.RPM,
): Promise<Deps & { seen: Request[] }> {
  const seen: Request[] = [];
  return {
    bucket,
    origin: async (req) => {
      seen.push(req);
      return origin ? origin(req) : new Response("not found", { status: 404 });
    },
    cache: await caches.open(crypto.randomUUID()),
    seen,
  };
}

export async function get(path: string, deps: Deps, init?: RequestInit): Promise<Response> {
  return handle(new Request(`https://rpm.autark8s.org${path}`, init), site, deps);
}

export const debSite = siteFor("deb.autark8s.org") as Site;

export async function debDeps(origin?: (req: Request) => Promise<Response>): Promise<Deps & { seen: Request[] }> {
  return testDeps(origin, env.DEB);
}

export async function getDeb(path: string, deps: Deps, init?: RequestInit): Promise<Response> {
  return handle(new Request(`https://deb.autark8s.org${path}`, init), debSite, deps);
}
