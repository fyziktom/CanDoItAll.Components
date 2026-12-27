# CanDoItAll.Components.WebGlLib

## Purpose

WebGlLib provides domain-neutral Blazor components and contracts for interactive 3D scenes. Use it when a product needs to display, select, move, inspect, or export scene objects and links, not merely embed a static model. Your application supplies the scene, assets, and domain behavior; WebGlLib supplies the browser rendering runtime and typed scene boundary.

## Quick start

Import the library, include its generated assets once, and render a `WebGlSceneModel` with `WebGlSceneView`:

```razor
@using CanDoItAll.Components.WebGlLib

@* App.razor *@
<head><WebGlLibHeadAssets /></head>
<body>
    <WebGlSceneView Scene="@scene" Options="@options" AriaLabel="Project scene" />
    <WebGlLibBodyAssets IncludeRuntimeAssets="true" IncludeSceneRuntimeAssets="true" />
</body>
```

Start with an application-owned `WebGlSceneModel` containing logical objects, links, and an asset catalog. The [WebGlLib-only sample](../../samples/CanDoItAll.Components.WebGlLibOnlyViewer/README.md) contains the smallest working primitive scene.

## Optional scene bindings

Set `Bindings` on the same `WebGlSceneView` to inspect and interact with a model. Omit the parameter to keep
the original behavior. A snapshot is scoped to one view and stays outside the exported v1 document.

```razor
<WebGlSceneView @ref="view" Scene="scene" Bindings="bindings" AriaLabel="Assembly" />

@code {
    private WebGlSceneView? view;
    private readonly WebGlSceneBindings bindings = new(1) {
        Picks = [new("A", WebGlPickPolicy.Mesh)],
        Inspection = new()
    };
}
```

Here `scene` contains an object with ID `A`. After `BindingChanged` reports `Applied`, use
`GetModelInfoAsync("A")` for node indices and clips or `HitTestAsync(xCss, yCss)` for a canvas-local hit.
Replace the snapshot with a higher revision to reconfigure it. Set it to null to release its resources.
The view cancels gestures and releases owned resources on disposal. Keep borrowed media alive until unbound.

See [scene bindings](../../docs/webgl/scene-bindings.md) for the identity and event contracts,
[transactions](../../docs/webgl/scene-transactions.md), [controls](../../docs/webgl/scene-controls.md)
and [material surfaces](../../docs/webgl/scene-surfaces.md). The
[interactive sample](../../samples/CanDoItAll.Components.WebGlSandbox/Components/Pages/Bindings.razor)
shows keyboard input, delayed acceptance, failure handling and cleanup.

## Project Type

- SDK: `Microsoft.NET.Sdk.Razor`
- Target framework(s): `net11.0`
- Validation command:

```powershell
dotnet build src/CanDoItAll.Components.WebGlLib/CanDoItAll.Components.WebGlLib.csproj
```

## References

Project references:

- `../CanDoItAll.Components.OverlayLib/CanDoItAll.Components.OverlayLib.csproj`

Framework references:

- None

Direct package references:

- `Microsoft.AspNetCore.Components.Web (11.0.1)`

## Architecture Notes

Keep shared UI reusable and typed. Use BaseLib for ordinary product UI, CanvasLib for graph/canvas surfaces, OverlayLib for floating windows, WebGlLib for WebGL concepts, and sandbox projects only for demos or proof.

The existing workbench surface remains node/edge oriented and continues to use:

- `WebGlWorkbench`
- `WebGlWorkbenchSurface`
- `window.CanDoItAll.webglWorkbench`

The generic scene layer is additive and uses:

- `WebGlSceneModel`, `WebGlSceneObject`, `WebGlSceneLink`, and `WebGlSceneProofSnapshot`
- `WebGlAssetCatalog`, `WebGlAssetVariant`, `WebGlAssetPerformanceHint`, and `IWebGlAssetCatalogProvider`
- `WebGlStatusSymbol` and `IWebGlSymbolPolicy`
- `WebGlScenePatch` and `WebGlObjectMotionCommand`
- `WebGlSceneView`
- `window.CanDoItAll.webglScene`

To include runtime assets:

```razor
<WebGlLibHeadAssets />
<WebGlLibBodyAssets IncludeRuntimeAssets="true" IncludeSceneRuntimeAssets="true" />
```

`IncludeRuntimeAssets` remains the backwards-compatible shorthand for the workbench runtime. Use `IncludeSceneRuntimeAssets` when a page hosts `WebGlSceneView`.

