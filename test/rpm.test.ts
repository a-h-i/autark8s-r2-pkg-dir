// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { env } from "cloudflare:test";
import { decompress } from "fzstd";
import { beforeEach, describe, expect, it } from "vitest";
import { parsePrimary, type RpmPackage } from "../src/rpm/primary";
import { primaryRef } from "../src/rpm/repomd";
import { compareEvr, rpmvercmp } from "../src/rpm/version";
import { get, testDeps } from "./helpers";
import { fixture, fixtureText, seedBucket } from "./seed";

const ARCH = "rpm/almalinux/10/x86_64/";
const PRIMARY = "282a9de9da79171d3c3531ea682f1843972491c380a53aaf91d7b4e15b6362c1";

async function seedMulti(): Promise<void> {
  const ref = primaryRef(fixtureText("multi/repomd.xml"))!;
  await env.RPM.put("multi/x86_64/repodata/repomd.xml", fixture("multi/repomd.xml"));
  await env.RPM.put(`multi/x86_64/${ref.href}`, fixture("multi/primary.xml.zst"));
  for (const v of ["0.1.0", "0.10.0", "0.2.0"]) await env.RPM.put(`multi/x86_64/demo-${v}-1.x86_64.rpm`, "rpm");
}

beforeEach(async () => {
  await seedBucket(env.RPM);
  await seedMulti();
});

describe("repodata", () => {
  it("primaryRef of the live repomd.xml", () => {
    expect(primaryRef(fixtureText(ARCH + "repodata/repomd.xml"))).toEqual({
      href: `repodata/${PRIMARY}-primary.xml.zst`,
      checksum: PRIMARY,
    });
  });

  it("parsePrimary of the live primary", () => {
    const xml = new TextDecoder().decode(decompress(fixture(`${ARCH}repodata/${PRIMARY}-primary.xml.zst`)));
    const packages = parsePrimary(xml);
    expect(packages).toHaveLength(3);
    expect(packages[0]).toEqual({
      name: "autark8s-selinux",
      arch: "noarch",
      epoch: "0",
      ver: "0.1.0",
      rel: "1.el10",
      summary: "SELinux policy for the collectors autark8s runs on a host",
      url: "https://autark8s.org",
      buildTime: 1796785417,
      size: 26168,
      href: "autark8s-selinux-0.1.0-1.el10.noarch.rpm",
    });
  });
});

describe("rpmvercmp", () => {
  it.each([
    ["1.0", "1.0", 0],
    ["1.0", "2.0", -1],
    ["2.0.1", "2.0", 1],
    ["1.0~rc1", "1.0", -1],
    ["1.0~rc1", "1.0~rc2", -1],
    ["1.0^git1", "1.0", 1],
    ["1.0^git1", "1.0.1", -1],
    ["010", "9", 1],
    ["a", "1", -1],
    ["1.el10", "1.el9", 1],
    ["1.0a", "1.0", 1],
  ])("rpmvercmp(%s, %s) has sign %i", (a, b, sign) => {
    expect(Math.sign(rpmvercmp(a, b))).toBe(sign);
  });

  it("compareEvr puts epoch first", () => {
    const pkg = (epoch: string, ver: string) => ({ epoch, ver, rel: "1" }) as RpmPackage;
    expect(compareEvr(pkg("1", "0.1"), pkg("0", "9.0"))).toBeGreaterThan(0);
    expect(compareEvr(pkg("", "1.0"), pkg("0", "1.0"))).toBe(0);
  });
});

describe("package view", () => {
  it("package page lists versions newest first", async () => {
    const body = await (await get("/multi/x86_64/", await testDeps())).text();
    const order = ["0.10.0-1", "0.2.0-1", "0.1.0-1"].map((v) => body.indexOf(`>${v}<`));
    expect(order.every((i) => i > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(body).toContain("Demo package &amp; friends");
  });

  it("package page for the live fixture", async () => {
    const body = await (await get("/almalinux/10/x86_64/", await testDeps())).text();
    expect(body).toContain("SELinux policy for the collectors autark8s runs on a host");
    expect(body).toContain("SELinux policy for the libvirt exporter on an autark8s host");
    expect(body).toContain('href="/almalinux/10/x86_64/autark8s-selinux-0.1.0-1.el10.noarch.rpm"');
    expect(body.split("autark8s-selinux-0.1.0-1.el10.noarch.rpm").length - 1).toBe(1);
    expect(body).toContain('href="/almalinux/10/x86_64/repodata/"');
  });

  it("uses the cached parse", async () => {
    const deps = await testDeps();
    await get("/multi/x86_64/", deps);
    const ref = primaryRef(fixtureText("multi/repomd.xml"))!;
    await env.RPM.delete(`multi/x86_64/${ref.href}`);
    await deps.cache.delete(new Request("https://rpm.autark8s.org/multi/x86_64/"));
    const body = await (await get("/multi/x86_64/", deps)).text();
    expect(body).not.toContain("Package metadata could not be read.");
    expect(body).toContain(">0.10.0-1<");
  });

  it("corrupt primary", async () => {
    const ref = primaryRef(fixtureText("multi/repomd.xml"))!;
    await env.RPM.put(`multi/x86_64/${ref.href}`, crypto.getRandomValues(new Uint8Array(64)));
    const res = await get("/multi/x86_64/", await testDeps());
    const body = await res.text();
    expect(res.status).toBe(200);
    expect(body).toContain("Package metadata could not be read.");
    expect(body).toContain('href="/multi/x86_64/demo-0.1.0-1.x86_64.rpm"');
  });
});
