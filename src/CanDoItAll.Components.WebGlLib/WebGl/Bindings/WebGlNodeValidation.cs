using static CanDoItAll.Components.WebGlLib.WebGlBindingValidation;

namespace CanDoItAll.Components.WebGlLib;

internal static class WebGlNodeValidation {
    internal static void Validate(WebGlNodeChange value) {
        ArgumentNullException.ThrowIfNull(value);
        Node(value.Target);
        Require(Enum.IsDefined(value.Space) && Enum.IsDefined(value.Reset));
        ValidatePose(value.Position, value.Rotation, value.Scale);
        bool hasTransform = value.Position.HasValue || value.Rotation is not null || value.Scale.HasValue;
        if (value.Pivot is { } pivot) {
            Vector(pivot);
            Require(value.Rotation is not null || value.Scale.HasValue);
        }

        bool resetsSlot = value.Reset is WebGlNodeReset.Color or WebGlNodeReset.Emissive or
            WebGlNodeReset.EmissiveIntensity or WebGlNodeReset.Opacity or WebGlNodeReset.Material;
        if (value.Reset == WebGlNodeReset.None) {
            Require(hasTransform || value.Visible.HasValue || value.Material is not null);
        } else {
            Require(!hasTransform && !value.Visible.HasValue && (resetsSlot || value.Material is null));
        }

        if (value.Material is not { } material) {
            return;
        }

        Material(new WebGlMaterialRef(value.Target, material.Primitive, material.Slot));
        bool hasFields = material.Color is not null || material.Emissive is not null ||
            material.EmissiveIntensity.HasValue || material.Opacity.HasValue;
        Require(hasFields != resetsSlot);
        ValidateColor(material.Color);
        ValidateColor(material.Emissive);
        if (material.EmissiveIntensity is { } intensity) {
            Finite(intensity);
            Require(intensity >= 0);
        }

        Require(material.Opacity is null or (>= 0 and <= 1));
    }

    internal static void Validate(WebGlAttachment value) {
        ArgumentNullException.ThrowIfNull(value);
        Node(value.Child);
        if (value.Parent is null) {
            Require(value.Offset is null && !value.KeepWorld);
            return;
        }

        Node(value.Parent);
        Require(value.Parent.ObjectId != value.Child.ObjectId && !value.RestorePrior);
        if (value.Offset is { } offset) {
            Require(!value.KeepWorld);
            ValidatePose(offset.Position, offset.Rotation, offset.Scale);
        }
    }

    internal static void Validate(WebGlClipCommand value) {
        ArgumentNullException.ThrowIfNull(value);
        Id(value.ObjectId);
        Require(Enum.IsDefined(value.Action));
        if (value.Name is not null) {
            Id(value.Name);
        }

        bool play = value.Action == WebGlClipAction.Play;
        if (play) {
            Require((value.Index is >= 0 && value.Name is null) || (value.Index is null && value.Name is not null));
            Require(!value.Loop || !value.Hold);
        } else {
            Require(value.Index is null && value.Name is null && !value.Loop && !value.Hold);
        }

        if (value.Speed is { } speed) {
            Finite(speed);
            Require(speed > 0 && (play || value.Action == WebGlClipAction.Speed));
        } else {
            Require(value.Action != WebGlClipAction.Speed);
        }

        if (value.Seconds is { } seconds) {
            Finite(seconds);
            Require(play || value.Action == WebGlClipAction.Seek);
        } else {
            Require(value.Action != WebGlClipAction.Seek);
        }
    }

    private static void ValidateColor(string? color) {
        if (color is not null) {
            Require(color is ['#', _, _, _, _, _, _] && color.AsSpan(1).IndexOfAnyExcept("0123456789abcdefABCDEF") < 0);
        }
    }

    private static void ValidatePose(WebGlVector3? position, WebGlQuaternion? rotation, WebGlVector3? scale) {
        if (position is { } translation) {
            Vector(translation);
        }

        if (scale is { } size) {
            Vector(size);
            Require(size.X != 0 && size.Y != 0 && size.Z != 0);
        }

        if (rotation is { } q) {
            double magnitude = double.Hypot(double.Hypot(q.X, q.Y), double.Hypot(q.Z, q.W));
            Require(magnitude > 0 && double.IsFinite(magnitude));
        }
    }
}
