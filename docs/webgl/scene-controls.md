# Scene controls

`WebGlSceneView.Bindings` enables picking and local control previews. The original scene document never stores
gesture state, browser resources or acknowledgements. The [bindings sample](../../samples/CanDoItAll.Components.WebGlSandbox/Components/Pages/Bindings.razor)
uses the public component, two instances of the same assembly and eight native keyboard controls.

## Bind a control

The following component expects a scene with object A and authored node 3. Choose a pick policy that reports the
input node as the logical target. `Mesh` picks individual meshes. Use `NamedNodes` for a parent and its subtree.
Use an object-root selector for a broad pick. The optional preview can address a different node.

```razor
@using CanDoItAll.Components.WebGlLib

<button type="button" @ref="pad" aria-label="Press pad">Press pad</button>
<output aria-live="polite">@status</output>
<WebGlSceneView @ref="view" Scene="Scene" Bindings="bindings" ControlChanged="Control" />

@code {
    [Parameter, EditorRequired]
    public WebGlSceneModel Scene { get; set; } = default!;

    private readonly WebGlNodeRef target = new("A", 3);
    private ElementReference pad;
    private WebGlSceneView? view;
    private WebGlSceneBindings? bindings;
    private string status = "Released";

    protected override void OnAfterRender(bool firstRender) {
        if (!firstRender) {
            return;
        }
        bindings = new(1) {
            Picks = [new("A", WebGlPickPolicy.Mesh)],
            Controls = [
                new WebGlControl("pad", target, WebGlControlKind.MomentaryButton) {
                    KeyboardElement = pad,
                    Preview = new(target, WebGlPreviewKind.Translate, new(0, 0, -1), 0.15)
                }
            ]
        };
        StateHasChanged();
    }

    private async Task Control(WebGlControlEventArgs input) {
        status = input.Proposed.Active == true ? "Pressed" : "Released";
        if (input.Phase != WebGlControlPhase.End || view is null) {
            return;
        }
        var result = await view.AcknowledgeControlAsync(
            new(input.BindingId, input.GestureId, input.Identity, Accepted: true));
        if (result?.Success != true) {
            status = result?.Code ?? "Unavailable";
        }
    }
}
```

Set `KeyboardElement` after rendering the referenced button. It must be a connected, dedicated button in the same
document. Give it an accessible name, visible focus and current value. Mirror disabled state in the button markup.
The browser consumes recognized keys only while that button has focus. Keep a host path for activation when the
renderer is unavailable. Keyboard and pointer use the same reducer, command identity and acceptance rules.

## Inputs, units and previews

| Kind | Authoritative value and configuration | Keyboard |
| --- | --- | --- |
| `MomentaryButton` | `Active` starts false. Down presses, release anywhere or cancellation releases. | Hold Space or Enter |
| `ToggleSwitch` | `Active` inverts once on release over the original input. | Space or Enter |
| `RotaryKnob` | `Scalar` in the inclusive range. `Gain` converts radians to value units. Optional `Step` quantizes. | Arrows, Home, End |
| `RotaryEncoder` | Integer `Scalar`, signed total `StepDelta` per gesture. Set positive `Step` in radians per detent. | Arrows |
| `SteppedSelector` | Integer `Scalar` from zero to `Count - 1`. Set `Step` in radians, at least two positions and optional `Wrap`. | Arrows, Home, End |
| `LinearSlider` | Bounded `Scalar` from displacement along local `Axis`. Optional `Step` quantizes. | Arrows, PageUp, PageDown, Home, End |
| `Lever` | Bounded angular `Scalar`. `Spring` returns the preview to `Neutral` immediately. End carries the last proposed angle. | Arrows, Home, End |
| `TouchSurface` | `Point` carries raw UV clamped to [0,1]. `CancelOutside` opts into cancellation. | Arrows step the point, Space or Enter activates |

Use `new WebGlControlValue(Active: true)`, `new WebGlControlValue(Scalar: 0.5)` or
`new WebGlControlValue(Point: new(0.25, 0.75))` to supply the matching value. An omitted value starts at false,
zero, the spring neutral or the center of the UV range. The default scalar range is [0,1].
`WebGlControlPreview` maps values into the authored node frame. `Translate` uses local lengths.
`Rotate` uses radians and an optional local pivot, preserving that pivot in parent space.
`Point` uses `Axis` and `SecondAxis` for U and V. All three multiply the value by `Scale`.
Reserve a separate preview target for each control. Clips and direct overrides can write independent channels.