Minimal WebGlLib-only consumption is covered by `samples/CanDoItAll.Components.WebGlLibOnlyViewer`, which can reference this package and renders a primitive `WebGlSceneModel` without any `WebGlRunLib` dependency:

```powershell
dotnet build samples/CanDoItAll.Components.WebGlLibOnlyViewer/CanDoItAll.Components.WebGlLibOnlyViewer.csproj
dotnet build samples/CanDoItAll.Components.WebGlLibOnlyViewer/CanDoItAll.Components.WebGlLibOnlyViewer.csproj /p:UseComponentsWebGlLibPackage=true /p:ComponentsWebGlLibPackageVersion=0.6.0
```

## Image Display

`WebGlFloatImageView` draws raw sample planes (float or integer, little-endian, row zero at the top) fetched from
same-origin URLs, through a display window, gamma, inversion and smoothing, optionally as -ln(I / Iref) against a
reference plane, with masked and non-finite pixels marked. `WebGlImageWindowHistogram` bins a view's displayed values
and moves the window of the views it links to while its edges or the window are dragged; the page receives the window
when the drag ends. Both need only `<WebGlLibHeadAssets />` (their module is imported on demand):

```razor
<WebGlFloatImageView Id="plane" Source="@source" Window="@window" Gamma="@gamma" OnLoaded="Loaded" />
<WebGlImageWindowHistogram ViewId="plane" @bind-Window="window" ScaleRevision="@fits" />

@code {
    private WebGlImageSource source = new("plane-1", "/data/plane-1.bin", 1024, 768) { MaskUrl = "/data/mask-1.bin", Label = "signal" };
    private WebGlImageWindow? window;
    private int fits;

    private void Loaded(WebGlImageLoadResult result) { window = result.SuggestedWindow; fits++; }
}
```

Without WebGL2 the image is not drawn, but it is loaded, so statistics, the probe and the histogram keep working.
Browser proof: `window.CanDoItAll.webglImage.proof('#plane')`, `.readPixel('#plane', x, y)`, `.histogram(svg)`.
Sandbox: WebGlSandbox `/image-view`.

## Adding Assets

Place GLB/GLTF files under `wwwroot/assets`, add logical ids to an app-owned `WebGlAssetCatalog`, and provide primitive fallbacks for model categories that may be missing. Run:

```powershell
npm run webgllib:build-assets
npm run webgllib:verify-assets
```

The runtime loads GLB/GLTF assets asynchronously and renders fallback primitives when a model id or URI cannot be resolved. Asset variants support `primitive`, `model-low`, `model-medium`, and `model-high` quality tiers, with runtime selection by explicit object metadata or scene/runtime profile.

Use `WebGlModelImportOptions` on assets or variants to tune generic model import behavior: unit scale, fit mode, center mode, rotation/position offsets, double-sided material normalization, debug bounds, material visibility normalization, and tint disabling. Runtime diagnostics report empty scenes, mesh/material counts, zero or extreme bounds, invisible meshes, transparent materials, invalid transforms, and camera clipping risk.

Asset cache entries are state-local by default. Cached GLB/GLTF templates own their geometry, material, and texture disposal when the scene state is disposed; cloned/tinted model instances own cloned material objects but retain shared template texture maps unless a texture was explicitly cloned and marked owned. Use `assetCacheMode`, `assetCacheEntryCount`, `assetCacheHitCount`, `assetCacheMissCount`, `disposedTemplateCount`, `assetCachePendingDisposalCount`, `assetCacheDisposedPromiseCount`, `assetCacheDisposalErrorCount`, `disposedTextureCount`, and `retainedSharedTextureCount` to verify repeated import/profile/dispose behavior.

If a future runtime introduces a global or shared asset cache, it must keep a clear owner/ref-count boundary per cached template and expose the same pending-disposal and settled-disposal diagnostics. Shared cache hits may retain templates beyond one scene state, but they must not allow disposed scene instances to attach late-loaded models or hide unresolved disposal promises from diagnostics.

## Runtime Hardening

`WebGlSceneView` now exposes export/import, patch, object transform, detailed patch results, detailed motion methods, and proof snapshots that include browser-observed object positions. The JavaScript runtime supports drag-on-ground-plane for draggable objects, transform-only patches without full scene rebuilds, smooth render-layer motion, `auto`/`continuous`/`on-demand` render modes, idle render-loop sleeping, explicit resource ownership/disposal, model diagnostics, and create/runtime diagnostics.

