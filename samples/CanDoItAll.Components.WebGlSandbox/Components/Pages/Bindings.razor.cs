using CanDoItAll.Components.BaseLib;
using CanDoItAll.Components.WebGlLib;
using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using static CanDoItAll.Components.WebGlLib.WebGlControlKind;

namespace CanDoItAll.Components.WebGlSandbox.Components.Pages;

public partial class Bindings {
    private const string First = "A";
    private const string Second = "B";
    private const string Insert = "C";
    private const string Tile = "tile";
    private static readonly WebGlControlKind[] kinds = Enum.GetValues<WebGlControlKind>();
    private static readonly WebGlVector3 X = new(1, 0, 0);
    private static readonly WebGlVector3 Z = new(0, 0, 1);
    private readonly ElementReference[] buttons = new ElementReference[kinds.Length];
    private readonly Dictionary<WebGlControlKind, WebGlControlValue> values = [];
    private readonly List<(string Name, long Gesture, string Detail)> events = [];
    private readonly CancellationTokenSource lifetime = new();
    private readonly WebGlRuntimeOptions options = new() {
        AutoFitOnCreate = false, ShowDiagnosticsPanel = false, ShowLabels = false,
        AssetQualityProfile = WebGlAssetQualityProfiles.HighDetailGlb
    };
    private readonly WebGlSceneModel scene = new() {
        SceneId = "bindings",
        Camera = new() { Distance = 7, Azimuth = 0, Polar = Math.PI / 2, FieldOfView = 42 },
        Interaction = new() { FitViewOnCreate = false, AllowMultiSelect = true, AllowDragOnGroundPlane = true },
        UiState = new() { ShowGrid = false, ShowGround = false },
        AssetCatalog = new() { Assets = [Asset("assembly"), Asset("insert")] },
        Objects = [
            new() { Id = First, AssetId = "assembly", Position = new(-2, 0, 0), IsDraggable = true },
            new() { Id = Second, AssetId = "assembly", Position = new(2, 0, 0) },
            new() { Id = Insert, AssetId = "insert", Position = new(0, -1.5, 0) }
        ]
    };
    private WebGlSceneView? view;
    private WebGlSceneBindings? bindings;
    private IJSObjectReference? sources;
    private ElementReference canvas;
    private ElementReference video;
    private WebGlSurfaceSource source;
    private bool enabled = true;
    private bool ready;
    private bool unavailable;
    private bool delay;
    private bool reject;
    private bool alternate;
    private long revision;
    private long pointerMoves;
    private long controlChanges;
    private string status = "Loading geometry";

    private static WebGlAssetDefinition Asset(string id) => new() {
        Id = id, Uri = $"geometry/{id}.glb", SupportsTint = false,
        ImportOptions = new() { FitMode = WebGlModelFitModes.OriginalScale, CenterMode = WebGlModelCenterModes.PreserveOrigin }
    };

    protected override void OnAfterRender(bool firstRender) {
        if (firstRender) {
            Configure();
            StateHasChanged();
        }
    }

    private void Configure() {
        ready = false;
        bindings = new(++revision);
        if (!enabled) {
            status = "Bindings cleared";
            return;
        }
        bindings = bindings with {
            Inspection = new(),
            Picks = scene.Objects.Select(obj => new WebGlPickBinding(obj.Id, WebGlPickPolicy.Mesh)).ToArray(),
            Controls = kinds.Select(CreateControl).ToArray(),
            NotifyNodeHover = true,
            Surfaces = [new(Tile, source, 16, 16, [new(new(new(First, 4)))],
                source == WebGlSurfaceSource.RenderTarget ? [Second, Insert] : null)]
        };
    }

