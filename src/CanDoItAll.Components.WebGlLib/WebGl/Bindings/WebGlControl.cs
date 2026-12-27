using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Components;

namespace CanDoItAll.Components.WebGlLib;

[JsonConverter(typeof(JsonStringEnumConverter<WebGlControlKind>))]
public enum WebGlControlKind {
    MomentaryButton,
    ToggleSwitch,
    RotaryKnob,
    RotaryEncoder,
    SteppedSelector,
    LinearSlider,
    Lever,
    TouchSurface
}

[JsonConverter(typeof(JsonStringEnumConverter<WebGlPreviewKind>))]
public enum WebGlPreviewKind {
    Translate,
    Rotate,
    Point
}

[JsonConverter(typeof(JsonStringEnumConverter<WebGlControlInput>))]
public enum WebGlControlInput {
    Pointer,
    Keyboard
}

[JsonConverter(typeof(JsonStringEnumConverter<WebGlControlPhase>))]
public enum WebGlControlPhase {
    Begin,
    Change,
    End,
    Cancel
}

[JsonConverter(typeof(JsonStringEnumConverter<WebGlControlButton>))]
public enum WebGlControlButton {
    Primary,
    Auxiliary,
    Secondary
}

public sealed record WebGlControlValue(bool? Active = null, double? Scalar = null, WebGlVector2? Point = null);

public sealed record WebGlControlPreview(
    WebGlNodeRef Target,
    WebGlPreviewKind Kind,
    WebGlVector3 Axis,
    double Scale = 1,
    WebGlVector3? Pivot = null,
    WebGlVector3? SecondAxis = null);

public sealed record WebGlControl(string Id, WebGlNodeRef Target, WebGlControlKind Kind) {
    public WebGlControlValue? Value { get; init; }
    public WebGlControlPreview? Preview { get; init; }
    public WebGlVector3 Axis { get; init; } = Kind == WebGlControlKind.LinearSlider ? new(1, 0, 0) : new(0, 0, 1);
    public WebGlVector3 Pivot { get; init; }
    public double Minimum { get; init; }
    public double Maximum { get; init; } = 1;
    public double Gain { get; init; } = 1;
    public double? Step { get; init; }
    public int? Count { get; init; }
    public bool Wrap { get; init; }
    public bool Reverse { get; init; }
    public bool Spring { get; init; }
    public double Neutral { get; init; }
    public bool CancelOutside { get; init; }
    public bool Disabled { get; init; }
    public bool LocalOnly { get; init; }
    public WebGlControlButton Button { get; init; }
    public ElementReference? KeyboardElement { get; init; }
    public int ChangesPerSecond { get; init; }
    public int AcknowledgementTimeoutMs { get; init; } = 3_000;
}

public sealed record WebGlControlEventArgs(
    WebGlBindingIdentity Identity,
    string BindingId,
    long GestureId,
    WebGlControlKind Kind,
    WebGlControlInput Input,
    WebGlControlPhase Phase,
    WebGlControlValue Previous,
    WebGlControlValue Proposed,
    long StepDelta);

public sealed record WebGlControlAcknowledgement(
    string BindingId,
    long GestureId,
    WebGlBindingIdentity Identity,
    bool Accepted);
