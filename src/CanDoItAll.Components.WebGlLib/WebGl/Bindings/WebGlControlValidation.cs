using static CanDoItAll.Components.WebGlLib.WebGlBindingValidation;

namespace CanDoItAll.Components.WebGlLib;

internal static class WebGlControlValidation {
    internal static void Acknowledgement(WebGlControlAcknowledgement value) {
        ArgumentNullException.ThrowIfNull(value);
        Id(value.BindingId);
        ArgumentNullException.ThrowIfNull(value.Identity);
        Id(value.Identity.Epoch);
        Require(value.GestureId is > 0 and <= MaxSafeInteger &&
            value.Identity.Generation is > 0 and <= MaxSafeInteger &&
            value.Identity.Revision is >= 0 and <= MaxSafeInteger &&
            value.Identity.Sequence is > 0 and <= MaxSafeInteger);
    }

    internal static void Controls(IReadOnlyList<WebGlControl> controls) {
        ArgumentNullException.ThrowIfNull(controls);
        Require(controls.Count <= 256);
        HashSet<string> ids = new(StringComparer.Ordinal);
        HashSet<(WebGlNodeRef, WebGlControlButton)> inputs = [];
        HashSet<WebGlNodeRef> previews = [];
        HashSet<string> keys = new(StringComparer.Ordinal);
        foreach (var control in controls) {
            ArgumentNullException.ThrowIfNull(control);
            Id(control.Id);
            Node(control.Target);
            Require(ids.Add(control.Id));
            ValidateBehavior(control);
            if (!control.Disabled) {
                Require(inputs.Add((control.Target, control.Button)));
                if (control.KeyboardElement is { } keyboard) {
                    Require(!string.IsNullOrWhiteSpace(keyboard.Id) && keys.Add(keyboard.Id));
                }
            }

            if (control.Preview is { } preview) {
                Node(preview.Target);
                Require(control.Disabled || previews.Add(preview.Target));
                Require(Enum.IsDefined(preview.Kind));
                Require((preview.Kind == WebGlPreviewKind.Point) == (control.Kind == WebGlControlKind.TouchSurface));
                Direction(preview.Axis);
                Finite(preview.Scale);
                if (preview.Pivot is { } pivot) {
                    Require(preview.Kind == WebGlPreviewKind.Rotate);
                    Vector(pivot);
                }

                Require((preview.Kind == WebGlPreviewKind.Point) == preview.SecondAxis.HasValue);
                if (preview.SecondAxis is { } second) {
                    Direction(second);
                }
            }
        }
    }

    private static void ValidateBehavior(WebGlControl control) {
        var kind = control.Kind;
        Require(Enum.IsDefined(kind) && Enum.IsDefined(control.Button));
        Direction(control.Axis);
        Vector(control.Pivot);
        Finite(control.Gain);
        Finite(control.Minimum);
        Finite(control.Maximum);
        Finite(control.Neutral);
        Require(control.Gain > 0 && control.Minimum < control.Maximum);
        Require(control.ChangesPerSecond is >= 0 and <= 60);
        Require(control.AcknowledgementTimeoutMs is >= 50 and <= 60_000);
        Require(!control.Wrap || kind == WebGlControlKind.SteppedSelector);
        Require(!control.Spring || kind == WebGlControlKind.Lever);
        Require(!control.CancelOutside || kind == WebGlControlKind.TouchSurface);
        Require(kind == WebGlControlKind.SteppedSelector
            ? control.Count is >= 2 and <= 65_536
            : control.Count is null);
        Require(control.Step.HasValue || kind is not (WebGlControlKind.RotaryEncoder or WebGlControlKind.SteppedSelector));

        if (control.Step is { } step) {
            Finite(step);
            Require(step > 0 && kind is not (WebGlControlKind.MomentaryButton or WebGlControlKind.ToggleSwitch));
        }

        var value = control.Value;
        if (kind is WebGlControlKind.ToggleSwitch or WebGlControlKind.MomentaryButton) {
            Require(value is null or { Active: not null, Scalar: null, Point: null });
            Require(kind != WebGlControlKind.MomentaryButton || value?.Active != true);
            return;
        }

        if (kind == WebGlControlKind.TouchSurface) {
            Require(value is null or { Active: null, Scalar: null, Point: { X: >= 0 and <= 1, Y: >= 0 and <= 1 } });
            return;
        }

        Require(value is null or { Active: null, Scalar: not null, Point: null });
        var scalar = value?.Scalar ?? (control.Spring ? control.Neutral : 0);
        Finite(scalar);
        if (kind is WebGlControlKind.SteppedSelector or WebGlControlKind.RotaryEncoder) {
            Require(double.IsInteger(scalar) && Math.Abs(scalar) <= MaxSafeInteger);
            if (kind == WebGlControlKind.SteppedSelector) {
                Require(scalar >= 0 && scalar < control.Count);
            }
            return;
        }

        Require(scalar >= control.Minimum && scalar <= control.Maximum);
        Require(kind != WebGlControlKind.Lever || control.Neutral >= control.Minimum && control.Neutral <= control.Maximum);
        Require(!control.Spring || scalar == control.Neutral);
    }

    private static void Direction(WebGlVector3 axis) {
        Vector(axis);
        Require(axis.X * axis.X + axis.Y * axis.Y + axis.Z * axis.Z is > 1e-18 and < double.PositiveInfinity);
    }
}