External scene imports through `ImportSceneAsync`, `ImportSceneDetailedAsync`, `ImportSceneDocumentAsync`, and `ImportSceneDocumentDetailedAsync` update the browser runtime scene immediately and update `WebGlSceneView`'s component-local lifecycle key to the imported scene/options. They do not mutate parent-owned parameter state outside the component. If the parent re-renders with the exact scene key or scene id that the import replaced, the component treats those parameters as stale and preserves the imported runtime scene; a genuinely new parameter scene id or a parameter payload matching the imported scene can take over on the next render.

For scenes with at least 100 objects or 100 links, `WebGlSceneView` uses a compact parameter lifecycle key instead of serializing the full scene payload on every render. The compact key is based on scene id, scene/UI revisions, object/link/layer counts, asset catalog id/version, and the runtime key/options. Large-scene callers should increment `WebGlSceneModel.Revision` or `WebGlSceneUiState.Revision` for content changes and set `WebGlRuntimeOptions.RuntimeKey` when runtime configuration changes. `WebGlRuntimeBudgetProfiles.Small()`, `Medium()`, `Large()`, and `Stress()` provide named generic profiles; `Scene100()`, `Scene500()`, and `Scene1000Plus()` remain available for object-count-oriented budget selection.

`WebGlSceneDocument` is the generic save/load contract for scene layouts. It preserves scene data, runtime options, saved timestamp, source, metadata, and a deterministic content hash without adding storage providers or run semantics.

Use `WebGlSceneDocumentSerializer.Validate` for persisted documents and `WebGlSceneModelValidator` for live scenes. Scene objects are the canonical source for layer membership; layer `ObjectIds` are validated as view/grouping references and stale or duplicate layer entries are reported as warnings.

`WebGlSceneModel.Revision` is the canonical scene content and patch revision. `WebGlScenePatch` reducers resolve legacy payloads from `UiState.Revision` only when the top-level revision is zero, and successful mutating patches mirror the committed revision back to `UiState.Revision` for runtime compatibility. Scene content hashing uses `Scene.Revision` and ignores UI-only revision, hover, and selection state; document hashing still covers included UI state.

Patch diagnostics classify incremental updates as `transform-only`, `symbol-only`, `link-only`, `visual-replace`, `mixed-incremental`, `graph-structure`, or `scene-rebuild`. Use `fullSceneRebuildCount`, `transformOnlyPatchCount`, `symbolOnlyPatchCount`, `linkOnlyPatchCount`, `linkGeometryUpdateCount`, and `lastPatchClassification` to prove hot patch paths avoided full scene rebuilds.

Run the scene runtime audit before widening JavaScript changes:

```powershell
npm run webgllib:audit-scene-runtime-imports
npm run webgllib:audit-scene-runtime
npm run webgllib:test-resource-ownership
```

`WebGlSceneCommandBatch` and its command stages are render-command transport for the scene runtime. They may batch patches, motions, waits, and render-idle barriers, but they must not define run documents, replay lifecycle, scenario lifecycle, domain events, persistence providers, or domain action semantics.

`ApplyCommandBatchAsync` returns after commands are accepted by the browser runtime, so staged motions or barriers may still be scheduled. Its command result exposes `LifecycleState` and `Settled` so callers can distinguish `scheduled` work from a fully `settled` batch. Proof paths that need deterministic settled-state evidence should use `ApplyCommandBatchAndWaitAsync` or call `WaitForRuntimeIdleAsync` after normal apply and assert no runtime idle blockers remain.

`WebGlLib` remains a render substrate. Simulation clocks, run lifecycle, pathfinding, physics, persistence providers, economy rules, and domain semantics belong in `WebGlRunLib` or a consuming domain package.

## Related Docs

- [Repository overview](../../README.md)
- [Run-layer boundary](../../docs/webgl/run-layer-boundary.md)
- [Playback hosting and troubleshooting](../../docs/webgl/playback-hosting-and-troubleshooting.md)

## Continuous animation surface

For games and other consumers that own a custom frame loop, import `createAnimationSurface` and `THREE` from `/_content/CanDoItAll.Components.WebGlLib/js/animation-surface.js`. Pass a canvas and callbacks `{ frame(deltaSeconds, timeSeconds), visibilityChanged(visible), contextChanged(available), maximumPixelRatio }`. The returned object exposes `renderer`, `scene`, `camera`, `start()`, `stop()` and idempotent `dispose()`.

This additive low-level API does not change WebGlSceneView or workbench behavior. The surface owns scheduling, resize observation, visibility, context recovery notifications and disposal of resources attached to its scene. Consumers own simulation state and must dispose detached resources before surface disposal. `frame` runs synchronously before each render; use it for browser-local updates, not network roundtrips. A hidden page stops rendering; a resumed page has a zero first delta so suspension cannot advance its simulation.
