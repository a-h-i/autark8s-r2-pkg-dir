// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Fingerprints of the primary keys in an armored OpenPGP file, per RFC 4880 (v4 keys only).

const BEGIN = /^-----BEGIN PGP PUBLIC KEY BLOCK-----$/;
const END = /^-----END PGP PUBLIC KEY BLOCK-----$/;

function dearmor(armored: string): Uint8Array[] {
  const blocks: Uint8Array[] = [];
  const lines = armored.split(/\r?\n/).map((line) => line.trim());
  for (let i = 0; i < lines.length; i++) {
    if (!BEGIN.test(lines[i])) continue;
    while (i < lines.length && lines[i] !== "") i++;
    let base64 = "";
    for (i++; i < lines.length && !END.test(lines[i]) && !lines[i].startsWith("="); i++) base64 += lines[i];
    try {
      blocks.push(Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)));
    } catch {
      // Not base64: not a key.
    }
  }
  return blocks;
}

type Packet = { tag: number; body: Uint8Array };

function packets(data: Uint8Array): Packet[] {
  const found: Packet[] = [];
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let i = 0;
  while (i < data.length) {
    const header = data[i++];
    if (!(header & 0x80)) break;
    let tag: number;
    let length: number;
    if (header & 0x40) {
      tag = header & 0x3f;
      const first = data[i];
      if (first < 192) {
        length = first;
        i += 1;
      } else if (first < 224) {
        length = ((first - 192) << 8) + data[i + 1] + 192;
        i += 2;
      } else if (first === 255 && i + 5 <= data.length) {
        length = view.getUint32(i + 1);
        i += 5;
      } else {
        break;
      }
    } else {
      tag = (header >> 2) & 0x0f;
      const type = header & 0x03;
      if (type === 0) length = data[i++];
      else if (type === 1 && i + 2 <= data.length) {
        length = view.getUint16(i);
        i += 2;
      } else if (type === 2 && i + 4 <= data.length) {
        length = view.getUint32(i);
        i += 4;
      } else if (type === 3) length = data.length - i;
      else break;
    }
    if (i + length > data.length) break;
    found.push({ tag, body: data.subarray(i, i + length) });
    i += length;
  }
  return found;
}

async function v4Fingerprint(body: Uint8Array): Promise<string> {
  const input = new Uint8Array(3 + body.length);
  input.set([0x99, body.length >> 8, body.length & 0xff]);
  input.set(body, 3);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-1", input));
  return [...digest]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

/** Uppercase hex fingerprints of every v4 primary key (tag 6) in the file, in file order; subkeys are left out. */
export async function primaryFingerprints(armored: string): Promise<string[]> {
  const keys = dearmor(armored)
    .flatMap(packets)
    .filter((packet) => packet.tag === 6 && packet.body[0] === 4 && packet.body.length <= 0xffff);
  return Promise.all(keys.map((packet) => v4Fingerprint(packet.body)));
}

/** Groups of four, with a wider gap in the middle, as GnuPG prints them. */
export function formatFingerprint(fingerprint: string): string {
  const groups = fingerprint.match(/.{1,4}/g) ?? [];
  return groups.slice(0, 5).join(" ") + "  " + groups.slice(5).join(" ");
}
