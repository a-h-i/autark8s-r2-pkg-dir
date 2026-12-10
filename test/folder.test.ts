// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { listFolder } from "../src/listing";
import { seedBucket } from "./seed";
import { get, site, testDeps } from "./helpers";

const CSP =
  "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

beforeEach(() => seedBucket(env.RPM));

describe("folder pages", () => {
  it("renders the root with distro folders and links", async () => {
    const res = await get("/", await testDeps());
    const body = await res.text();
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("content-security-policy")).toBe(CSP);
    expect(body).toContain(site.intro);
    expect(body).toContain('href="/almalinux/"');
    expect(body).toContain('href="/fedora/"');
    expect(body).toContain('href="https://autark8s.org"');
    expect(body).toContain('href="https://github.com/a-h-i/autark8s"');
    expect(body).toContain('href="https://github.com/a-h-i/autark8s-r2-pkg-dir"');
    expect(body).toContain('href="mailto:hello@autark8s.org"');
    expect(body).toContain('href="https://github.com/a-h-i/autark8s/blob/main/SECURITY.md"');
    expect(body).not.toContain("<script");
  });

  it("lists files with size and date", async () => {
    const body = await (await get("/almalinux/10/x86_64/", await testDeps())).text();
    expect(body).toContain('href="/almalinux/10/x86_64/autark8s-selinux-0.1.0-1.el10.noarch.rpm"');
    expect(body).toContain("25.6 KiB");
    expect(body).toMatch(/\d{4}-\d\d-\d\d \d\d:\d\d UTC/);
    expect(body).toContain('href="/almalinux/10/x86_64/repodata/"');
  });

  it("redirects a folder path without slash", async () => {
    const res = await get("/almalinux?x=1", await testDeps());
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/almalinux/?x=1");
  });

  it("404 page for an empty folder", async () => {
    const res = await get("/nope/", await testDeps());
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('href="/"');
  });

  it("file 404 stays the origin's", async () => {
    const answer = new Response("origin 404", { status: 404 });
    const res = await get("/nope.rpm", await testDeps(async () => answer));
    expect(res).toBe(answer);
  });

  it("folder links round-trip an awkward key", async () => {
    const deps = await testDeps();
    const body = await (await get("/odd/", deps)).text();
    expect(body).toContain('href="/odd/a%20file%2B%25%C3%A9.txt"');
    expect(body).toContain("a file+%é.txt");
    expect(await (await get("/od%64/", deps)).text()).toContain('href="/odd/a%20file%2B%25%C3%A9.txt"');
  });

  it("HEAD on a folder", async () => {
    const res = await get("/almalinux/", await testDeps(), { method: "HEAD" });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(await res.text()).toBe("");
  });

  it("follows the list cursor", async () => {
    const listing = await listFolder(env.RPM, "many/", 2);
    expect(listing.files.map((f) => f.name)).toEqual([1, 2, 3, 4, 5].map((i) => `file-${i}.txt`));
  });

  it("escapes names", async () => {
    await env.RPM.put("x/<b>.txt", "x");
    const body = await (await get("/x/", await testDeps())).text();
    expect(body).toContain("&lt;b&gt;.txt");
    expect(body).not.toContain("<b>.txt");
  });

  it("fedora folder with only a .repo renders", async () => {
    const res = await get("/fedora/", await testDeps());
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('href="/fedora/autark8s.repo"');
  });

  it("caches folder pages", async () => {
    const deps = await testDeps();
    await get("/many/", deps);
    await env.RPM.delete("many/file-1.txt");
    expect(await (await get("/many/", deps)).text()).toContain("file-1.txt");
    await get("/many/", deps, { method: "POST" });
    expect(deps.seen.map((r) => r.method)).toEqual(["POST"]);
  });
});

describe("security.txt", () => {
  it("redirects to autark8s.org's without reaching the bucket", async () => {
    const deps = await testDeps();
    const res = await get("/.well-known/security.txt", deps);
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("https://autark8s.org/.well-known/security.txt");
    expect(deps.seen).toHaveLength(0);
  });
});
