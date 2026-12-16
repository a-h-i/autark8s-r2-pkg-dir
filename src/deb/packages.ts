// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

export type DebPackage = {
  name: string;
  version: string;
  arch: string;
  description: string;
  homepage: string;
  filename: string;
  size: number;
};

/** The packages in a Packages index: stanzas of "Field: value" lines, continuation lines left out, and a description cut to its first line. */
export function parsePackages(text: string): DebPackage[] {
  const packages: DebPackage[] = [];
  for (const stanza of text.split(/\r?\n\s*\r?\n/)) {
    const fields = new Map<string, string>();
    for (const line of stanza.split(/\r?\n/)) {
      const match = line.match(/^([^\s:][^:]*):\s*(.*)$/);
      if (match) fields.set(match[1].toLowerCase(), match[2].trim());
    }
    const name = fields.get("package");
    const version = fields.get("version");
    if (!name || !version) continue;
    packages.push({
      name,
      version,
      arch: fields.get("architecture") ?? "",
      description: fields.get("description") ?? "",
      homepage: fields.get("homepage") ?? "",
      filename: fields.get("filename") ?? "",
      size: Number(fields.get("size")) || 0,
    });
  }
  return packages;
}
