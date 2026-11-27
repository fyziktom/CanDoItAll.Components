# Building interactive workspaces with CanvasLib

CanvasLib is for a different class of UI from a conventional form or dashboard. A Canvas workbench is an interactive surface: users select, arrange, navigate, inspect, and create relationships while remaining in one focused workspace. This guide describes the boundary that keeps those applications maintainable.

![CanvasLib architecture](../assets/canvas-layered-model.png)

## The mental model

Keep application truth in .NET and use CanvasLib as the renderer and interaction host.

1. Map your domain records to `CanvasWorkbenchSurface`, its nodes, links, chrome, and `CanvasWorkbenchUiState`.
2. Render the typed surface with `CanvasWorkbench`.
3. Handle component callbacks by applying business rules, updating your state, and persisting it when appropriate.
4. Render tool windows inside `OverlayContent` and retain their `CanvasWorkbenchWindowState` alongside the rest of the UI state.

Set `Chrome.AllowVisualLinks` to enable undirected links on nodes with standard handles. In authoring mode,
drag any handle to a second node or its handle. The host receives `CanvasWorkbenchContextActionRequest.CreateVisualLink`
with the original `LinkSourceId` and `LinkTargetId`. The host supplies its relationship kind when persisting
the command. Mark each visual relationship with `CanvasWorkbenchLink.IsVisualLink` to draw a dashed violet
line in both editable and read-only views. A `DependsOn` link uses a solid blue arrow, and both links can
be selected separately in Delete mode. Escape or releasing outside a valid destination cancels the gesture.

The browser runtime draws and manages the stage; it does not become the source of truth for domain data. This makes a reload, navigation, collaboration update, or server-side validation a normal state-management problem instead of a canvas-specific exception.

Hosts that require original editor ownership can provide `ComposerOpened` and
`ComposerClosed`. This opts into a unique opening ID carried by subsequent generic
create and inline note edit requests. Capture native admission and original targets
when the opening arrives, retire canceled openings, and admit each submission once.
The composer continues to close after submission; its host must retain accepted IDs
and uncertain results independently of any replacement editor. Other consumers do
not opt in implicitly. Invalid browser input prevents submission and remains in the
editor; numeric and local timestamp inputs accept fractional precision.

### Creation and editing composers

`RequiresInput` actions use a compact creation wizard. Only one section is visible;
required `InputFields` and attachments come before optional settings and notes. Group
related inputs with `SectionKey`, `SectionTitle` and `SectionDescription`. Back, Next
and Skip retain the original controls and values. Create can finish from any step once
the required values are present; invalid native input reveals its section before focus.
Required selects with one fixed choice display that value as context; a group containing
only fixed choices joins Details without adding a step, and still contributes its values.
Enter in a single-line field advances to the next step. Textareas, selects, buttons
and IME composition retain their native keyboard behavior.

Pass `PlacementKind="edit"` on the existing request for a normal form instead of a
wizard. Name, subtitle and notes appear first. Required settings stay visible; empty
optional groups use disclosures and configured groups start expanded. Both modes
focus the name first without stealing focus after the user chooses another control.
Presentation does not change field keys, defaults, payloads, draft revisions or the
host's opening, acknowledgement and close-guard responsibilities. Inline note editing
continues to use Enter to save, Shift+Enter for a newline and Escape to request close.

## When to choose it

Choose CanvasLib when the primary task benefits from spatial work: mapping dependencies, arranging plans, authoring a graph, inspecting a network, or operating a dense calendar. It earns its complexity when selection, viewport position, movable context, and visual relationships are part of the user task.

Do not choose it just to decorate a standard settings, list/detail, table, or form flow. Start with BaseLib in those cases. Add an OverlayLib window only when a page-local tool genuinely needs to stay open over the existing content.

## Host integration

Add `CanvasLibHeadAssets` and `CanvasLibBodyAssets` once in `App.razor`. The generated asset components establish the correct order for CanvasLib and OverlayLib assets. Avoid copying individual runtime scripts into the application.

```razor
<head>
    ...
    <CanvasLibHeadAssets />
</head>
<body>
    ...
    <CanvasLibBodyAssets IncludeRuntimeAssets="true"
                         IncludeCalendarAssets="true" />
</body>
```

## State responsibilities

`CanvasWorkbenchUiState` is designed to travel with the surface. It includes selected and highlighted node IDs, collapsed nodes, group frames, manual positions, zoom/pan, active inspector state, minimap/diagnostic flags, and a dictionary of window states. Persist the parts that make sense for the workflow; do not assume every pointer move must be immediately saved to your backend.

