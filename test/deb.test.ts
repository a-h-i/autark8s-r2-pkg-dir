// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { env } from "cloudflare:test";
import { beforeEach, describe, expect, it } from "vitest";
import { parsePackages } from "../src/deb/packages";
import { compareDebVersions } from "../src/deb/version";
import { formatFingerprint, primaryFingerprints } from "../src/openpgp";
import { debDeps, debSite, getDeb } from "./helpers";
import { fixtureText, seedDeb } from "./seed";

const KEY_CHECK =
  "https://github.com/a-h-i/autark8s/blob/main/ansible/ansible_collections/autark8s/host/roles/autark8s_repo/files/RPM-GPG-KEY-autark8s";
const KEYRING = "/etc/apt/keyrings/autark8s.asc";

async function page(path: string): Promise<string> {
  const res = await getDeb(path, await debDeps());
  expect(res.status).toBe(200);
  return res.text();
}

describe("deb pages", () => {
  beforeEach(() => seedDeb(env.DEB));

  it("root shows the intro, the distributions and the key alone", async () => {
    const body = await page("/");
    const [fpr] = await primaryFingerprints(fixtureText("deb/autark8s.asc"));
    expect(body).toContain("autark8s deb repository");
    expect(body).toContain(debSite.intro);
    expect(body).toContain('href="/debian/"');
    expect(body).toContain('href="/ubuntu/"');
    expect(body).toContain('href="/autark8s.asc"');
    expect(body).toContain(formatFingerprint(fpr));
    expect(body).toContain(`href="${KEY_CHECK}"`);
    expect(body).toContain("apt checks the signature on the index");
    expect(body).not.toContain("dnf");
    expect(body).not.toContain("signed-by");
    expect(body).not.toContain("Add this repository");
  });

  it("a distribution's folder gives the key command and a source line per suite found in dists/", async () => {
    const body = await page("/debian/");
    expect(body).toContain(`sudo curl -fsSLo ${KEYRING} https://deb.autark8s.org/autark8s.asc`);
    expect(body).toContain(`deb [signed-by=${KEYRING}] https://deb.autark8s.org/debian trixie main`);
    expect(body).toContain(
      `echo &#39;deb [signed-by=${KEYRING}] https://deb.autark8s.org/debian trixie main&#39; | sudo tee /etc/apt/sources.list.d/autark8s.list`,
    );
    expect(body).toContain(`deb [signed-by=${KEYRING}] https://deb.autark8s.org/debian bookworm main`);
    expect(body).not.toContain("noble");
    expect(body).toContain('href="/debian/dists/"');
    expect(body).toContain('href="/debian/pool/"');
    expect(body).toContain(`href="${KEY_CHECK}"`);
  });

  it("another distribution lists its own suites only", async () => {
    const body = await page("/ubuntu/");
    expect(body).toContain("https://deb.autark8s.org/ubuntu noble main");
    expect(body).not.toContain("trixie");
  });

  it("a suite added to the bucket shows up without a code change", async () => {
    await env.DEB.put("debian/dists/forky/Release", "Suite: forky\n");
    expect(await page("/debian/")).toContain("https://deb.autark8s.org/debian forky main");
  });

  it("folders under a distribution give the same commands", async () => {
    for (const path of ["/debian/dists/", "/debian/dists/trixie/", "/debian/pool/main/a/"]) {
      const body = await page(path);
      expect(body).toContain(`sudo curl -fsSLo ${KEYRING}`);
      expect(body).toContain("debian trixie main");
    }
  });

  it("a suite's folder lists its packages, newest version first, linked to the pool", async () => {
    const body = await page("/debian/dists/trixie/");
    expect(body).toContain("<h2>Packages</h2>");
    expect(body).toContain('href="https://autark8s.org">autark8s-dev</a>');
    expect(body).toContain('href="/debian/pool/main/a/autark8s-dev/autark8s-dev_0.10.0_amd64.deb">0.10.0</a>');
    expect(body).toContain('href="/debian/pool/main/a/autark8s-tools/autark8s-tools_1.0.0_amd64.deb">1.0.0</a>');
    expect(body).toContain("Fixture development platform");
    expect(body).not.toContain("longer line");
    const order = ["0.10.0", "0.2.0", "0.1.0"].map((v) => body.indexOf(`autark8s-dev_${v}_amd64.deb">`));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order.every((i) => i > 0)).toBe(true);
    expect(body).toContain('href="/debian/dists/trixie/InRelease"');
    expect(body).toContain('href="/debian/dists/trixie/main/"');
  });

  it("each suite shows its own packages", async () => {
    const body = await page("/debian/dists/bookworm/");
    expect(body).toContain("autark8s-dev_0.1.0_amd64.deb");
    expect(body).not.toContain("autark8s-tools");
  });

  it("the architecture folder lists the packages too", async () => {
    const body = await page("/debian/dists/trixie/main/binary-amd64/");
    expect(body).toContain("autark8s-dev_0.10.0_amd64.deb");
    expect(body).toContain('href="/debian/dists/trixie/main/binary-amd64/Packages"');
    expect(await page("/debian/dists/trixie/main/")).not.toContain("<h2>Packages</h2>");
  });

  it("works without either of InRelease and Release.gpg", async () => {
    await env.DEB.delete("debian/dists/trixie/InRelease");
    await env.DEB.delete("debian/dists/trixie/Release.gpg");
    const body = await page("/debian/dists/trixie/");
    expect(body).toContain("autark8s-dev_0.10.0_amd64.deb");
    expect(await page("/debian/")).toContain("debian trixie main");
  });

  it("a suite without a Packages index has no package list", async () => {
    await env.DEB.delete("debian/dists/bookworm/main/binary-amd64/Packages");
    const body = await page("/debian/dists/bookworm/");
    expect(body).not.toContain("<h2>Packages</h2>");
  });

  it("an index with no packages says so", async () => {
    await env.DEB.put("debian/dists/bookworm/main/binary-amd64/Packages", "");
    const body = await page("/debian/dists/bookworm/");
    expect(body).toContain("This suite holds no packages.");
    expect(body).not.toContain("<th>Package</th>");
  });

  it("a failing read of the index still gives a page", async () => {
    const deps = await debDeps();
    const bucket = {
      list: (options: R2ListOptions) => env.DEB.list(options),
      get: (key: string) => env.DEB.get(key),
      head: async (key: string) => {
        if (key.endsWith("/Packages")) throw new Error("R2 failed");
        return env.DEB.head(key);
      },
    } as unknown as R2Bucket;
    const res = await getDeb("/debian/dists/trixie/", { ...deps, bucket });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Package metadata could not be read.");
  });

  it("shows a changed index at once, though the old one was cached", async () => {
    const deps = await debDeps();
    await getDeb("/debian/dists/trixie/", deps);
    const key = "debian/dists/trixie/main/binary-amd64/Packages";
    await env.DEB.put(key, fixtureText("deb/" + key).replace("autark8s-tools", "autark8s-other"));
    const again = await (await getDeb("/debian/dists/trixie/", await debDeps())).text();
    expect(again).toContain("autark8s-other");
  });

  it("escapes what the bucket holds", async () => {
    const hostile = [
      "Package: <script>alert(1)</script>",
      "Version: 1<i>&2",
      "Architecture: a&b",
      "Description: <img src=x onerror=alert(1)>",
      'Filename: pool/"><script>x</script>.deb',
      "Size: 1",
    ].join("\n");
    await env.DEB.put("debian/dists/trixie/main/binary-amd64/Packages", hostile + "\n");
    await env.DEB.put('debian/dists/x"<b>/Release', "Suite: x\n");
    for (const path of ["/debian/dists/trixie/", "/debian/"]) {
      const body = await page(path);
      expect(body).not.toContain("<script>alert");
      expect(body).not.toContain("<img src=x");
      expect(body).not.toContain("<i>&2");
      expect(body).not.toContain('"><script>x');
      expect(body).not.toContain("<b>");
    }
    expect(await page("/debian/dists/trixie/")).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(await page("/debian/")).toContain("x&quot;&lt;b&gt;");
  });

  it("an unreadable key says so", async () => {
    await env.DEB.put("autark8s.asc", "garbage");
    expect(await page("/debian/")).toContain("Fingerprint unavailable.");
  });

  it("an unknown folder is not found", async () => {
    expect((await getDeb("/nothing/", await debDeps())).status).toBe(404);
  });

  it("reads the key from its own bucket only", async () => {
    await env.RPM.put("autark8s.asc", "garbage");
    await env.DEB.delete("autark8s.asc");
    const body = await page("/debian/");
    expect(body).toContain("Fingerprint unavailable.");
  });
});

