# Scene material surfaces

A `WebGlSurfaceBinding` gives a view-local source a set of material slots. Specify an authored node
selector, a zero-based mesh primitive on that node and a zero-based material slot. The default channel
is `Map`. Use `EmissiveMap` for a compatible material with nonzero emissive color and intensity.
A map multiplies the existing material color. Choose a white material for unmodified source colors.

## Send a small frame

This example assumes an existing interactive `WebGlSceneView` with a model named `A`. The sample
assembly has a plane at node 4. Bind the view with `@ref="view"` and `Bindings="bindings"`.
Call `PaintAsync` after `BindingChanged` reports `Surface` with code `Ready` for `tile`, or from a button
after the model has loaded. Use the same `CanDoItAll.Components.WebGlLib` namespace as the view.

```csharp
private WebGlSceneView view = default!;
private WebGlSceneBindings bindings = new(1) {
    Surfaces = [
        new("tile", WebGlSurfaceSource.Pixels, 2, 2, [
            new(new(new WebGlNodeRef("A", Index: 4)))
        ])
    ]
};

private async Task PaintAsync() {
    var diagnostics = await view.GetBindingDiagnosticsAsync()
        ?? throw new InvalidOperationException("Scene bindings are unavailable.");
    var source = diagnostics.Surfaces.Surfaces.Single(s => s.Id == "tile");
    var next = source.Identity with { Sequence = source.Identity.Sequence + 1 };
    var frame = new WebGlSurfaceFrame(source.Id, next, source.Width, source.Height);
    byte[] pixels = [
        255, 0, 0, 255,     0, 255, 0, 255,
        0, 0, 255, 255,     255, 255, 0, 255
    ];
    var result = await view.WriteSurfaceAsync(frame, pixels);
    if (result?.Success != true) {
        throw new InvalidOperationException(result?.Code ?? "Scene is unavailable.");
    }
}
```

The first row starts at the top left. Frames use tightly packed, straight-alpha RGBA8. Authored images
use sRGB. Offscreen targets use linear color and invert the vertical texture coordinate once. A borrowed
map supplies its UV channel, UV matrix, wrap modes and magnification filter. Destinations sharing a
source must agree on these settings. The wrapper rejects incompatible combinations.

## Select a producer

Change the source or dimensions by supplying a new snapshot with a higher `Revision`. Read the new
surface identity before writing. Each writer must increase `Sequence` monotonically for its generation.
For a stream, keep a local sequence counter and refresh the identity when bindings change. The example
above queries it for each individual button press.

| Source | How to update |
| --- | --- |
| `Pixels` | Supply exactly `4 * Width * Height` bytes as a separate array. A local JavaScript producer can use `CanDoItAll.webglScene.writeSurface(host, frame, bytes)` with a `Uint8Array`, a canvas host element for this view and the same camel-case frame fields. |
| `Canvas2D` | Give the first frame an explicit Blazor element reference, e.g. `frame with { Element = canvas }`. The element must be connected and have matching backing dimensions. After drawing, send a new frame without payload to request a refresh. |
| `Svg` | Set `frame.Svg` via a record initializer. The image is decoded locally. If the host has a content security policy, its image policy must permit the generated blob image. |
| `Video` | Register a connected, readable element once by setting `Element`. Wait until the current frame and its intrinsic dimensions are available. Start playback in the host. Frame notifications drive the existing scene scheduler. Pause and end drain pending work. |
| `RenderTarget` | Supply `IncludedObjectIds` on the binding. The first draw renders these objects with the view camera. Send a new frame without payload to refresh after the source or camera changes. No included object may also be a surface destination. |

The SVG subset accepts the SVG namespace and a flat list of up to 128 rectangles, circles and ellipses.
Use numeric coordinates and sizes, a numeric `viewBox`, opacity or fill opacity, and solid fills.
The wrapper rejects arbitrary markup, active content, references, styles, DTDs and entities. The input
limit is 16,384 characters. A minimal example follows.

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2">
  <rect x="0" y="0" width="2" height="2" fill="#fff" />
  <circle cx="1" cy="1" r=".7" fill="#f00" />
</svg>
```

## Limits and lifetime

- A view allows 16 sources, 32 destinations per source and 32 included objects per target. Each side
  is limited to 512 pixels and the device texture limit. `ByteLimit` can lower the per-frame ceiling
  of 1,048,576 bytes. Host transport limits still apply. Use small uploads such as 16 × 16 on a
  server connection. Prefer a local canvas or video for frequent large changes.
- Two simultaneous .NET writes per view are permitted. An excess write returns `CapacityExceeded`.
  One pending pixel frame per source can be overwritten before the next draw. SVG processing holds at
  most one active decode and the latest replacement. The diagnostics expose accepted bytes,
  coalescing, stale requests, active listeners and allocations. `ActiveBytes` estimates pixel storage
  in RGBA8 equivalents including scratch images and depth buffers. Driver allocations can differ.
- `Accepted` means the runtime queued the input. `Applied` reports the first successful handoff to the
  render pass or recovery after a failure. Inspect `PresentedSequence` after a successful visual idle
  wait to confirm a static frame. Live video blocks visual idle while playing. A stale identity,
  unsupported channel or malformed frame leaves the previous good image intact.
- Only the first registration needs a DOM reference. Keep the source connected, readable and scoped
  to one active view. A failed decode or unreadable frame reports `SourceFailed`. After context loss,
  the runtime restores retained data and signals `ReplayRequired` if it needs a fresh frame. Send a
  new frame after a runtime stop to resume updates.
- Remove a destination in a higher revision to restore its original map. Removing the last destination
  means omitting that entire binding. An empty snapshot or `Bindings = null` also releases all sources.
  The host still owns its elements, playback, streams and tracks. Stop any host-created media tracks
  when the host is disposed. Surface state is separate from scene document export.
