using System.Reflection;
using Microsoft.JSInterop;

namespace CanDoItAll.Components.WebGlLib.Tests;

public sealed class WebGlBindingLifecycleTests {
    private const string SetBindings = "CanDoItAll.webglScene.setBindings";
    private const string HitTest = "CanDoItAll.webglScene.hitTest";
    private const string GetInfo = "CanDoItAll.webglScene.getModelInfo";

    [Theory]
    [InlineData(99, false)]
    [InlineData(100, false)]
    [InlineData(101, false)]
    [InlineData(99, true)]
    [InlineData(100, true)]
    [InlineData(101, true)]
    public async Task Bindings_are_independent_of_scene_key_and_external_import(int size, bool links) {
        var js = new Browser();
        await using var view = new View(js);
        WebGlSceneModel scene = new() { SceneId = "original" };
        for (int i = 0; i < size; i++) {
            if (links) {
                scene.Links.Add(new() { Id = i.ToString() });
            } else {
                scene.Objects.Add(new() { Id = i.ToString() });
            }
        }
        var document = new WebGlSceneDocument { Scene = scene, SavedAtUtc = DateTimeOffset.UnixEpoch };
        string before = WebGlSceneDocumentSerializer.Serialize(document);
        await view.Render(scene, null);
        Assert.DoesNotContain(SetBindings, js.Calls);
        Assert.True(await view.ImportSceneAsync(new() { SceneId = "imported" }));
        var bindings = new WebGlSceneBindings(1) { Picks = [new("A", WebGlPickPolicy.Mesh)] };
        await view.Render(scene, bindings);
        await view.Render(scene, bindings with { });
        await view.Render(scene, new(2));
        await view.Render(scene, null);
        Assert.Equal(["CanDoItAll.webglScene.create", "CanDoItAll.webglScene.importScene",
            SetBindings, SetBindings, SetBindings], js.Calls);
        Assert.Equal(before, WebGlSceneDocumentSerializer.Serialize(document));
        Assert.DoesNotContain("bindings", before, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Orthographic_limits_are_retired_before_a_perspective_rebuild() {
        var js = new Browser();
        await using var view = new View(js);
        WebGlSceneModel scene = new();
        scene.Camera.ProjectionMode = WebGlSceneProjectionModes.Orthographic;
        await view.Render(scene, new(1) { Inspection = new(Near: -1000) });
        scene.Camera.ProjectionMode = WebGlSceneProjectionModes.Perspective;
        js.Calls.Clear();
        await view.Render(scene, new(2) { Inspection = new() });
        Assert.Equal([SetBindings, "CanDoItAll.webglScene.update", SetBindings], js.Calls);
    }

    [Fact]
    public async Task Invalid_selectors_colliders_and_limits_never_cross_the_boundary() {
        var js = new Browser();
        await using var view = new View(js);
        WebGlSceneModel scene = new();
        await view.Render(scene, null);
        var invalid = new WebGlSceneBindings[] {
            new(-1),
            new(1) { Picks = [new("A", (WebGlPickPolicy)100)] },
            new(1) { Picks = [new("A", WebGlPickPolicy.None), new("A", WebGlPickPolicy.Mesh)] },
            new(1) { Picks = [new("A", WebGlPickPolicy.NamedNodes, [new("A", 1, "/0/1")])] },
            new(1) { Picks = [new("A", WebGlPickPolicy.NamedNodes, [new("A", Path: "/0/-1")])] },
            new(1) { Picks = [new("A", WebGlPickPolicy.NamedNodes, [new("B", Name: "Pad")])] },
            new(1) { Picks = [new("A", WebGlPickPolicy.CustomColliders,
                Colliders: [new(new("A", 2), WebGlColliderShape.Sphere, Radius: double.NaN)])] },
            new(1) { Inspection = new(Near: 0) },
            new(1) { Inspection = new(MinDistance: 9, MaxDistance: 8) },
            new(1) { Inspection = new(MaxPolarAngle: Math.PI + 0.1) },
            new(1) { Inspection = new(MinZoom: 0) }
        };
        foreach (var bindings in invalid) {
            await Assert.ThrowsAsync<ArgumentException>(() => view.Render(scene, bindings));
        }
        Assert.Single(js.Calls);
        scene.Camera.ProjectionMode = WebGlSceneProjectionModes.Orthographic;
        await view.Render(scene, new(2) { Inspection = new(Near: -1) });
        Assert.Equal(SetBindings, js.Calls.Last());
    }

    [Fact]
    public async Task Missing_runtime_returns_null_and_errors_preserve_interop_operation() {
        var js = new Browser();
        var view = new View(js);
        Assert.Null(await view.GetModelInfoAsync("A"));
        Assert.Null(await view.HitTestAsync(10, 10));
        Assert.Null(await view.GetBindingDiagnosticsAsync());
        await Assert.ThrowsAsync<ArgumentException>(() => view.HitTestAsync(double.NaN, 10));
        using var cancel = new CancellationTokenSource();
        cancel.Cancel();
        var cancelled = await Assert.ThrowsAsync<OperationCanceledException>(() => view.GetModelInfoAsync("A", cancel.Token));
        Assert.Equal(GetInfo, cancelled.Data["CanDoItAll.BrowserOperation"]);
        js.Fault = new JSDisconnectedException("Disconnected");
        var disconnected = await Assert.ThrowsAsync<JSDisconnectedException>(() => view.HitTestAsync(1, 2));
        Assert.Equal(HitTest, disconnected.Data["CanDoItAll.BrowserOperation"]);
        js.Fault = new JSException("Unavailable");
        var unavailable = await Assert.ThrowsAsync<JSException>(() => view.GetModelInfoAsync("A"));
        Assert.Equal(GetInfo, unavailable.Data["CanDoItAll.BrowserOperation"]);
    }

    private sealed class View : WebGlSceneView {
        public View(IJSRuntime browser) {
            typeof(WebGlSceneView).GetProperty("JsRuntime", BindingFlags.Instance | BindingFlags.NonPublic)!
                .SetValue(this, browser);
        }

        public Task Render(WebGlSceneModel scene, WebGlSceneBindings? bindings) {
            Scene = scene;
            Bindings = bindings;
            OnParametersSet();
            return OnAfterRenderAsync(false);
        }
    }

    private sealed class Browser : BrowserCalls, IJSRuntime {
        public ValueTask<T> InvokeAsync<T>(string identifier, object?[]? args)
            => Respond<T>(identifier, CancellationToken.None);

        public ValueTask<T> InvokeAsync<T>(string identifier, CancellationToken token, object?[]? args)
            => Respond<T>(identifier, token);
    }

    private abstract class BrowserCalls {
        public List<string> Calls { get; } = [];
        public Exception? Fault { get; set; }

        protected ValueTask<T> Respond<T>(string identifier, CancellationToken token) {
            Calls.Add(identifier);
            token.ThrowIfCancellationRequested();
            if (Fault is not null) throw Fault;
            object? response = identifier switch {
                SetBindings => new WebGlBindingResult(true, "Applied", new("view", 1, 1, 1), null, null, []),
                "CanDoItAll.webglScene.create" or "CanDoItAll.webglScene.update" or "CanDoItAll.webglScene.importScene" => true,
                _ => default(T)
            };
            return ValueTask.FromResult((T)response!);
        }
    }
}
