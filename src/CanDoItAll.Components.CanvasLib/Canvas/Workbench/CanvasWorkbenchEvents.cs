using System.Text.Json.Serialization;

namespace CanDoItAll.Components.CanvasLib;

public sealed record CanvasWorkbenchSelectionChangedEventArgs(
    string? PrimaryNodeId,
    IReadOnlyList<string> SelectedNodeIds);

public sealed record CanvasWorkbenchContextActionRequest(
    string? NodeId,
    string ActionId,
    double X,
    double Y,
    string TargetKind = "node",
    string? LinkSourceId = null,
    string? LinkTargetId = null,
    string? LinkKind = null,
    string? LinkSourcePortId = null,
    string? LinkTargetPortId = null) {
    public const string CreateVisualLink = "relationship:create";
}

public sealed record CanvasWorkbenchCreateActionRequest(
    string ActionId,
    string? SourceNodeId,
    double X,
    double Y,
    string? ParentNodeId,
    string Title,
    string Subtitle,
    string Notes,
    string PlacementKind,
    string CreateMode,
    string ObjectSubtype,
    CanvasWorkbenchUploadedFile? UploadedFile,
    IReadOnlyList<CanvasWorkbenchInputValue>? InputValues = null) {
    public Guid? ComposerOpeningId { get; init; }
    public Guid? ComposerSubmissionId { get; init; }
}

public sealed record CanvasWorkbenchNodeEditRequest(
    string NodeId,
    string Title,
    string Notes) {
    public Guid? ComposerOpeningId { get; init; }
    public Guid? ComposerSubmissionId { get; init; }
    public bool HasExplicitTitle { get; init; }
}

public sealed record CanvasWorkbenchComposerOpening(
    Guid OpeningId,
    CanvasWorkbenchCreateActionRequest? CreateRequest,
    CanvasWorkbenchNodeEditRequest? EditRequest);

[JsonConverter(typeof(JsonStringEnumConverter<CanvasWorkbenchComposerResultKind>))]
public enum CanvasWorkbenchComposerResultKind {
    Committed,
    Rejected,
    Unconfirmed,
    HandedOff
}

public sealed record CanvasWorkbenchComposerResult(
    Guid OpeningId,
    Guid SubmissionId,
    CanvasWorkbenchComposerResultKind Kind,
    string Message);

public sealed record CanvasWorkbenchComposerDraft(Guid OpeningId, long Revision, bool HasPendingInput, bool CanApply,
    CanvasWorkbenchCreateActionRequest? CreateRequest, CanvasWorkbenchNodeEditRequest? EditRequest);

public sealed record CanvasWorkbenchComposerApplyRequest(Guid OpeningId, long ExpectedRevision,
    CanvasWorkbenchCreateActionRequest? CreateRequest, CanvasWorkbenchNodeEditRequest? EditRequest);

[JsonConverter(typeof(JsonStringEnumConverter<CanvasWorkbenchComposerApplyStatus>))]
public enum CanvasWorkbenchComposerApplyStatus { Applied, Retired, InputChanged, PendingInput, OutcomeRequiresReview, ShapeChanged }

public sealed record CanvasWorkbenchComposerApplyResult(CanvasWorkbenchComposerApplyStatus Status, long Revision);

public sealed record CanvasWorkbenchNodePositionChange(
    string NodeId,
    double X,
    double Y);

public sealed record CanvasWorkbenchNodesMovedEventArgs(
    IReadOnlyList<CanvasWorkbenchNodePositionChange> Positions);

[JsonConverter(typeof(JsonStringEnumConverter<CanvasWorkbenchClipboardAction>))]
public enum CanvasWorkbenchClipboardAction
{
    Copy,
    Cut,
    Paste,
    Duplicate
}

public sealed record CanvasWorkbenchClipboardRequest(
    CanvasWorkbenchClipboardAction Action,
    string SurfaceId,
    string? PrimaryNodeId,
    IReadOnlyList<string> SelectedNodeIds,
    CanvasWorkbenchPoint? AnchorWorld = null);

public sealed record CanvasWorkbenchComposerCloseRequest(Guid OpeningId, long Revision, bool HasPendingSubmission, bool HasUnconfirmedOutcome);