Pointer math uses a reference frame fixed at the start of the gesture. For rotation, the input plane passes
through the initial hit and intersects the pivot axis at the same depth. Angular displacement uses
`atan2(axis · (previous × current), previous · current)` for every valid sample, including coalesced samples.
Parallel rays and center crossings break continuity. The next valid point establishes a fresh reference.
`Reverse` changes the sign. Detents truncate the accumulated signed displacement divided by `Step`, retaining
the fractional remainder during the gesture. Bounded values snap from `Minimum` with ties toward the larger
value and reachable endpoints. Linear input uses the projected displacement since the initial grab.
Touch input uses the actual mesh UV while over the target. Outside it, the starting triangle plane extends the
UV coordinates to the clamped edge. An undefined projection retains the last useful value. Missing UV at
pointer down leaves the event available to the original handlers.

## Capture, acceptance and cleanup

The default button is primary. Modified gestures and misses keep their existing selection or orbit behavior.
One accepted gesture owns the view. A second pointer cannot terminate it. `PointerChanged` reports the original
target and the current nullable hit, canvas-local CSS pixels, buttons and modifiers. `NotifyNodeHover` enables
Enter and Leave. The view restores the previous orbit flag on Up or Cancel, including capture failure, Escape,
blur, hidden document, context loss, target removal, stop and disposal.

- Treat Begin and optional Change as provisional. `ChangesPerSecond` defaults to zero and is capped at 60.
  The existing render scheduler coalesces local previews. End carries the complete proposal.
- Send one `WebGlControlAcknowledgement` for End. Copy the complete identity, gesture ID and binding ID.
  Set `Accepted` to false to reject. Ignore a stale response. Cancellation needs no acknowledgement.
  `LocalOnly = true` opts into immediate local acceptance.
- For a relative encoder, apply each End's `StepDelta` exactly once. Two quick gestures of +3 and −1 contribute
  +2 after both confirmations, even when the second confirmation arrives first. A negative decision on the
  first leaves −1. An absolute gesture starts from the last accepted value and invalidates older proposals.
- The view bounds its callback queue at 64 and pending decisions at 16. It drops optional telemetry before
  refusing a new gesture. `BindingChanged` reports `CapacityExceeded`, `Rejected` or `Timeout`.
  `AcknowledgementTimeoutMs` defaults to 3000 and accepts 50 through 60000.
- Persist accepted values in host state and replace the immutable binding snapshot at a higher revision when
  appropriate. Changed definitions cancel their active gesture. A new revision revokes pending decisions.
  An empty snapshot removes controls. Clear host transient state during disconnect, navigation and disposal,
  since a disconnected component cannot receive terminal events.

## Repeatable checks

Run `node --test tools/webgllib/test-controls.mjs` for deterministic reducer, capture, capacity and timing
checks. The 14 gesture traces in `tests/CanDoItAll.Components.WebGlLib.Tests/fixtures/gestures.json` are the
original geometric interaction fixtures provided with the brief. Each runs with orbit both enabled and disabled.

With the WebGlSandbox running, run `node tools/webgllib/test-control-page.cjs http://127.0.0.1:5206/bindings`
using the actual host address. An optional second argument names an existing directory for a screenshot.
The test drives Chromium mouse and keyboard input, reads public component output and prints the trace as JSON.

Use `node tools/webgllib/test-control-stream.cjs http://127.0.0.1:5206/bindings` for the throughput and
context recovery probe. Native mouse capture encloses 1200 clock-paced synthetic pointer moves and 1200 local
pixel writes over five seconds. The script compares .NET counters, browser queue depth, final upload sequence
and idle renders. It then invokes the WebGL context loss extension during another native press and an active clip.

Run `node tools/webgllib/test-legacy-scene.cjs http://127.0.0.1:5206/bindings` to mount a second view
without bindings through the public browser facade. It checks selection, drag, focus, motion and idle, then
imports scenes of 99, 100 and 101 objects or links and checks that pick-only changes preserve each scene.
