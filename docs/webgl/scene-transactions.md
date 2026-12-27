# Node, attachment and animation transactions

`WebGlSceneView` keeps the v1 document separate from its optional `WebGlSceneBindings`. Publish a new
snapshot with a higher revision to persist desired node and attachment settings in the host. An unchanged
field retains its live value. Clearing the snapshot releases the live state. Commands are scoped to the
current view and model generations.

## A batch using public contracts

Use `CanDoItAll.Components.WebGlLib` and bind a scene with two loaded objects named A and C.
Call the following method after the models and their bindings are ready. The sample uses the synthetic
assembly and insert from the [sandbox](../../samples/CanDoItAll.Components.WebGlSandbox/Components/Pages/Bindings.razor).
Release any preview controlling node 1 before using the example.

```csharp
static async Task ApplyAsync(WebGlSceneView view) {
    var a = await view.GetModelInfoAsync("A");
    var c = await view.GetModelInfoAsync("C");
    if (a is not { Status: "Ready" } || c is not { Status: "Ready" }) {
        throw new InvalidOperationException("Both instances must be ready.");
    }

    var generations = new Dictionary<string, long> {
        ["A"] = a.Identity.Generation,
        ["C"] = c.Identity.Generation
    };
    var angle = Math.PI / 2;
    var turn = new WebGlQuaternion(0, 0, Math.Sin(angle / 2), Math.Cos(angle / 2));
    var offset = new WebGlNodePose(Position: new(0, 0.9, 0.2), Scale: new(3, 3, 3));
    var request = new WebGlBindingBatch(Guid.NewGuid().ToString("N"), a.Identity.Epoch, a.Identity.Revision,
        generations, [
            new(Node: new(new("A", 1), Rotation: turn, Space: WebGlNodeSpace.Rest)),
            new(Node: new(new("A", 5), Visible: false)),
            new(Node: new(new("A", 4), Material: new(Emissive: "#336699", EmissiveIntensity: 0.5))),
            new(Attachment: new(new("C", 1), new("A", 9), Offset: offset)),
            new(Clip: new("A", WebGlClipAction.Play, Name: "Slide", Hold: true))
        ]);
    var result = await view.ApplyBindingBatchAsync(request);
    if (result?.Success != true) {
        throw new InvalidOperationException(result?.Code ?? "Unavailable");
    }
}
```

Supply every endpoint's generation. Retry the same request with the same ID only when checking a previous
outcome. A different payload requires a fresh ID. A successful result means the runtime applied the group
and requested a render. A rejected group leaves the scene unchanged. Inspect `Operations` for individual
statuses. Use separate requests for sequential clip commands on the same object.

## Poses and appearance

Select one authored node by glTF source index, canonical index path or exact unique name. Duplicate names
require an index or path. `Root: true` targets the rendered model group for node changes, including primitives.
A node's position uses its actual parent's coordinates. Rotations are unit quaternions in X, Y, Z, W order.
The runtime normalizes finite nonzero quaternions. Scale is dimensionless and must have three nonzero axes.

- `Local` writes absolute channels. A local pivot keeps its parent-space location as orientation or scale changes.
- `Rest` computes a local delta from the original pose on every update, so repeated previews do not accumulate.
  For column vectors the transform is `Mrest T(d) T(p) R S T(-p)`. Row-vector libraries such as
  `System.Numerics` reverse the multiplication order and transpose each matrix.
- `World` converts through the inverse parent matrix. Nonrepresentable shear and singular transforms return
  `UnsupportedTransform`. Keep related world changes in separate batches when the parent frame also changes.

Omitted fields remain under their current owner. Each primitive and material slot is zero-based. The defaults
select the first primitive and first slot. Colors use six-digit sRGB hex, emissive intensity is nonnegative,
opacity is in [0, 1]. `WebGlNodeReset` restores an individual field, pose, slot, node or model. To reset a slot
other than the first, pass `Material: new(Primitive: 1, Slot: 0), Reset: WebGlNodeReset.Material`. Surface maps
have independent lifetimes. Removing a node tint leaves a bound map intact.

## Mounts and clips

An attachment endpoint with `Root: true` means the controllable outer scene group. Indexed mounts include
the visual model's import scale, origin and rotation. Use `new WebGlAttachment(child, parent, Offset: pose)`
for snap or `KeepWorld: true` for an offset that preserves the existing world pose. With column vectors the
derived root is `parentWorld × offset × inverse(childMountRelativeToRoot)`. The scene document retains the
base pose while the attachment drives rendering, picking and dependent transforms. Rejecting cycles, a second
parent and simultaneous root motion prevents competing writes.

Use `new WebGlAttachment(child)` to detach at the current pose or `RestorePrior: true` to restore the pose
captured before attachment. Detaching writes the resulting root transform into the scene's base pose. Parent
removal preserves surviving child poses. The existing root scale range starts at 0.01 per axis. A new
attachment outside that range or requiring shear fails. If a later animated endpoint becomes unrepresentable,
the runtime detaches the child at its last valid pose and reports `UnsupportedTransform`.

One embedded clip can own a model's animated channels at a time. Start by source index or unique name.
`Loop` repeats indefinitely, `Hold` retains the final sample of a finite play. Zero-duration clips are rejected.
`Seek` accepts seconds and clamps to the clip interval. `Speed` accepts a positive multiplier. `Pause` releases
frame demand and `Resume` continues from that sample. A completed held action requires a fresh `Play` to restart.
`Stop` restores the pre-animation pose and frees mixer state. A clip may translate a node while a separate
control rotates it. Overlapping transform channels return `Conflict`. Finite completion raises one
`ClipFinished` event with the object and clip index. A looping clip blocks visual idle while advancing.

## Reproduce the checks

From the repository root, `node --test tools/webgllib/test-scene-transactions.mjs` runs the bundled loader,
clone, pose and mixer checks entirely in memory. With the WebGlSandbox running locally, execute
`node tools/webgllib/test-transaction-page.cjs http://127.0.0.1:5206/bindings` using the actual local port.
An optional second argument names an ignored output directory for the before, after and seek images.
