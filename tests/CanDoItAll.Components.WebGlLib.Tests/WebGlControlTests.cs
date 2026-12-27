using System.Text.Json;
using Microsoft.AspNetCore.Components;

namespace CanDoItAll.Components.WebGlLib.Tests;

public sealed class WebGlControlTests {
    private static readonly WebGlNodeRef Target = new("A", 3);
    private static readonly WebGlBindingIdentity Identity = new("epoch", 1, 2, 3);
    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    [Theory]
    [InlineData(WebGlControlKind.MomentaryButton)]
    [InlineData(WebGlControlKind.ToggleSwitch)]
    [InlineData(WebGlControlKind.RotaryKnob)]
    [InlineData(WebGlControlKind.RotaryEncoder)]
    [InlineData(WebGlControlKind.SteppedSelector)]
    [InlineData(WebGlControlKind.LinearSlider)]
    [InlineData(WebGlControlKind.Lever)]
    [InlineData(WebGlControlKind.TouchSurface)]
    public async Task Binding_and_event_round_trip(WebGlControlKind kind) {
        WebGlControlValue value = kind switch {
            WebGlControlKind.MomentaryButton or WebGlControlKind.ToggleSwitch => new(Active: false),
            WebGlControlKind.TouchSurface => new(Point: new(0, 0)),
            _ => new(Scalar: 0)
        };
        var control = new WebGlControl("sample", Target, kind) {
            Value = value,
            Step = kind is WebGlControlKind.RotaryEncoder or WebGlControlKind.SteppedSelector ? Math.PI / 6 : null,
            Count = kind == WebGlControlKind.SteppedSelector ? 4 : null
        };
        WebGlBindingValidation.Snapshot(new(1) { Controls = [control] }, WebGlSceneProjectionModes.Perspective);
        string json = JsonSerializer.Serialize(control, Web);
        Assert.Equal(control, JsonSerializer.Deserialize<WebGlControl>(json, Web));
        Assert.Contains($"\"kind\":\"{kind}\"", json);
        var payload = new WebGlControlEventArgs(Identity, control.Id, 4, kind, WebGlControlInput.Pointer,
            WebGlControlPhase.End, value, value, 0);
        WebGlControlEventArgs? received = null;
        var view = new WebGlSceneView();
        var callback = EventCallback.Factory.Create<WebGlControlEventArgs>(this, args => received = args);
        ParameterView.FromDictionary(new Dictionary<string, object?> {
            [nameof(WebGlSceneView.ControlChanged)] = callback
        }).SetParameterProperties(view);
        var decoded = JsonSerializer.Deserialize<WebGlControlEventArgs>(JsonSerializer.Serialize(payload, Web), Web);
        Assert.NotNull(decoded);
        await view.OnControlChanged(decoded);
        Assert.Equal(payload, received);
        await view.DisposeAsync();
    }

    [Fact]
    public void Rejects_invalid_axes_and_behavior_combinations() {
        var slider = new WebGlControl("slide", Target, WebGlControlKind.LinearSlider);
        var lever = slider with { Kind = WebGlControlKind.Lever };
        var selector = slider with { Kind = WebGlControlKind.SteppedSelector, Step = 1, Count = 2 };
        var point = slider with { Kind = WebGlControlKind.TouchSurface };
        WebGlControl[] invalid = [
            slider with { Kind = (WebGlControlKind)999 },
            slider with { Axis = default },
            slider with { Pivot = new(0, double.NaN, 0) },
            slider with { Step = 0 },
            slider with { Minimum = 1 },
            slider with { Value = new(Scalar: 2) },
            slider with { Value = new(Active: false) },
            slider with { Wrap = true },
            slider with { Spring = true },
            slider with { ChangesPerSecond = 1000 },
            slider with { AcknowledgementTimeoutMs = 0 },
            slider with { Preview = new(new("A", 2), WebGlPreviewKind.Rotate, default) },
            slider with { Kind = WebGlControlKind.RotaryEncoder, Step = 0.1, Value = new(Scalar: 0.2) },
            slider with { Kind = WebGlControlKind.MomentaryButton, Value = new(Active: true) },
            selector with { Count = 1 },
            selector with { Value = new(Scalar: 2) },
            lever with { Spring = true, Neutral = 2 },
            point with { Value = new(Point: new(-0.1, 0)) },
            point with { Value = new(Point: new(0, double.PositiveInfinity)) }
        ];
        foreach (var control in invalid) {
            Assert.Throws<ArgumentException>(() => WebGlControlValidation.Controls([control]));
        }
    }

    [Fact]
    public void Rejects_duplicate_inputs_or_overlapping_outputs() {
        var first = new WebGlControl("one", Target, WebGlControlKind.ToggleSwitch) {
            Preview = new(new("A", 2), WebGlPreviewKind.Rotate, new(0, 0, 1))
        };
        var second = first with { Id = "two", Target = new("A", 4) };
        Assert.Throws<ArgumentException>(() => WebGlControlValidation.Controls([first, second]));
        Assert.Throws<ArgumentException>(() => WebGlControlValidation.Controls([first, second with { Preview = null, Target = Target }]));
        Assert.Throws<ArgumentException>(() => WebGlControlValidation.Controls([first, second with { Id = first.Id, Preview = null }]));
        WebGlControlValidation.Controls([first, second with { Disabled = true }]);
    }

    [Fact]
    public void Requires_valid_wire_identity_for_acknowledgement() {
        var ack = new WebGlControlAcknowledgement("input", 12, Identity, true);
        WebGlControlValidation.Acknowledgement(ack);
        Assert.Throws<ArgumentException>(() => WebGlControlValidation.Acknowledgement(ack with { GestureId = 0 }));
        Assert.Throws<ArgumentException>(() => WebGlControlValidation.Acknowledgement(
            ack with { Identity = Identity with { Sequence = long.MaxValue } }));
    }
}
