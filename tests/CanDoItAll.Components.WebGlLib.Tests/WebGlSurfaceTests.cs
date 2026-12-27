using System.Reflection;
using Microsoft.JSInterop;

namespace CanDoItAll.Components.WebGlLib.Tests;

public sealed class WebGlSurfaceTests {
    private static readonly WebGlSurfaceFrame Frame = new("tile", new("view", 2, 3, 4), 2, 2);
    private static readonly WebGlSurfaceDestination Map = new(new(new("A", 4)));
    private static readonly WebGlSurfaceBinding Tile = new("tile", WebGlSurfaceSource.Pixels, 2, 2, [Map]);

    [Theory]
    [InlineData(2, 2, 15)]
    [InlineData(2, 2, 17)]
    [InlineData(0, 1, 0)]
    [InlineData(513, 1, 2052)]
    [InlineData(65536, 65536, 0)]
    [InlineData(int.MaxValue, -1, 4)]
    public async Task Frame_size_checked_before_interop(int width, int height, int length) {
        var view = new TestView();
        var frame = Frame with { Width = width, Height = height };
        await Assert.ThrowsAsync<ArgumentException>(() => view.WriteSurfaceAsync(frame, new byte[length]));
        Assert.Empty(view.Writes);
    }

    [Fact]
    public async Task Bytes_are_a_distinct_interop_argument_and_sequence_must_be_safe() {
        var view = new TestView();
        var rgba = new byte[16];
        var invalid = Frame with { Identity = Frame.Identity with { Sequence = 9_007_199_254_740_992 } };
        await Assert.ThrowsAsync<ArgumentException>(() => view.WriteSurfaceAsync(invalid, rgba));
        await Assert.ThrowsAsync<ArgumentException>(() => view.WriteSurfaceAsync(Frame with { Svg = "" }, rgba));
        Assert.Null(await view.WriteSurfaceAsync(Frame, rgba));
        var write = Assert.Single(view.Writes);
        Assert.Same(Frame, write[1]);
        Assert.Same(rgba, write[2]);
    }

    [Theory]
    [InlineData("<image href='outside'/>")]
    [InlineData("<rect onclick='x'/>")]
    [InlineData("<rect style='fill:red'/>")]
    [InlineData("<rect fill='url(#x)'/>")]
    [InlineData("<rect width='NaN'/>")]
    [InlineData("<rect x='1e100'/>")]
    [InlineData("<script/>")]
    [InlineData("<circle><rect/></circle>")]
    [InlineData("<!DOCTYPE svg>")]
    [InlineData("</svg>")]
    public async Task Rejects_non_static_or_malformed_svg(string content) {
        var view = new TestView();
        var frame = Frame with { Svg = $"<svg xmlns='http://www.w3.org/2000/svg'>{content}</svg>" };
        await Assert.ThrowsAsync<ArgumentException>(() => view.WriteSurfaceAsync(frame));
        Assert.Empty(view.Writes);
    }

    [Fact]
    public async Task Static_svg_and_explicit_refresh_reach_interop() {
        var view = new TestView();
        const string svg = """
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 2">
              <rect width="2" height="2" fill="#fff" />
              <circle cx="1" cy="1" r=".5" fill="red" />
            </svg>
            """;
        await view.WriteSurfaceAsync(Frame with { Svg = svg });
        await view.WriteSurfaceAsync(Frame);
        Assert.Equal(2, view.Writes.Count);
    }

    [Fact]
    public async Task Binding_snapshot_rejects_excess_bytes_duplicate_slots_and_feedback() {
        var view = new TestView();
        var target = Tile with { Source = WebGlSurfaceSource.RenderTarget, IncludedObjectIds = ["B"] };
        await Assert.ThrowsAsync<ArgumentException>(() => view.Configure(Tile with { ByteLimit = 15 }));
        await Assert.ThrowsAsync<ArgumentException>(() => view.Configure(Tile, Tile with { Id = "other" }));
        await Assert.ThrowsAsync<ArgumentException>(() => view.Configure(target with { IncludedObjectIds = ["A"] }));
        await Assert.ThrowsAsync<ArgumentException>(() => view.Configure(Tile with { Source = (WebGlSurfaceSource)99 }));
        Assert.Equal(0, view.Configurations);
        await view.Configure(target);
        Assert.Equal(1, view.Configurations);
    }

    [Fact]
    public async Task Writes_bound_transit_and_release_capacity_even_on_cancellation() {
        var gate = new TaskCompletionSource<WebGlBindingResult?>(TaskCreationOptions.RunContinuationsAsynchronously);
        var view = new TestView { WriteResponse = gate.Task };
        var first = view.WriteSurfaceAsync(Frame);
        var second = view.WriteSurfaceAsync(Frame);
        var rejected = await view.WriteSurfaceAsync(Frame);
        Assert.Equal("CapacityExceeded", rejected?.Code);
        Assert.Equal(2, view.Writes.Count);
        gate.SetCanceled();
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => first);
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => second);
        view.WriteResponse = null;
        Assert.Null(await view.WriteSurfaceAsync(Frame));
        Assert.Equal(3, view.Writes.Count);
    }

    private sealed class TestView : WebGlSceneView {
        internal Task<WebGlBindingResult?>? WriteResponse { get; set; }
        internal List<object?[]> Writes { get; } = [];
        internal int Configurations { get; private set; }

        internal TestView() {
            var runtime = typeof(WebGlSceneView).GetProperty("JsRuntime", BindingFlags.Instance | BindingFlags.NonPublic);
            Assert.NotNull(runtime);
            runtime.SetValue(this, new FakeRuntime(this));
            Scene = new();
        }

        internal Task Configure(params WebGlSurfaceBinding[] bindings) {
            Bindings = new WebGlSceneBindings(1) { Surfaces = bindings };
            OnParametersSet();
            return OnAfterRenderAsync(true);
        }

        private sealed class FakeRuntime(TestView view) : IJSRuntime {
            public ValueTask<T> InvokeAsync<T>(string identifier, object?[]? args)
                => view.Record<T>(identifier, args);

            public ValueTask<T> InvokeAsync<T>(string identifier, CancellationToken cancellationToken, object?[]? args)
                => view.Record<T>(identifier, args);
        }

        private ValueTask<T> Record<T>(string identifier, object?[]? args) {
            switch (identifier) {
                case "CanDoItAll.webglScene.create":
                    return ValueTask.FromResult((T)(object)true);
                case "CanDoItAll.webglScene.writeSurface":
                    Writes.Add(args!);
                    return WriteResponse is null ? default : new ValueTask<T>((Task<T>)(object)WriteResponse);
                case "CanDoItAll.webglScene.setBindings":
                    Configurations++;
                    return default;
                default:
                    throw new InvalidOperationException(identifier);
            }
        }
    }
}
