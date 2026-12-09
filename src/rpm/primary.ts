// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { SaxesParser } from "saxes";

export type RpmPackage = {
  name: string;
  arch: string;
  epoch: string;
  ver: string;
  rel: string;
  summary: string;
  url: string;
  buildTime: number;
  size: number;
  href: string;
};

const TEXT = new Set(["name", "arch", "summary", "url"]);

/** The packages in a primary.xml; only each package's own fields, not its <format>. */
export function parsePrimary(xml: string): RpmPackage[] {
  const packages: RpmPackage[] = [];
  const parser = new SaxesParser({ xmlns: true });
  const stack: string[] = [];
  let pkg: RpmPackage | undefined;
  let text = "";
  parser.on("opentag", (tag) => {
    stack.push(tag.local);
    const attr = (name: string) => tag.attributes[name]?.value ?? "";
    if (stack.length === 2 && tag.local === "package" && attr("type") === "rpm") {
      pkg = { name: "", arch: "", epoch: "0", ver: "", rel: "", summary: "", url: "", buildTime: 0, size: 0, href: "" };
    } else if (pkg && stack.length === 3) {
      text = "";
      if (tag.local === "version")
        Object.assign(pkg, { epoch: attr("epoch") || "0", ver: attr("ver"), rel: attr("rel") });
      else if (tag.local === "time") pkg.buildTime = Number(attr("build"));
      else if (tag.local === "size") pkg.size = Number(attr("package"));
      else if (tag.local === "location") pkg.href = attr("href");
    }
  });
  parser.on("text", (value) => {
    if (pkg && stack.length === 3) text += value;
  });
  parser.on("closetag", (tag) => {
    if (pkg && stack.length === 3 && TEXT.has(tag.local)) (pkg as Record<string, unknown>)[tag.local] = text.trim();
    if (pkg && stack.length === 2 && tag.local === "package") {
      packages.push(pkg);
      pkg = undefined;
    }
    stack.pop();
  });
  parser.write(xml).close();
  return packages;
}
