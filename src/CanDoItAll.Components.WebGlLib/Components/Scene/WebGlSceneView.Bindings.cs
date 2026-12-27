using CanDoItAll.Components.BaseLib;
using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using System.Text.Json;

namespace CanDoItAll.Components.WebGlLib;

public partial class WebGlSceneView {
    private string? lastBindingKey;
    private WebGlSceneBindings? lastBindings;
    private string? importedProjection;
    private const int MaximumPendingSurfaceWrites = 2;
    private int pendingSurfaceWrites;

    [Parameter]
    public WebGlSceneBindings? Bindings { get; set; }

    [Parameter]
    public EventCallback<WebGlBindingEventArgs> BindingChanged { get; set; }

    [Parameter]
    public EventCallback<WebGlControlEventArgs> ControlChanged { get; set; }

    [Parameter]
    public EventCallback<WebGlPointerEventArgs> PointerChanged { get; set; }

    [JSInvokable]
    public Task OnBindingChanged(WebGlBindingEventArgs args) => BindingChanged.InvokeAsync(args);

    [JSInvokable]
    public Task OnControlChanged(WebGlControlEventArgs args) => ControlChanged.InvokeAsync(args);

    [JSInvokable]
    public Task OnPointerChanged(WebGlPointerEventArgs args) => PointerChanged.InvokeAsync(args);

    private async Task PrepareProjectionChangeAsync() {
        if (lastBindings?.Inspection is not { Near: <= 0 } ||
            Scene.Camera.ProjectionMode == WebGlSceneProjectionModes.Orthographic) {
            return;
        }
        if (Bindings is { } snapshot) {
            WebGlBindingValidation.Snapshot(snapshot, Scene.Camera.ProjectionMode);
            if (snapshot.Revision <= lastBindings.Revision) {
                throw new ArgumentException("Changing inspection limits requires a higher revision.", nameof(Bindings));
            }
        }
        await BrowserInterop.InvokeAsync<WebGlBindingResult?>(JsRuntime,
            "CanDoItAll.webglScene.setBindings", host, null, false);
        lastBindings = null;
        lastBindingKey = null;
    }

    private async Task SyncBindingsAsync(bool initial = false) {
        var snapshot = Bindings;
        if (ReferenceEquals(snapshot, lastBindings)) {
            return;
        }
        if (snapshot is not null) {
            WebGlBindingValidation.Snapshot(snapshot, importedProjection ?? Scene.Camera.ProjectionMode);
        }
        var key = snapshot is null ? null : JsonSerializer.Serialize(snapshot, SerializerOptions);
        if (lastBindingKey == key) {
            lastBindings = snapshot;
            return;
        }
        var result = await BrowserInterop.InvokeAsync<WebGlBindingResult?>(JsRuntime,
            "CanDoItAll.webglScene.setBindings", host, snapshot, initial);
        if (result is null) {
            return;
        }
        lastBindings = snapshot;
        lastBindingKey = key;
        if (!result.Success) {
            await BindingChanged.InvokeAsync(new(result.Identity, WebGlBindingEventKind.Failed, result.Target ?? "", Code: result.Code));
        }
    }

    public Task<WebGlModelInfo?> GetModelInfoAsync(string objectId, CancellationToken cancellationToken = default) {
        WebGlBindingValidation.Id(objectId);
        return BrowserInterop.InvokeAsync<WebGlModelInfo?>(JsRuntime,
            "CanDoItAll.webglScene.getModelInfo", cancellationToken, host, objectId).AsTask();
    }

    public Task<WebGlHit?> HitTestAsync(double xCss, double yCss, CancellationToken cancellationToken = default) {
        WebGlBindingValidation.Finite(xCss);
        WebGlBindingValidation.Finite(yCss);
        return BrowserInterop.InvokeAsync<WebGlHit?>(JsRuntime,
            "CanDoItAll.webglScene.hitTest", cancellationToken, host, xCss, yCss).AsTask();
    }

    public Task<WebGlBindingDiagnostics?> GetBindingDiagnosticsAsync(CancellationToken cancellationToken = default)
        => BrowserInterop.InvokeAsync<WebGlBindingDiagnostics?>(JsRuntime,
            "CanDoItAll.webglScene.getBindingDiagnostics", cancellationToken, host).AsTask();

    public Task<WebGlBindingResult?> ApplyBindingBatchAsync(WebGlBindingBatch batch, CancellationToken cancellationToken = default) {
        WebGlBindingValidation.Batch(batch);
        return BrowserInterop.InvokeAsync<WebGlBindingResult?>(JsRuntime,
            "CanDoItAll.webglScene.applyBindingBatch", cancellationToken, host, batch).AsTask();
    }

    public Task<WebGlBindingResult?> AcknowledgeControlAsync(
        WebGlControlAcknowledgement acknowledgement, CancellationToken cancellationToken = default) {
        WebGlControlValidation.Acknowledgement(acknowledgement);
        return BrowserInterop.InvokeAsync<WebGlBindingResult?>(JsRuntime,
            "CanDoItAll.webglScene.acknowledgeControl", cancellationToken, host, acknowledgement).AsTask();
    }

    public async Task<WebGlBindingResult?> WriteSurfaceAsync(
        WebGlSurfaceFrame frame, byte[]? rgba = null, CancellationToken cancellationToken = default) {
        WebGlSurfaceValidation.Frame(frame, rgba);
        cancellationToken.ThrowIfCancellationRequested();
        int pending = Interlocked.Increment(ref pendingSurfaceWrites);
        try {
            if (pending > MaximumPendingSurfaceWrites) {
                return new(false, "CapacityExceeded", frame.Identity, null, frame.Id, []);
            }
            return await BrowserInterop.InvokeAsync<WebGlBindingResult?>(JsRuntime,
                "CanDoItAll.webglScene.writeSurface", cancellationToken, host, frame, rgba);
        } finally {
            Interlocked.Decrement(ref pendingSurfaceWrites);
        }
    }
}
