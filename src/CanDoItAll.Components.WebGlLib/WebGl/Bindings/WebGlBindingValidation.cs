using System.Diagnostics.CodeAnalysis;
using System.Text.RegularExpressions;

namespace CanDoItAll.Components.WebGlLib;

internal static partial class WebGlBindingValidation {
    internal const long MaxSafeInteger = 9_007_199_254_740_991;

    internal static void Require([DoesNotReturnIf(false)] bool valid) {
        if (!valid) {
            throw new ArgumentException("Invalid WebGL binding value.");
        }
    }

    internal static void Id(string? id) => Require(!string.IsNullOrWhiteSpace(id) && id.Length <= 256);
    internal static void Finite(double value) => Require(double.IsFinite(value));

    internal static void Vector(WebGlVector3 value) {
        Finite(value.X);
        Finite(value.Y);
        Finite(value.Z);
    }

    [GeneratedRegex(@"\A(?:/(?:0|[1-9][0-9]*))+\z", RegexOptions.NonBacktracking)]
    private static partial Regex SourcePath();

    internal static void Node(WebGlNodeRef node) {
        ArgumentNullException.ThrowIfNull(node);
        Id(node.ObjectId);
        Require((node.Root ? 1 : 0) + (node.Index.HasValue ? 1 : 0) +
            (node.Path is null ? 0 : 1) + (node.Name is null ? 0 : 1) == 1);
        Require(node.Index is null or >= 0);
        if (node.Path is { } path) {
            Require(path.Length <= 2048 && SourcePath().IsMatch(path));
        }
        if (node.Name is { } name) {
            Id(name);
        }
    }

    internal static void Material(WebGlMaterialRef target) {
        ArgumentNullException.ThrowIfNull(target);
        Node(target.Node);
        Require(target.Primitive >= 0 && target.Slot >= 0);
    }

    internal static void Snapshot(WebGlSceneBindings bindings, string projection) {
        Require(bindings.Revision is >= 0 and <= MaxSafeInteger);
        Require(bindings.Picks is { Count: <= 4096 } && bindings.Controls is { Count: <= 256 } &&
            bindings.Nodes is { Count: <= 1024 } && bindings.Attachments is { Count: <= 256 } &&
            bindings.Surfaces is { Count: <= 16 });
        HashSet<string> objects = new(StringComparer.Ordinal);
        foreach (var pick in bindings.Picks) {
            ArgumentNullException.ThrowIfNull(pick);
            Id(pick.ObjectId);
            Require(objects.Add(pick.ObjectId) && Enum.IsDefined(pick.Policy));
            Require((pick.Targets?.Count ?? 0) <= 256 && (pick.Colliders?.Count ?? 0) <= 256);
            Require((pick.Policy == WebGlPickPolicy.NamedNodes) == (pick.Targets?.Count > 0));
            Require((pick.Policy == WebGlPickPolicy.CustomColliders) == (pick.Colliders?.Count > 0));
            foreach (var target in pick.Targets ?? []) {
                Node(target);
                Require(target.ObjectId == pick.ObjectId);
            }
            foreach (var collider in pick.Colliders ?? []) {
                ValidateCollider(pick.ObjectId, collider);
            }
        }
        foreach (var change in bindings.Nodes) {
            WebGlNodeValidation.Validate(change);
        }
        foreach (var edge in bindings.Attachments) {
            WebGlNodeValidation.Validate(edge);
            Require(edge.Parent is not null);
        }
        WebGlControlValidation.Controls(bindings.Controls);
        WebGlSurfaceValidation.Bindings(bindings.Surfaces);
        if (bindings.Inspection is { } limits) {
            foreach (var value in new[] { limits.Near, limits.Far, limits.MinDistance, limits.MaxDistance,
                limits.MinPolarAngle, limits.MaxPolarAngle, limits.MinZoom, limits.MaxZoom }) {
                Finite(value);
            }
            Require((projection == WebGlSceneProjectionModes.Orthographic || limits.Near > 0) && limits.Far > limits.Near);
            Require(limits.MinDistance > 0 && limits.MaxDistance >= limits.MinDistance);
            Require(limits.MinPolarAngle >= 0 && limits.MaxPolarAngle <= Math.PI && limits.MinPolarAngle <= limits.MaxPolarAngle);
            Require(limits.MinZoom > 0 && limits.MaxZoom >= limits.MinZoom);
        }
    }

    private static void ValidateCollider(string id, WebGlCollider collider) {
        ArgumentNullException.ThrowIfNull(collider);
        Node(collider.Target);
        Vector(collider.Center);
        Require(collider.Target.ObjectId == id && Enum.IsDefined(collider.Shape));
        Require((collider.Shape == WebGlColliderShape.Box) == collider.Size.HasValue);
        Require((collider.Shape == WebGlColliderShape.Sphere) == collider.Radius.HasValue);
        Require((collider.Shape == WebGlColliderShape.Mesh) == (collider.Proxy is not null));
        if (collider.Size is { } size) {
            Vector(size);
            Require(size is { X: > 0, Y: > 0, Z: > 0 });
        }
        if (collider.Radius is { } radius) {
            Finite(radius);
            Require(radius > 0);
        }
        if (collider.Proxy is { } proxy) {
            Node(proxy);
            Require(proxy.ObjectId == id);
        }
    }

    internal static void Batch(WebGlBindingBatch batch) {
        ArgumentNullException.ThrowIfNull(batch);
        Id(batch.RequestId);
        Id(batch.Epoch);
        Require(batch.Revision is >= 0 and <= MaxSafeInteger && batch.Generations is { Count: > 0 and <= 512 });
        Require(batch.Operations is { Count: > 0 and <= 256 });
        foreach (var (id, generation) in batch.Generations) {
            Id(id);
            Require(generation is > 0 and <= MaxSafeInteger);
        }
        foreach (var op in batch.Operations) {
            ArgumentNullException.ThrowIfNull(op);
            switch (op) {
                case { Node: { } node, Clip: null, Attachment: null }:
                    WebGlNodeValidation.Validate(node);
                    Require(batch.Generations.ContainsKey(node.Target.ObjectId));
                    break;
                case { Node: null, Clip: { } clip, Attachment: null }:
                    WebGlNodeValidation.Validate(clip);
                    Require(batch.Generations.ContainsKey(clip.ObjectId));
                    break;
                case { Node: null, Clip: null, Attachment: { } edge }:
                    WebGlNodeValidation.Validate(edge);
                    Require(batch.Generations.ContainsKey(edge.Child.ObjectId));
                    Require(edge.Parent is null || batch.Generations.ContainsKey(edge.Parent.ObjectId));
                    break;
                default:
                    throw new ArgumentException("Specify exactly one binding operation.", nameof(batch));
            }
        }
    }
}
