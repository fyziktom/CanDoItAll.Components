using System.Reflection;
using System.Text.Json;
using Microsoft.JSInterop;

namespace CanDoItAll.Components.WebGlLib.Tests;

public sealed class WebGlNodeCommandTests {
    private static readonly WebGlNodeRef Pivot = new("A", 1);
    private static readonly WebGlNodeRef Mount = new("C", 1);

    private static WebGlBindingBatch Batch(params WebGlBindingOperation[] operations) =>
        new("group", "view", 2, new Dictionary<string, long> { ["A"] = 1, ["C"] = 2 }, operations);

    [Fact]
    public void Binding_batch_round_trips_typed_operations_using_browser_names() {
        var values = new WebGlNodeMaterial(Color: "#09fFa3", Opacity: 0.5);
        var change = new WebGlNodeChange(Pivot, Rotation: new(0, 0, 1, 1), Space: WebGlNodeSpace.Rest, Material: values);
        WebGlBindingBatch batch = Batch(
            new(Node: change),
            new(Attachment: new(Mount, Pivot, new(Position: new(1, 2, 3)))),
            new(Clip: new("A", WebGlClipAction.Play, Index: 0, Speed: 1.5, Hold: true)));
        var json = JsonSerializer.Serialize(batch, JsonSerializerOptions.Web);
        using var document = JsonDocument.Parse(json);
        var items = document.RootElement.GetProperty("operations");
        Assert.Equal("Rest", items[0].GetProperty("node").GetProperty("space").GetString());
        Assert.Equal("Play", items[2].GetProperty("clip").GetProperty("action").GetString());
        var restored = JsonSerializer.Deserialize<WebGlBindingBatch>(json, JsonSerializerOptions.Web);
        Assert.NotNull(restored);
        Assert.Equal(batch.Operations.ToArray(), restored.Operations.ToArray());
    }

    [Fact]
    public async Task Valid_batch_preserves_operation_identity_and_browser_errors() {
        await using var view = new WebGlSceneView();
        var runtime = new BatchRuntime();
        var injected = typeof(WebGlSceneView).GetProperty("JsRuntime", BindingFlags.Instance | BindingFlags.NonPublic);
        Assert.NotNull(injected);
        injected.SetValue(view, runtime);
        var batch = Batch(
            new(Node: new(Pivot, Position: WebGlVector3.One)),
            new(Attachment: new(Mount, Pivot)),
            new(Clip: new("A", WebGlClipAction.Play, Name: "Slide")));
        Assert.Null(await view.ApplyBindingBatchAsync(batch));
        Assert.Same(batch, runtime.Recorded);
        Exception[] failures = [new JSException("Failed"), new JSDisconnectedException("Disconnected"), new OperationCanceledException()];
        foreach (var failure in failures) {
            runtime.Error = failure;
            var thrown = await Record.ExceptionAsync(() => view.ApplyBindingBatchAsync(batch));
            Assert.Same(failure, thrown);
            Assert.Equal("CanDoItAll.webglScene.applyBindingBatch", failure.Data["CanDoItAll.BrowserOperation"]);
        }
    }

    [Fact]
    public async Task Invalid_operations_fail_before_any_interop() {
        await using var view = new WebGlSceneView();
        WebGlBindingOperation[] invalid = [
            new(Node: new(Pivot, Rotation: default(WebGlQuaternion))),
            new(Node: new(Pivot, Position: new(double.NaN, 0, 0))),
            new(Node: new(Pivot, Scale: new(0, 1, 1))),
            new(Node: new(Pivot, Position: WebGlVector3.One, Space: (WebGlNodeSpace)42)),
            new(Node: new(Pivot, Reset: WebGlNodeReset.Pose, Visible: false)),
            new(Node: new(Pivot, Material: new(Opacity: 2))),
            new(Node: new(Pivot, Material: new(Emissive: "#zzzzzz"))),
            new(Node: new(Pivot, Material: new(Slot: -1, Color: "#ff0000"))),
            new(Node: new(Pivot, Material: new(EmissiveIntensity: double.NaN))),
            new(Node: new(Pivot, Material: new(Color: "url(image)"))),
            new(Attachment: new(Pivot, Pivot)),
            new(Attachment: new(Mount, Pivot, new(), KeepWorld: true)),
            new(Attachment: new(Mount, KeepWorld: true)),
            new(Clip: new("A", WebGlClipAction.Play, Name: "Slide", Index: 0)),
            new(Clip: new("A", WebGlClipAction.Play, Index: 0, Hold: true, Loop: true)),
            new(Clip: new("A", WebGlClipAction.Play, Speed: 0)),
            new(Clip: new("A", WebGlClipAction.Seek, Seconds: double.PositiveInfinity)),
            new(Clip: new("A", WebGlClipAction.Speed, Speed: -1)),
            new(Clip: new("A", (WebGlClipAction)42))
        ];
        foreach (var operation in invalid) {
            await Assert.ThrowsAnyAsync<ArgumentException>(() => view.ApplyBindingBatchAsync(Batch(operation)));
        }
    }

    private sealed class BatchRuntime : IJSRuntime {
        internal Exception? Error { get; set; }
        internal WebGlBindingBatch? Recorded { get; private set; }

        public ValueTask<T> InvokeAsync<T>(string identifier, object?[]? args) => throw new NotSupportedException();

        public ValueTask<T> InvokeAsync<T>(string identifier, CancellationToken cancellationToken, object?[]? args) {
            Assert.Equal("CanDoItAll.webglScene.applyBindingBatch", identifier);
            Recorded = Assert.IsType<WebGlBindingBatch>(args?[1]);
            return Error is null ? ValueTask.FromResult<T>(default!) : ValueTask.FromException<T>(Error);
        }
    }
}
