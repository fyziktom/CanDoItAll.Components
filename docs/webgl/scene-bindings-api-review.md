# WebGlLib 0.6.0 scene bindings API review

## Summary and compatibility

`WebGlSceneView` accepts an optional `WebGlSceneBindings` snapshot. Hosts can inspect model nodes, handle
picks, preview controls, change material inputs and submit atomic scene edits. These operations can serve
a product viewer, a training simulator or a dashboard. Hosts choose what a control means and what to persist.
The existing object-level commands cannot address nodes within cloned models or acknowledge a temporary
gesture against a specific model generation.

## Migration

Update direct Components references together. Existing hosts can omit `Bindings` and keep their v1 scene
documents, picking policy and run playback. Hosts opting in should follow the
[revision and ownership rules](scene-bindings.md), release borrowed media after unbinding, and reject
events from replaced model instances. Deploy the matching static web assets alongside the assembly.

## Approval changes

- The C# surface and metadata capture the new typed descriptors, callbacks, queries and commands.
  Existing method signatures remain available.
- The scene facade adds `setBindings`, `getBindingDiagnostics`, `getModelInfo`, `hitTest`,
  `applyBindingBatch`, `acknowledgeControl` and `writeSurface`. The JS API and surface snapshots list these
  together. The [runtime map](js-runtime-module-map.md) describes the new modules in the package inventory.
- The action-kind snapshot, driver manifest and package dependencies are unchanged. Geometry and test
  gestures stay with the sample and test project.

## Verification

Run the [sandbox browser and Node probes](../../samples/CanDoItAll.Components.WebGlSandbox/README.md)
and `tools/webgllib/Test-RcCandidate.ps1`. Run `npm run webgl:validate-rc` to exercise the snapshot and
domain checks, isolated package restore for both consumers, and legacy playback in the browser.
Keep the validation summary, transcripts, observer JSON and artifact checksums with the local proof.
