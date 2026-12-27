using System.Text.Json.Serialization;

namespace CanDoItAll.Components.WebGlLib;

public sealed record WebGlSceneBindings(long Revision) {
    public IReadOnlyList<WebGlPickBinding> Picks { get; init; } = [];
    public IReadOnlyList<WebGlNodeChange> Nodes { get; init; } = [];
    public IReadOnlyList<WebGlAttachment> Attachments { get; init; } = [];
    public IReadOnlyList<WebGlControl> Controls { get; init; } = [];
    public IReadOnlyList<WebGlSurfaceBinding> Surfaces { get; init; } = [];
    public WebGlInspectionLimits? Inspection { get; init; }
    public bool NotifyNodeHover { get; init; }
}

public sealed record WebGlInspectionLimits(
    double Near = 0.01, double Far = 4000, double MinDistance = 0.1, double MaxDistance = 160,
    double MinPolarAngle = 0, double MaxPolarAngle = Math.PI, double MinZoom = 0.01, double MaxZoom = 1000);

public readonly record struct WebGlQuaternion(double X, double Y, double Z, double W);
public readonly record struct WebGlVector2(double X, double Y);
public sealed record WebGlNodeRef(string ObjectId, int? Index = null, string? Path = null, string? Name = null, bool Root = false);
public sealed record WebGlMaterialRef(WebGlNodeRef Node, int Primitive = 0, int Slot = 0);
public sealed record WebGlBindingIdentity(string Epoch, long Revision, long Generation, long Sequence);

[JsonConverter(typeof(JsonStringEnumConverter<WebGlBindingEventKind>))]
public enum WebGlBindingEventKind { Ready, Invalidated, Failed, ClipFinished, Surface, Applied, Presented, ReplayRequired }

public sealed record WebGlBindingEventArgs(
    WebGlBindingIdentity Identity, WebGlBindingEventKind Kind, string ObjectId, string? Id = null, string? Code = null);

public sealed record WebGlBindingOperation(
    WebGlNodeChange? Node = null, WebGlAttachment? Attachment = null, WebGlClipCommand? Clip = null);

public sealed record WebGlBindingBatch(
    string RequestId, string Epoch, long Revision, IReadOnlyDictionary<string, long> Generations,
    IReadOnlyList<WebGlBindingOperation> Operations);

public sealed record WebGlBindingOperationResult(int Index, string Code, string? Target);

public sealed record WebGlBindingResult(
    bool Success, string Code, WebGlBindingIdentity Identity, string? RequestId, string? Target,
    IReadOnlyList<WebGlBindingOperationResult> Operations);

public sealed record WebGlBindingDiagnostics(
    WebGlBindingIdentity Identity, int ActiveCaptures, int PendingAcknowledgements, int CoalescedMoves,
    int QueuePeak, int NodeOverrides, int AttachmentCount, int ActiveClips, int AdvancingClips, int FiniteClips,
    int CreatedMixers, int ReleasedMixers, WebGlSurfaceDiagnostics Surfaces, int StaleCompletions, string? LastError);

public sealed record WebGlModelInfo(
    string ObjectId, WebGlBindingIdentity Identity, string Status, IReadOnlyList<WebGlModelNode> Nodes,
    IReadOnlyList<WebGlModelClip> Clips);

public sealed record WebGlModelNode(
    int Index, string Path, string? Name, int? Parent, WebGlNodePose Rest, WebGlNodePose Current,
    IReadOnlyList<int> MaterialSlotCounts);

public sealed record WebGlModelClip(int Index, string? Name, double Duration, IReadOnlyList<WebGlClipChannel> Channels);
public sealed record WebGlClipChannel(int Index, string Property);

[JsonConverter(typeof(JsonStringEnumConverter<WebGlPickPolicy>))]
public enum WebGlPickPolicy { BoundingBox, None, Mesh, NamedNodes, CustomColliders }

[JsonConverter(typeof(JsonStringEnumConverter<WebGlColliderShape>))]
public enum WebGlColliderShape { Box, Sphere, Mesh }

public sealed record WebGlCollider(
    WebGlNodeRef Target, WebGlColliderShape Shape, WebGlVector3 Center = default,
    WebGlVector3? Size = null, double? Radius = null, WebGlNodeRef? Proxy = null, int Priority = 0);

public sealed record WebGlPickBinding(
    string ObjectId, WebGlPickPolicy Policy, IReadOnlyList<WebGlNodeRef>? Targets = null,
    IReadOnlyList<WebGlCollider>? Colliders = null, bool BlockOccluded = false, int Priority = 0);

public sealed record WebGlHit(
    string ObjectId, WebGlBindingIdentity Identity, WebGlNodeRef Target, WebGlNodeRef? Leaf, string? Path,
    string? Name, int? Primitive, int? Slot, WebGlVector3 Point, WebGlVector3 LocalPoint,
    WebGlVector3? Normal, WebGlVector3? LocalNormal, double Distance, WebGlVector2? Uv, double XCss, double YCss,
    int? Triangle, int? InstanceId);
