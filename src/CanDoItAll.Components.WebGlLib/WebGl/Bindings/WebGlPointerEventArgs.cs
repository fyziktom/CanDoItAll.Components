using System.Text.Json.Serialization;

namespace CanDoItAll.Components.WebGlLib;

[JsonConverter(typeof(JsonStringEnumConverter<WebGlPointerPhase>))]
public enum WebGlPointerPhase {
    Down,
    Move,
    Up,
    Cancel,
    Enter,
    Leave
}

public sealed record WebGlPointerEventArgs(
    WebGlBindingIdentity Identity,
    WebGlPointerPhase Phase,
    long GestureId,
    long PointerId,
    string PointerType,
    bool IsPrimary,
    int Button,
    int Buttons,
    bool AltKey,
    bool CtrlKey,
    bool MetaKey,
    bool ShiftKey,
    double XCss,
    double YCss,
    double MovementX,
    double MovementY,
    double? Pressure,
    WebGlNodeRef? CapturedTarget,
    WebGlHit? Hit,
    string? CancellationReason);
