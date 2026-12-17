// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

/** One public bucket served on its own hostname. */
export type Site = {
  host: string;
  /** Name of the bucket's R2 binding in the Worker's env. */
  bucket: string;
  kind: "rpm" | "deb";
  title: string;
  intro: string;
  /** Where a person checks the signing key's fingerprint against a copy autark8s publishes elsewhere. */
  keyCheck: string;
};

export const SITES: Site[] = [
  {
    host: "rpm.autark8s.org",
    bucket: "RPM",
    kind: "rpm",
    title: "autark8s RPM repository",
    intro:
      "Signed RPM packages autark8s installs on its hosts: the SELinux policy for its collectors, for AlmaLinux and Fedora.",
    keyCheck:
      "https://github.com/a-h-i/autark8s/blob/main/ansible/ansible_collections/autark8s/host/roles/autark8s_repo/files/RPM-GPG-KEY-autark8s",
  },
  {
    host: "deb.autark8s.org",
    bucket: "DEB",
    kind: "deb",
    title: "autark8s deb repository",
    intro: "Signed deb packages for the autark8s dev platform, for Debian and Ubuntu.",
    keyCheck:
      "https://github.com/a-h-i/autark8s/blob/main/ansible/ansible_collections/autark8s/host/roles/autark8s_repo/files/RPM-GPG-KEY-autark8s",
  },
];

export function siteFor(host: string): Site | undefined {
  return SITES.find((site) => site.host === host);
}
