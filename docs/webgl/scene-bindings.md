# Scene bindings

Use [WebGlSceneView](../../src/CanDoItAll.Components.WebGlLib/README.md) with its existing head and body
assets. The [sandbox page](../../samples/CanDoItAll.Components.WebGlSandbox/Components/Pages/Bindings.razor.cs)
uses the same public library as a consumer. It keeps keyboard targets and a bounded status log outside the canvas.

## State and identity

The host owns the v1 scene document, the desired `WebGlSceneBindings` and any value it wants to persist.
The view owns loaded instances, previews, capture, playback and GPU resources. None of that transient state
enters exported scene JSON. Binding changes are independent of the compact scene key, including after import.

- Omit `Bindings` for the original behavior. To enable bindings, pass an immutable snapshot with a nonnegative
  JS-safe revision. Replace the snapshot and its changed collections together. IDs use ordinal case-sensitive
  comparison. Identical replays do nothing. Changed content under the same revision conflicts.
- Increase the revision to change descriptors. Fields left unchanged retain live values on the same instance.
  While a new model loads, an installed configuration can keep serving unrelated gestures. A model replacement
  invalidates its old generation. Reacquire the metadata before sending more work.
- An empty snapshot with a higher revision removes descriptors. Null disables the feature and releases the view's
  binding state. Re-enabling creates a new epoch. Disposing the component releases the owned renderer.
- Every new event carries an epoch, revision, generation and sequence. A generation of zero denotes a view-wide
  event or absent instance. Use the identity supplied by the relevant query, event or surface status.
  Discard responses from a replaced view or target. Do not key pending replies by node name alone.

`BindingChanged` reports `Ready` for an instance and `Applied` for a committed snapshot. Accepted work can
still be waiting on loads or upload. Installation waits up to 30 seconds. `Presented` follows a draw.
`ClipFinished` is a separate playback event. Inspect `Failed` codes and refresh after `Invalidated` or
`ReplayRequired`. Queries and commands can return null before the runtime is available. Invalid .NET arguments
throw before interop. Browser command failures return a result with a code. Interop exceptions retain their
operation key. Use `GetBindingDiagnosticsAsync` to inspect captures, proposals, overrides, clips and surface
usage. The scene's idle observer includes pending installation and visual work.

## Model selection and picking

Call `GetModelInfoAsync(objectId)` and check `Status`. On `Ready` the metadata contains authored source
indices, paths, parent links, original names, rest and current local poses, material slots and clip channels.
Load a GLB variant for authored nodes. A primitive can be addressed with `Root: true`. Each `WebGlNodeRef`
selects exactly one of root, index, path or unique original name. For example, the sample's `new WebGlNodeRef("A", 2)`
and `new WebGlNodeRef("A", Path: "/0/1/2")` resolve to the same child. Duplicate names return
`AmbiguousNode`. Selectors are scoped to one object even when it shares a URI with another object.

| Pick policy | Behavior |
| --- | --- |
| BoundingBox | Uses the existing helper volume. Also the default for unconfigured objects. |
| None | Excludes the object. |
| Mesh | Tests visible geometry including geometry outside the original helper. |
| NamedNodes | Retargets descendants to the closest selected ancestor. Set `BlockOccluded` to let other visible meshes on that model block the hit. |
| CustomColliders | Tests local boxes (full extents), spheres or explicit mesh proxies. A proxy can be hidden. |

Use `HitTestAsync(xCss, yCss)` with canvas-local CSS pixels measured from the upper left. Subtract the canvas
rectangle's left and top from client coordinates. DPR is already handled. A miss or zero area returns null.
The nearest world-space distance wins, then higher priority, ordinal object ID, source index and triangle.
`Target` determines the local coordinate frame. `Leaf` identifies the actual mesh node where available.
Normals use the inverse transpose of the transform, preserving the authored face direction under reflection.
Deforming meshes omit the face normal. Missing UVs and mesh-only fields on analytic shapes remain null.
For child transitions, enable `NotifyNodeHover` and handle `PointerChanged`.

## Camera, units and live updates

`Inspection = new()` enables close inspection with a near plane of 0.01 and a minimum orbit distance of 0.1.
Provide finite ordered limits for camera distance, polar angles, zoom and clipping. Perspective requires a
positive near plane. Replace negative orthographic limits when switching back to perspective.
Positions and distances use scene units, rotations use radians or normalized XYZW quaternions, time uses
seconds, and UV coordinates are normalized. The default camera limits remain in effect without inspection.

- [Node, attachment and animation transactions](scene-transactions.md) shows how to call
  `ApplyBindingBatchAsync` with current generations. Use up to 256 operations. An exact retry returns the
  original outcome while it remains in the 64-request cache.
- [Controls](scene-controls.md) covers all eight behaviors. Confirm or reject a terminal proposal with
  `AcknowledgeControlAsync`. Persist accepted values in the next host snapshot.
- [Material surfaces](scene-surfaces.md) covers the five sources and `WriteSurfaceAsync`. Respect the
  host's transport ceiling, release borrowed media only after detaching it, and resubmit frames on replay requests.