For a stable implementation:

- Use durable IDs for nodes, links, and windows.
- Treat `SelectionChanged`, `NodesMoved`, `NodeEdited`, `ContextActionRequested`, and `ClipboardRequested` as application commands, not persistence mechanisms.
- Normalize `CanvasWorkbenchWindowState` when receiving it from `StateChanged`.
- Restore saved UI state only after validating it against the currently available domain data.

Node selection does not activate dragging. A six-screen-pixel movement threshold keeps
crowded nodes stationary during clicks and double-clicks, then admits the existing drag,
snap and release path. See [node drag intent](node-drag-intent.md) for the interaction
boundary and validation contract.

## Selected-node actions and keyboard ownership

Populate `CanvasWorkbenchNode.ToolbarActions` with existing `CanvasWorkbenchAction` descriptors that the
host permits for that node. The workbench shows a Node actions button and accepts Ctrl+M when exactly one
eligible node is selected. The single toolbar uses screen pixels and follows the node within the visible
canvas bounds; Escape, outside click, selection changes and removal close it. Deletion is only an action
supplied by the host (a `delete` icon is rendered as a cross); no universal delete capability is inferred.

Mark the identifier action with `KeyboardCommand = CanvasWorkbenchKeyboardCommand.CopyIdentifier` to
accept Ctrl+I. Both toolbar clicks and this shortcut emit the existing `ContextActionRequested`; the host
still owns identifier formatting, clipboard writes and mutation admission. Keep other action roles at `None`.
For read-only previews, omit mutating actions. The existing `ClipboardRequested` boundary remains separate
for Ctrl/Cmd+C, X, V and D.

Keyboard commands belong to the focused canvas, not the document. Inputs, selects, contenteditable regions,
overlays and nested canvases retain their own keyboard behavior. Toolbar buttons retain native Tab, Enter
and Space behavior. Repeated accepted commands are suppressed without redispatch; unimplemented commands
such as Undo/Redo remain untouched. Ctrl+M is canvas-specific and otherwise retains browser behavior;
Meta+M is not offered because it can minimize a macOS window. The visible Node actions button is the pointer
alternative. The existing `/canvas` workbench example reports each host action and can remove a sample node.

## Adding a floating inspector

Place canvas-specific windows in `CanvasWorkbench.OverlayContent`. The `CanvasFloatingWindow` wrapper is already restricted to the canvas stage and below the workbench toolbar. Its state type makes it natural to persist a user's chosen geometry with `CanvasWorkbenchUiState.WindowStates`.

```razor
<CanvasWorkbench Surface="@surface">
    <OverlayContent>
        <CanvasFloatingWindow WindowId="node-inspector"
                              Title="Node details"
                              State="@inspector"
                              StateChanged="SaveInspectorState">
            @* Render your domain-specific inspector here. *@
        </CanvasFloatingWindow>
    </OverlayContent>
</CanvasWorkbench>

@code {
    private CanvasWorkbenchWindowState inspector = new();

    private Task SaveInspectorState(CanvasWorkbenchWindowState next)
    {
        inspector = CanvasWorkbenchWindowState.Normalize(next);
        surface.UiState.WindowStates["node-inspector"] = inspector;
        return Task.CompletedTask;
    }
}
```

For a support panel over a normal BaseLib page, use `OverlayWindow` instead. It has the same core runtime but takes `OverlayWindowState` and explicit host selectors, so its boundary is the ordinary page frame rather than a canvas stage.

![Canvas floating inspector inside the workbench](../assets/canvas-floating-window.png)

## Accessibility and validation

Treat a Canvas workspace as an interaction surface, not a picture. Include accessible names and useful node labels, keep important actions reachable from the provided controls, test keyboard behavior, and verify empty, dense, and constrained states. Check that floating windows do not conceal primary work or drift outside the stage after resize and restoration.

The Sandbox at `/groups/canvas` is the starting proof surface: it shows the production-style workbench, selection context, and overlapping canvas windows. Use `/groups/overlays` to compare the same floating-window runtime in an ordinary page frame.

## Further reference

- [CanvasLib package README](../../src/CanDoItAll.Components.CanvasLib/README.md)
- [OverlayLib package README](../../src/CanDoItAll.Components.OverlayLib/README.md)
- [Canvas runtime asset map](../../src/CanDoItAll.Components.CanvasLib/Canvas/README.md)