    private WebGlControl CreateControl(WebGlControlKind kind) {
        var (index, preview) = kind switch {
            MomentaryButton => (3, new WebGlControlPreview(new(First, 3), WebGlPreviewKind.Translate, Z, -0.5)),
            ToggleSwitch => (5, new WebGlControlPreview(new(First, 5), WebGlPreviewKind.Rotate, Z, Math.PI / 4)),
            RotaryKnob => (6, new WebGlControlPreview(new(First, 6), WebGlPreviewKind.Rotate, Z)),
            RotaryEncoder => (11, new WebGlControlPreview(new(First, 11), WebGlPreviewKind.Rotate, Z, Math.PI / 6)),
            SteppedSelector => (2, new WebGlControlPreview(new(First, 1), WebGlPreviewKind.Rotate, Z, Math.PI / 6)),
            LinearSlider => (12, new WebGlControlPreview(new(First, 12), WebGlPreviewKind.Translate, X, 0.3)),
            Lever => (9, new WebGlControlPreview(new(First, 9), WebGlPreviewKind.Rotate, Z)),
            TouchSurface => (4, null),
            _ => throw new ArgumentOutOfRangeException(nameof(kind))
        };
        return new(kind.ToString(), new(First, index), kind) {
            Preview = preview, KeyboardElement = buttons[(int)kind], Value = values.GetValueOrDefault(kind),
            Minimum = kind == Lever ? -1 : 0, Spring = kind == Lever, ChangesPerSecond = 20,
            Count = kind == SteppedSelector ? 4 : null, Wrap = kind == SteppedSelector,
            Step = kind switch {
                MomentaryButton or ToggleSwitch => null,
                SteppedSelector or RotaryEncoder => Math.PI / 6,
                _ => 0.1
            }
        };
    }

    private void Log(string name, long gesture = 0, string detail = "") {
        events.Insert(0, (name, gesture, detail));
        if (events.Count > 32) events.RemoveAt(events.Count - 1);
    }

    private async Task Binding(WebGlBindingEventArgs args) {
        Log(args.Kind.ToString(), detail: $"{args.ObjectId} {args.Code}");
        if (args.Kind == WebGlBindingEventKind.Failed) {
            status = args.Code ?? "Failed";
            if (!ready && args.Code == "SourceFailed") unavailable = true;
        }
        if (args.Kind == WebGlBindingEventKind.Applied && args.Identity.Revision == revision && enabled) {
            var model = await view!.GetModelInfoAsync(First);
            status = $"{model?.Nodes.Count} nodes · {model?.Clips.Count} clip";
            ready = true;
            await Refresh();
        }
    }

    private void Pointer(WebGlPointerEventArgs args) {
        if (args.Phase == WebGlPointerPhase.Move) pointerMoves++;
        Log($"Pointer:{args.Phase}", args.GestureId, args.Hit?.Path ?? "Outside");
    }

    private async Task Control(WebGlControlEventArgs args) {
        Log($"{args.Kind}:{args.Phase}", args.GestureId, args.StepDelta.ToString());
        if (args.Phase == WebGlControlPhase.Change) controlChanges++;
        if (args.Phase != WebGlControlPhase.End) return;
        if (delay) {
            try {
                await Task.Delay(200, lifetime.Token);
            } catch (OperationCanceledException) when (lifetime.IsCancellationRequested) {
                return;
            }
        }
        var result = await view!.AcknowledgeControlAsync(new(args.BindingId, args.GestureId, args.Identity, !reject));
        if (result?.Success != true || reject) return;
        values[args.Kind] = args.Kind switch {
            RotaryEncoder => new(Scalar: (values.GetValueOrDefault(RotaryEncoder)?.Scalar ?? 0) + args.StepDelta),
            Lever => new(Scalar: 0),
            _ => args.Proposed
        };
    }

    private string Value(WebGlControlKind kind) {
        var value = values.GetValueOrDefault(kind);
        return kind switch {
            MomentaryButton or ToggleSwitch => value?.Active == true ? "On" : "Off",
            TouchSurface => $"{value?.Point?.X ?? .5:F1}, {value?.Point?.Y ?? .5:F1}",
            _ => $"{value?.Scalar ?? 0:G4}"
        };
    }

    private void ActivateFallback(WebGlControlKind kind) {
        if (!unavailable) return;
        var value = values.GetValueOrDefault(kind);
        values[kind] = kind switch {
            MomentaryButton => new(Active: false),
            ToggleSwitch => new(Active: value?.Active != true),
            Lever => new(Scalar: 0),
            TouchSurface => new(Point: new(.5, .5)),
            SteppedSelector => new(Scalar: ((value?.Scalar ?? 0) + 1) % 4),
            RotaryEncoder => new(Scalar: (value?.Scalar ?? 0) + 1),
            _ => new(Scalar: Math.Min(1, (value?.Scalar ?? 0) + .1))
        };
        Log($"{kind}:End");
    }

