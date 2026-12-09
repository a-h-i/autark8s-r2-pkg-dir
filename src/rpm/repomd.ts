// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { SaxesParser } from "saxes";

/** Where repomd.xml says the primary metadata is, and its checksum. */
export function primaryRef(repomdXml: string): { href: string; checksum: string } | undefined {
  const parser = new SaxesParser({ xmlns: true });
  let inPrimary = false;
  let inChecksum = false;
  let href = "";
  let checksum = "";
  parser.on("opentag", (tag) => {
    if (tag.local === "data") inPrimary = tag.attributes.type?.value === "primary";
    else if (inPrimary && tag.local === "location") href = tag.attributes.href?.value ?? "";
    else if (inPrimary && tag.local === "checksum") inChecksum = true;
  });
  parser.on("text", (value) => {
    if (inChecksum) checksum += value;
  });
  parser.on("closetag", (tag) => {
    if (tag.local === "checksum") inChecksum = false;
    if (tag.local === "data") inPrimary = false;
  });
  parser.write(repomdXml).close();
  return href && checksum ? { href, checksum: checksum.trim() } : undefined;
}
