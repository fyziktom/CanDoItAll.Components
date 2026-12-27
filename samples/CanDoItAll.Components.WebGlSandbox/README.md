# CanDoItAll.Components.WebGlSandbox

The WebGl Sandbox is a standalone Blazor app for exploring and validating generic WebGlLib scenes. Use it to inspect runtime behavior, asset fallbacks, interaction, export/import, and visual proof without adding 3D concerns to the standard component Sandbox.

## Routes

- `/` links to available proof pages.
- `/bindings` demonstrates [scene bindings](../../docs/webgl/scene-bindings.md) on two instances of one model
  and a separate insert. Switch the surface source, use mouse or keyboard, delay or reject a proposal, then
  inspect the event log and clear the bindings.
- `/tycoon-village` renders a domain-neutral tycoon-style village with primitive, mixed GLB, and high-detail GLB asset profiles, drag/move, motion, export/import, missing-asset fallback, and deterministic proof snapshots.
- `/asset-catalog` lists logical asset ids, variants, repository GLB mappings, primitive fallbacks, tags, and source metadata.

## Binding fixtures and checks

`wwwroot/geometry/assembly.glb` and `insert.glb` are original synthetic glTF 2.0 fixtures supplied for the
binding tests. They contain boxes, solid colors and a translation animation, with no external resources.
The accompanying synthetic input sequences live in the WebGlLib test project's `fixtures/gestures.json`.
These files belong to the sample and tests only.

Run the following from the repository root with Playwright Chromium installed. For a virtual directory,
append `--PathBase /preview` to the application arguments and open `/preview/bindings`.

```powershell
dotnet run --project samples/CanDoItAll.Components.WebGlSandbox --no-launch-profile -p:EnableHotReloadInRuntimeConfigDevFile=false -- --urls http://127.0.0.1:5219
```

In another terminal run the source probes. The load probe expects the root host.

```powershell
$url = 'http://127.0.0.1:5219/bindings'
foreach ($probe in 'picking-page','load-page','legacy-scene','transaction-page','control-page','control-stream','surface-page') {
    node "tools/webgllib/test-$probe.cjs" $url
    if ($LASTEXITCODE) {
        throw "Failed $probe"
    }
}
node tools/webgllib/test-surface-sources.mjs
node --test tools/webgllib/test-picking.mjs tools/webgllib/test-scene-transactions.mjs tools/webgllib/test-controls.mjs tools/webgllib/test-surfaces.mjs
```

## Run

```powershell
dotnet run --project samples/CanDoItAll.Components.WebGlSandbox/CanDoItAll.Components.WebGlSandbox.csproj
```

## Adding A Demo

Create a scene factory that returns `WebGlSceneModel`, add a page that hosts `WebGlSceneView`, and keep domain-specific mapping outside `CanDoItAll.Components.WebGlLib`.

## Asset Strategy

This sandbox is intentionally tuned and validated for large-screen proof work only. Do not spend bundle time on small-screen layout tuning until that becomes an explicit requirement.

`WebGlSandboxAssetCatalogFactory` maps the repository GLB inventory plus `3DModels/glb` into generic logical ids and supplies primitive fallbacks for every model category. Use `npm run webgllib:inventory-glb` to refresh `artifacts/webgl-scene-hardening/glb-inventory.json`.