    private void OnError(WebGlRuntimeErrorEventArgs error) {
        if (ready) {
            Log("RuntimeError", detail: error.Message);
            status = error.Message;
            return;
        }
        unavailable = true;
        ready = false;
        status = "WebGL unavailable. Keyboard controls remain available.";
    }

    private async Task Batch(params WebGlBindingOperation[] operations) {
        var a = await view!.GetModelInfoAsync(First);
        var c = await view.GetModelInfoAsync(Insert);
        if (a is null || c is null) return;
        var result = await view.ApplyBindingBatchAsync(new(Guid.NewGuid().ToString("N"), a.Identity.Epoch, revision,
            new Dictionary<string, long> { [First] = a.Identity.Generation, [Insert] = c.Identity.Generation }, operations));
        status = result?.Code ?? "Unavailable";
        Log(status);
    }

    private Task ChangePose() => Batch(
        new(Node: new(new(First, 8), Rotation: new(0, 0, Math.Sin(0.3), Math.Cos(0.3)))),
        new(Node: new(new(First, 4), Material: new(Emissive: "#336699", EmissiveIntensity: 0.5))),
        new(Node: new(new(First, 5), Visible: false)));

    private Task Invalid() => Batch(new WebGlBindingOperation(Node: new(new(First, 999), Visible: false)));
    private Task Attach() => Batch(new WebGlBindingOperation(Attachment: new(new(Insert, 1), new(First, 9),
        Offset: new(Position: new(0, 0.9, 0.2), Scale: new(3, 3, 3)))));
    private Task Detach() => Batch(new WebGlBindingOperation(Attachment: new(new(Insert, 1))));
    private Task Play() => Batch(new WebGlBindingOperation(Clip: new(First, WebGlClipAction.Play, Index: 0)));
    private Task Focus() => view!.FocusObjectAsync(First);
    private Task ResetCamera() => view!.ResetCameraAsync();

    private async Task Toggle() {
        enabled = !enabled;
        if (!enabled && sources is not null) await BrowserInterop.InvokeVoidAsync(sources, "stop", video);
        Configure();
    }

    private async Task Switch(WebGlSurfaceSource next) {
        alternate = !alternate;
        if (source == next) {
            await Refresh();
            return;
        }
        if (source == WebGlSurfaceSource.Video && sources is not null) await BrowserInterop.InvokeVoidAsync(sources, "stop", video);
        source = next;
        Configure();
    }

    private async Task Refresh() {
        var diagnostics = await view!.GetBindingDiagnosticsAsync();
        var surface = diagnostics?.Surfaces.Surfaces.SingleOrDefault();
        if (surface is null || surface.Identity.Revision != revision) return;
        var identity = surface.Identity with { Sequence = surface.Identity.Sequence + 1 };
        var frame = new WebGlSurfaceFrame(Tile, identity, 16, 16);
        byte[]? pixels = null;
        switch (source) {
            case WebGlSurfaceSource.Pixels:
                byte[][] colors = [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255], [255, 255, 255, 255]];
                pixels = Enumerable.Range(0, 256).SelectMany(i =>
                    colors[((i % 16 / 8) + (i / 128 * 2)) ^ (alternate ? 3 : 0)]).ToArray();
                break;
            case WebGlSurfaceSource.Svg:
                string fill = alternate ? "#00ffff" : "#ff00ff";
                frame = frame with { Svg = $"<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16'><rect width='16' height='16' fill='{fill}'/></svg>" };
                break;
            case WebGlSurfaceSource.Canvas2D or WebGlSurfaceSource.Video:
                sources ??= await BrowserInterop.InvokeAsync<IJSObjectReference>(JS, "import", "./binding-sources.js");
                await BrowserInterop.InvokeVoidAsync(sources, "pattern", canvas, video, alternate, source == WebGlSurfaceSource.Video);
                frame = frame with { Element = source == WebGlSurfaceSource.Video ? video : canvas };
                break;
        }
        var result = await view.WriteSurfaceAsync(frame, pixels);
        Log($"{source}:{result?.Code}");
    }

    public async ValueTask DisposeAsync() {
        lifetime.Cancel();
        lifetime.Dispose();
        if (sources is null) return;
        try {
            await BrowserInterop.InvokeVoidAsync(sources, "stop", video);
            await sources.DisposeAsync();
        } catch (JSDisconnectedException) {
            return;
        }
    }
}
