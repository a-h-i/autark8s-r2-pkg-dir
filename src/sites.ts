// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

/** One public bucket served on its own hostname. */
export type Site = {
  host: string;
  /** Name of the bucket's R2 binding in the Worker's env. */
  bucket: string;
  kind: "rpm";
  title: string;
  intro: string;
};

export const SITES: Site[] = [
  {
    host: "rpm.autark8s.org",
    bucket: "RPM",
    kind: "rpm",
    title: "autark8s RPM repository",
    intro:
      "Signed RPM packages autark8s installs on its hosts: the SELinux policy for its collectors, for AlmaLinux and Fedora.",
  },
];

export function siteFor(host: string): Site | undefined {
  return SITES.find((site) => site.host === host);
}
