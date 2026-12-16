# autark8s-r2-pkg-dir

A Cloudflare Worker that gives [autark8s](https://github.com/a-h-i/autark8s)'s public R2 package buckets browsable folder pages, in the [autark8s.org](https://autark8s.org) brand. The first bucket is `rpm`, served at <https://rpm.autark8s.org>.

The Worker runs on the bucket's hostname. A request for a folder (a path ending in `/`) gets a page: the folder's entries, the repository's `.repo` file with the command to add it and the signing key's fingerprint, and, in an RPM repository's architecture folder, its packages. `/.well-known/security.txt` redirects to <https://autark8s.org/.well-known/security.txt>. Every other request goes to the bucket's R2 custom domain untouched, so dnf gets exactly what R2 serves.

## Work on it

Tools are pinned with [mise](https://mise.jdx.dev): run `mise install --locked`, then:

| Task               | Does                                              |
| ------------------ | ------------------------------------------------- |
| `mise run install` | Installs the npm dependencies from `bun.lock`     |
| `mise run brand`   | Copies the brand files from `@autark8s/brand`     |
| `mise run check`   | Type-checks, checks formatting, lints the scripts |
| `mise run test`    | Runs the tests in workerd, with a local R2 bucket |
| `mise run dev`     | Serves the Worker locally                         |
| `mise run deploy`  | Deploys the Worker (CI does this on `main`)       |

## The brand

The pages use the files of [`@autark8s/brand`](https://www.npmjs.com/package/@autark8s/brand), a dependency pinned to an exact version in `package.json` and `bun.lock`. `mise run brand` (which `check`, `test`, `dev` and `deploy` run first) copies the 11 files the pages reference from `node_modules` into `public/_pkg-dir/brand/` and derives `public/_pkg-dir/tokens-light.css` from the `[data-theme="light"]` block of `tokens.css`. Neither is committed. To take a new brand version, change the pinned version and run `mise run install`.

## Deployment

CI deploys from `main` with an account API token holding Workers `Editor` for this Worker and _Zone › Workers Routes › Edit_ on `autark8s.org`: the secret `CLOUDFLARE_API_TOKEN` and the variable `CLOUDFLARE_ACCOUNT_ID`. Creating the Worker needs Workers `Admin`, so its first deploy is run by hand. If the Worker throws, the request goes to R2 as if the Worker weren't there, and the route is set to fail open, so requests also go to R2 once the plan's daily request limit is hit. Neither covers the Worker running out of CPU time or memory: that request gets an error.

## Checking a deploy

`scripts/compare-origin DIR` records the answers to the requests in `scripts/compare-urls.txt` (the key, the `.repo` files, the metadata, and a package as GET, HEAD, a range and a conditional request), without the headers that change per request. Record before a deploy and after it, and `diff -r` the two: only folder pages may differ.

## Licence

[MPL-2.0](LICENSE).
