using Microsoft.AspNetCore.Components;
using System.Text.Json.Serialization;

namespace CanDoItAll.Components.WebGlLib;

[JsonConverter(typeof(JsonStringEnumConverter<WebGlSurfaceSource>))]
public enum WebGlSurfaceSource {
    Pixels,
    Canvas2D,
    Svg,
    Video,
    RenderTarget
}

[JsonConverter(typeof(JsonStringEnumConverter<WebGlSurfaceChannel>))]
public enum WebGlSurfaceChannel {
    Map,
    EmissiveMap
}

public sealed record WebGlSurfaceDestination(
    WebGlMaterialRef Target,
    WebGlSurfaceChannel Channel = WebGlSurfaceChannel.Map);

public sealed record WebGlSurfaceBinding(
    string Id,
    WebGlSurfaceSource Source,
    int Width,
    int Height,
    IReadOnlyList<WebGlSurfaceDestination> Destinations,
    IReadOnlyList<string>? IncludedObjectIds = null,
    int ByteLimit = 1_048_576);

public sealed record WebGlSurfaceFrame(
    string Id,
    WebGlBindingIdentity Identity,
    int Width,
    int Height,
    string? Svg = null,
    ElementReference? Element = null);

public sealed record WebGlSurfaceStatus(
    string Id,
    WebGlBindingIdentity Identity,
    WebGlSurfaceSource Source,
    int Width,
    int Height,
    long PresentedSequence,
    int Destinations,
    bool Dirty,
    bool Playing,
    string Code);

public sealed record WebGlSurfaceDiagnostics(
    IReadOnlyList<WebGlSurfaceStatus> Surfaces,
    int ActiveBytes,
    int PendingUploads,
    int PeakPendingUploads,
    int VideoListeners,
    long AcceptedBytes,
    long DroppedFrames,
    long StaleFrames,
    long TexturesCreated,
    long TexturesReleased,
    long TargetsCreated,
    long TargetsReleased,
    long DecodesStarted,
    long DecodesReleased,
    int BorrowedTextures);
