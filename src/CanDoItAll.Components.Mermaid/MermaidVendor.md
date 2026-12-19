# Mermaid vendor assets

The component ships the official Mermaid 13.0.0 browser ESM distribution from npm.
The minified entry point dynamically resolves the top-level modules under
`dist/chunks`. The nested `esm` tree belongs to the unminified distribution.

Run `npm ci`, then `npm run assets:vendor` from the repository root. Review any
obsolete chunks, the license and third-party notices. Run `npm run assets:verify`
to compare the installed sources with the files shipped by the package.
