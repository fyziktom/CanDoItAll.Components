using System.Text.Json.Serialization;

namespace CanDoItAll.Components.WebGlLib;

[JsonConverter(typeof(JsonStringEnumConverter<WebGlNodeSpace>))]
public enum WebGlNodeSpace {
    Local,
    Rest,
    World
}

[JsonConverter(typeof(JsonStringEnumConverter<WebGlNodeReset>))]
public enum WebGlNodeReset {
    None,
    Position,
    Rotation,
    Scale,
    Pose,
    Visibility,
    Color,
    Emissive,
    EmissiveIntensity,
    Opacity,
    Material,
    Node,
    Model
}

public sealed record WebGlNodeMaterial(
    int Primitive = 0,
    int Slot = 0,
    string? Color = null,
    string? Emissive = null,
    double? EmissiveIntensity = null,
    double? Opacity = null);

public sealed record WebGlNodeChange(
    WebGlNodeRef Target,
    WebGlVector3? Position = null,
    WebGlQuaternion? Rotation = null,
    WebGlVector3? Scale = null,
    WebGlVector3? Pivot = null,
    WebGlNodeSpace Space = WebGlNodeSpace.Local,
    bool? Visible = null,
    WebGlNodeMaterial? Material = null,
    WebGlNodeReset Reset = WebGlNodeReset.None);

public sealed record WebGlNodePose(
    WebGlVector3? Position = null,
    WebGlQuaternion? Rotation = null,
    WebGlVector3? Scale = null);

public sealed record WebGlAttachment(
    WebGlNodeRef Child,
    WebGlNodeRef? Parent = null,
    WebGlNodePose? Offset = null,
    bool KeepWorld = false,
    bool RestorePrior = false);

[JsonConverter(typeof(JsonStringEnumConverter<WebGlClipAction>))]
public enum WebGlClipAction {
    Play,
    Pause,
    Resume,
    Seek,
    Speed,
    Stop
}

public sealed record WebGlClipCommand(
    string ObjectId,
    WebGlClipAction Action,
    int? Index = null,
    string? Name = null,
    double? Seconds = null,
    double? Speed = null,
    bool Loop = false,
    bool Hold = false);