describe("an empty deb bucket", () => {
  beforeEach(async () => {
    const { objects } = await env.DEB.list();
    await env.DEB.delete(objects.map((object) => object.key));
  });

  it("renders the branded root without a key block", async () => {
    const res = await getDeb("/", await debDeps());
    const body = await res.text();
    expect(res.status).toBe(200);
    expect(body).toContain("<h1>autark8s deb repository</h1>");
    expect(body).toContain(debSite.intro);
    expect(body).toContain("/_pkg-dir/brand/wordmark-dark.svg");
    expect(body).not.toContain("Signing key");
    expect(body).not.toContain("<table");
  });

  it("a distribution folder is not found", async () => {
    expect((await getDeb("/debian/", await debDeps())).status).toBe(404);
  });
});

describe("deb passthrough", () => {
  beforeEach(() => seedDeb(env.DEB));

  it("sends the key, indexes and packages to the origin untouched", async () => {
    for (const path of [
      "/autark8s.asc",
      "/debian/dists/trixie/InRelease",
      "/debian/dists/trixie/main/binary-amd64/Packages",
      "/debian/pool/main/a/autark8s-dev/autark8s-dev_0.1.0_amd64.deb",
    ]) {
      const origin = new Response("origin");
      const deps = await debDeps(async () => origin);
      const res = await getDeb(path, deps, { headers: { range: "bytes=0-9" } });
      expect(res).toBe(origin);
      expect(deps.seen[0].url).toBe(`https://deb.autark8s.org${path}`);
      expect(deps.seen[0].headers.get("range")).toBe("bytes=0-9");
    }
  });

  it("redirects a folder without its slash", async () => {
    const res = await getDeb("/debian", await debDeps());
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/debian/");
  });
});

describe("Packages index", () => {
  it("reads the first line of the description and ignores stanzas without a name or version", () => {
    const found = parsePackages(
      "Package: a\nVersion: 1:2.0-1\nDescription: first\n second\nSize: 10\n\nPackage: b\n\nVersion: 3\n",
    );
    expect(found).toEqual([
      { name: "a", version: "1:2.0-1", arch: "", description: "first", homepage: "", filename: "", size: 10 },
    ]);
  });
});

describe("version order", () => {
  it.each([
    ["0.2.0", "0.10.0"],
    ["1.0~rc1", "1.0"],
    ["1.0", "1.0-1"],
    ["1.0-1", "1.0-2"],
    ["1.0", "1.0+b1"],
    ["1.9", "1:0.1"],
    ["1.0a", "1.0b"],
    ["1.0", "1.0a"],
    ["1.01", "1.1-0"],
  ])("%s is older than %s, or equal", (older, newer) => {
    const equal = older === "1.01";
    expect(Math.sign(compareDebVersions(older, newer))).toBe(equal ? 0 : -1);
    expect(Math.sign(compareDebVersions(newer, older))).toBe(equal ? 0 : 1);
  });
});
