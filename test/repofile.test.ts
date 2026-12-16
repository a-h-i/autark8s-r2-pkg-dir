// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { findRepoFile, gpgKeyUrls } from "../src/repofile";
import { get, testDeps } from "./helpers";
import { fixtureText, seedBucket } from "./seed";

const FPR = "A734 F363 EC0E 729E 58E8  C265 0E4A 66D4 9F2C E235";

beforeEach(() => seedBucket(env.RPM));

describe("repo files", () => {
  it("finds the nearest .repo", async () => {
    expect(await findRepoFile(env.RPM, "almalinux/10/x86_64/")).toBe("almalinux/autark8s.repo");
    expect(await findRepoFile(env.RPM, "almalinux/")).toBe("almalinux/autark8s.repo");
  });

  it("none above root", async () => {
    expect(await findRepoFile(env.RPM, "odd/")).toBeUndefined();
  });

  it("reads gpgkey URLs", () => {
    expect(gpgKeyUrls(fixtureText("rpm/almalinux/autark8s.repo"))).toEqual([
      "https://rpm.autark8s.org/RPM-GPG-KEY-autark8s",
    ]);
    expect(gpgKeyUrls("[a]\ngpgkey=https://a/k1 https://a/k2\n")).toEqual(["https://a/k1", "https://a/k2"]);
    expect(gpgKeyUrls("[a]\ngpgkey = https://a/k1,https://a/k2\n")).toEqual(["https://a/k1", "https://a/k2"]);
  });

  it("folder page shows the snippet", async () => {
    const body = await (await get("/almalinux/10/x86_64/", await testDeps())).text();
    expect(body).toContain(
      "sudo curl -fsSLo /etc/yum.repos.d/autark8s.repo https://rpm.autark8s.org/almalinux/autark8s.repo",
    );
    expect(body).toContain("baseurl=https://rpm.autark8s.org/almalinux/$releasever/$basearch/");
    expect(body).toContain(FPR);
    expect(body).toContain(
      'href="https://github.com/a-h-i/autark8s/blob/main/ansible/ansible_collections/autark8s/host/roles/autark8s_repo/files/RPM-GPG-KEY-autark8s"',
    );
  });

  it("root shows the key block", async () => {
    const body = await (await get("/", await testDeps())).text();
    expect(body).toContain(FPR);
    expect(body).toContain('href="https://rpm.autark8s.org/RPM-GPG-KEY-autark8s"');
    expect(body).not.toContain("yum.repos.d");
  });

  it("keeps the dnf wording and no apt lines", async () => {
    const body = await (await get("/almalinux/", await testDeps())).text();
    expect(body).toContain("dnf checks both");
    expect(body).toContain("the copy autark8s ships to its hosts");
    expect(body).not.toContain("apt");
  });

  it("no snippet without a .repo", async () => {
    const body = await (await get("/odd/", await testDeps())).text();
    expect(body).not.toContain("yum.repos.d");
    expect(body).not.toContain(FPR);
  });

  it("a malformed gpgkey URL still renders the page", async () => {
    await env.RPM.put("almalinux/autark8s.repo", "[autark8s]\ngpgkey=https://rpm.autark8s.org/RPM-GPG-KEY-%zz\n");
    const res = await get("/almalinux/", await testDeps());
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Fingerprint unavailable.");
  });

  it("unreadable key says so", async () => {
    await env.RPM.put("RPM-GPG-KEY-autark8s", "garbage");
    const body = await (await get("/almalinux/", await testDeps())).text();
    expect(body).toContain("Fingerprint unavailable.");
  });
});
