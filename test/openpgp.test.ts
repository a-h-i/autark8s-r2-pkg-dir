// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

import { describe, expect, it } from "vitest";
import { formatFingerprint, primaryFingerprints } from "../src/openpgp";
import { fixtureText } from "./seed";

const AUTARK8S = "A734F363EC0E729E58E8C2650E4A66D49F2CE235";
const AHI = "A303FAF4752A529589164838DD65511C91377199";

describe("primaryFingerprints", () => {
  it("fingerprints of the autark8s key", async () => {
    expect(await primaryFingerprints(fixtureText("rpm/RPM-GPG-KEY-autark8s"))).toEqual([AUTARK8S]);
  });

  it("fingerprints of an RSA key with old-format headers", async () => {
    expect(await primaryFingerprints(fixtureText("keys/a-h-i.asc"))).toEqual([AHI]);
  });

  it("two certificates in one file", async () => {
    const both = fixtureText("rpm/RPM-GPG-KEY-autark8s") + "\n" + fixtureText("keys/a-h-i.asc");
    expect(await primaryFingerprints(both)).toEqual([AUTARK8S, AHI]);
  });

  it("garbage gives no fingerprints", async () => {
    expect(await primaryFingerprints("not a key")).toEqual([]);
    expect(
      await primaryFingerprints("-----BEGIN PGP PUBLIC KEY BLOCK-----\n\n!!!!\n-----END PGP PUBLIC KEY BLOCK-----"),
    ).toEqual([]);
  });
});

describe("formatFingerprint", () => {
  it("formats in groups", () => {
    expect(formatFingerprint(AUTARK8S)).toBe("A734 F363 EC0E 729E 58E8  C265 0E4A 66D4 9F2C E235");
  });
});
