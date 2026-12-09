// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { env } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handle, type Deps } from "../src/handle";
import worker from "../src/index";
import { siteFor } from "../src/sites";

const site = siteFor("rpm.autark8s.org");

function ctx(): ExecutionContext & { passedThrough: boolean } {
  const context = {
    passedThrough: false,
    passThroughOnException() {
      context.passedThrough = true;
    },
    waitUntil() {},
    props: {},
  };
  return context as unknown as ExecutionContext & { passedThrough: boolean };
}

function fakeOrigin(response = new Response("origin", { status: 200 })) {
  const seen: Request[] = [];
  const deps: Deps = {
    bucket: env.RPM,
    origin: async (req) => {
      seen.push(req);
      return response;
    },
    cache: caches.default,
  };
  return { deps, seen, response };
}

describe("passthrough", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns the origin's response object for a file", async () => {
    const { deps, seen, response } = fakeOrigin();
    const res = await handle(new Request("https://rpm.autark8s.org/almalinux/10/x86_64/foo.rpm"), site, deps);
    expect(res).toBe(response);
    expect(seen[0].url).toBe("https://rpm.autark8s.org/almalinux/10/x86_64/foo.rpm");
    expect(seen[0].method).toBe("GET");
  });

  it("forwards Range and If-None-Match untouched", async () => {
    const { deps, seen } = fakeOrigin();
    const req = new Request("https://rpm.autark8s.org/a.rpm", {
      headers: { range: "bytes=0-99", "if-none-match": '"abc"' },
    });
    await handle(req, site, deps);
    expect(seen[0].headers.get("range")).toBe("bytes=0-99");
    expect(seen[0].headers.get("if-none-match")).toBe('"abc"');
  });

  it("passes POST through", async () => {
    const { deps, seen } = fakeOrigin();
    await handle(new Request("https://rpm.autark8s.org/a", { method: "POST", body: "x" }), site, deps);
    expect(seen[0].method).toBe("POST");
  });

  it("passes everything through for an unknown host", async () => {
    const answer = new Response("upstream");
    const stub = vi.spyOn(globalThis, "fetch").mockResolvedValue(answer);
    const req = new Request("https://example.workers.dev/");
    const res = await worker.fetch(req, env, ctx());
    expect(res).toBe(answer);
    expect(stub).toHaveBeenCalledWith(req);
  });

  it("asks the runtime to pass the request to the origin if the Worker throws", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("upstream"));
    const context = ctx();
    await worker.fetch(new Request("https://rpm.autark8s.org/a.rpm"), env, context);
    expect(context.passedThrough).toBe(true);
  });
});
