# autark8s-r2-pkg-dir

A Cloudflare Worker that gives [autark8s](https://github.com/a-h-i/autark8s)'s public R2 package buckets browsable folder pages, in the [autark8s.org](https://autark8s.org) brand. It serves two sites, each on its bucket's hostname and reading only that bucket:

| Site                       | Bucket | Holds                                                                |
| -------------------------- | ------ | -------------------------------------------------------------------- |
| <https://rpm.autark8s.org> | `rpm`  | RPM repositories, `<distribution>/` folders with a `.repo` file each |
| <https://deb.autark8s.org> | `deb`  | apt repositories: `autark8s.asc` (the key) and `debian/`, `ubuntu/`  |

A request for a folder (a path ending in `/`) gets a page: the folder's entries, how to add the repository, the signing key's fingerprint, and the packages. Every other request goes to the bucket's R2 custom domain untouched, so dnf and apt get exactly what R2 serves. `/.well-known/security.txt` redirects to <https://autark8s.org/.well-known/security.txt>.

## What a page shows

- **rpm:** in a folder with a `.repo` file, or under one, the file and the command that installs it, then the signing key at the URL in its `gpgkey=` line. In an architecture folder (one with `repodata/`), the packages from the repository metadata. The root shows the key alone.
- **deb:** each distribution folder (`debian/`, `ubuntu/`) is an apt repository with `dists/<codename>/` suites, `main` as the component, and `pool/`. In a distribution's folder and under it, the command that fetches `autark8s.asc` to `/etc/apt/keyrings/autark8s.asc` and a `deb [signed-by=...]` line for each suite found in the bucket's `dists/` folder, then the signing key. In a suite's folder and in its `main/binary-amd64/` folder, the packages and versions from the uncompressed `Packages` index. The root shows the key alone. A page does not depend on `InRelease` or `Release.gpg` being there.

Each site sets where a person checks the key's fingerprint, in `src/sites.ts`; the key's fingerprint is read from the site's own bucket.

## Work on it

Tools are pinned with [mise](https://mise.jdx.dev): run `mise install --locked`, then:

| Task               | Does                                              |
| ------------------ | ------------------------------------------------- |
| `mise run install` | Installs the npm dependencies from `bun.lock`     |
| `mise run brand`   | Copies the brand files from `@autark8s/brand`     |
| `mise run check`   | Type-checks, checks formatting, lints the scripts |
| `mise run test`    | Runs the tests in workerd, with local R2 buckets  |
| `mise run dev`     | Serves the Worker locally                         |
| `mise run deploy`  | Deploys the Worker (CI does this on `main`)       |

## The brand

The pages use the files of [`@autark8s/brand`](https://www.npmjs.com/package/@autark8s/brand), a dependency pinned to an exact version in `package.json` and `bun.lock`. `mise run brand` (which `check`, `test`, `dev` and `deploy` run first) copies the 11 files the pages reference from `node_modules` into `public/_pkg-dir/brand/` and derives `public/_pkg-dir/tokens-light.css` from the `[data-theme="light"]` block of `tokens.css`. Neither is committed. To take a new brand version, change the pinned version and run `mise run install`.

## Deployment

CI deploys from `main` with an account API token holding Workers `Editor` for this Worker and _Zone › Workers Routes › Edit_ on `autark8s.org`: the secret `CLOUDFLARE_API_TOKEN` and the variable `CLOUDFLARE_ACCOUNT_ID`. Creating the Worker needs Workers `Admin`, so its first deploy is run by hand. If the Worker throws, the request goes to R2 as if the Worker weren't there, and the route is set to fail open, so requests also go to R2 once the plan's daily request limit is hit. Neither covers the Worker running out of CPU time or memory: that request gets an error.

## Dependency updates

The `renovate` workflow runs [Renovate](https://docs.renovatebot.com) daily with `renovate.json`: it opens a pull request for each newer version of the npm packages, the mise tools and the GitHub Actions, and keeps the Dependency Dashboard issue, where ticking a box starts a run. Nothing merges by itself, and merging to `main` deploys. It acts as a GitHub App installed on this repository: the variable `RENOVATE_APP_CLIENT_ID` and the secret `RENOVATE_APP_PRIVATE_KEY`.

## Test fixtures

`test/fixture/rpm/` is a copy of the live RPM repository (`mise run fixture` refreshes it). `test/fixture/deb/` is a small apt repository: `mise run fixture-deb` rebuilds it with `scripts/make-deb-fixture`, which signs it with a key generated for the run and thrown away, so the fixture holds no real key.

## Checking a deploy

`scripts/compare-origin DIR` records the answers to the requests in `scripts/compare-urls.txt` (the key, the `.repo` files, the metadata, and a package as GET, HEAD, a range and a conditional request), without the headers that change per request. Record before a deploy and after it, and `diff -r` the two: only folder pages may differ.

## Licence

[MPL-2.0](LICENSE).
