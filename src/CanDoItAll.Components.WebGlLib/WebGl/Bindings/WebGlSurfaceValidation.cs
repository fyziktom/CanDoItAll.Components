using static CanDoItAll.Components.WebGlLib.WebGlBindingValidation;

namespace CanDoItAll.Components.WebGlLib;

internal static class WebGlSurfaceValidation {
    private const int MaximumBytes = 512 * 512 * 4;

    internal static void Bindings(IReadOnlyList<WebGlSurfaceBinding> definitions) {
        ArgumentNullException.ThrowIfNull(definitions);
        Require(definitions.Count <= 16);
        var ids = new HashSet<string>(StringComparer.Ordinal);
        var destinations = new HashSet<WebGlSurfaceDestination>();
        var offscreen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var surface in definitions) {
            ArgumentNullException.ThrowIfNull(surface);
            Id(surface.Id);
            Require(ids.Add(surface.Id) && Enum.IsDefined(surface.Source));
            Require(surface.ByteLimit is > 0 and <= MaximumBytes);
            Require(ValidateSize(surface.Width, surface.Height) <= surface.ByteLimit);
            Require(surface.Destinations is { Count: > 0 and <= 32 });
            foreach (var destination in surface.Destinations) {
                ArgumentNullException.ThrowIfNull(destination);
                Material(destination.Target);
                Require(Enum.IsDefined(destination.Channel) && destinations.Add(destination));
            }

            var included = surface.IncludedObjectIds ?? [];
            Require(surface.Source == WebGlSurfaceSource.RenderTarget
                ? included.Count is > 0 and <= 32
                : included.Count == 0);
            Require(included.Distinct(StringComparer.Ordinal).Count() == included.Count);
            foreach (var objectId in included) {
                Id(objectId);
                offscreen.Add(objectId);
            }
        }

        Require(!destinations.Any(destination => offscreen.Contains(destination.Target.Node.ObjectId)));
    }

    internal static void Frame(WebGlSurfaceFrame frame, byte[]? rgba) {
        ArgumentNullException.ThrowIfNull(frame);
        Id(frame.Id);
        var identity = frame.Identity;
        ArgumentNullException.ThrowIfNull(identity);
        Id(identity.Epoch);
        Require(identity.Revision is >= 0 and <= MaxSafeInteger);
        Require(identity.Sequence is > 0 and <= MaxSafeInteger);
        Require(identity.Generation is > 0 and <= MaxSafeInteger);
        int bytes = ValidateSize(frame.Width, frame.Height);
        if (rgba is not null) {
            Require(rgba.Length == bytes && frame.Svg is null && frame.Element is null);
        } else if (frame.Svg is not null) {
            Require(frame.Element is null);
            WebGlSurfaceSvg.Validate(frame.Svg);
        } else if (frame.Element is { } element) {
            Require(!string.IsNullOrEmpty(element.Id));
        }
    }

    private static int ValidateSize(int width, int height) {
        Require(width is > 0 and <= 512 && height is > 0 and <= 512);
        return checked(width * height * 4);
    }
}
