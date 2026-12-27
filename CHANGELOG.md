# Changelog

All notable changes to this repository's packages are recorded here, per the changelog rule in `CLAUDE.md`.

## [Unreleased]

## [0.6.0]

### All packages

#### Public interface

- Changed the coordinated version of all ten packages to 0.6.0. Update direct Components references together.
  The target framework remains .NET 11.

#### Internal

- Updated package examples, dependency documentation and the CanvasLib and OverlayLib version approval.

### WebGlLib

#### Public interface

- `WebGlSceneView.Bindings` opts a view into node picking, close inspection, control previews, material
  surfaces, attachments and animation commands. Existing scenes keep their v1 JSON and default picking behavior.
- Added `BindingChanged`, `ControlChanged` and `PointerChanged`, model, hit and diagnostic queries, atomic batches,
  control acknowledgements and surface writes. See [scene bindings](docs/webgl/scene-bindings.md) and
  WebGlSandbox `/bindings`. See the [API review](docs/webgl/scene-bindings-api-review.md) for upgrade details.

#### Internal

- Preserved glTF source identity across clones, guarded late loads, and integrated previews, clips and texture
  uploads with the scene scheduler. Added deterministic and browser checks for teardown and compatibility.
- The local RC proof now checks the evaluated candidate and its dependency versions before either consumer
  runs. The package scope test uses the full repository list of prohibited terms.

### Charts

#### Public interface

- Changed the Blazor-ApexCharts dependency to 8.1.0. Update any direct pins to 8.1.0 or later.

#### Internal

- Updated the Charts project checksum for the new dependency. The public component API is unchanged.

### BaseLib and Gantt

#### Internal

- Changed the test dependencies to bUnit 2.16.3 and AngleSharp 1.11.4. No application changes are required.

## [0.5.0]

### All packages

#### Public interface

- The 0.5.0 packages target .NET 11. Update the target framework and all Components references together.
- Charts now uses Blazor-ApexCharts 8.0.0.

#### Internal

- Refresh Mermaid 13, three.js r187, Material Symbols, Tailwind CSS and the test and build dependencies.
  Verify the committed browser modules and font against the npm lockfile.
- Use asynchronous form validation in the native inputs sample.
- Pin the color palette and asset preview tools to updated Culori, color-name-list and Vue distributions.
- Exercise Mermaid diagrams, OrbitControls and a glTF scene offline in Chromium.

## Earlier development notes (0.4.0 and prior)

### All packages

#### Public interface

- Changed the NuGet version to 0.4.0 for .NET 10. Update direct Components references together and align
  explicitly pinned ASP.NET Core dependencies with 10.0.16.

### CanvasLib and OverlayLib

#### Internal

- Updated the package approval for 0.4.0. The approved dependency list is unchanged.

### BaseLib

#### Internal

- Added license texts for the bundled Material Symbols and Noto fonts to the NuGet package. The font files
  are unchanged. No application changes are required.
- Kept the font licenses outside Tailwind's source folders to preserve the published utility classes.

### BaseLib, CanvasLib, Charts, Gantt, Mermaid, OverlayLib, QRCode and WebGlLib

#### Internal

- Changed ASP.NET Core and dependency injection references to 10.0.16. Align directly pinned host dependencies
  with this patch when consuming the source projects. Public component contracts are unchanged.
- Changed test dependencies to bUnit 2.15.2, AngleSharp 1.10.1, Test SDK 18.13.0 and coverlet 10.1.1.

### CanvasLib

#### Internal

- Changed the calendar asset approval to match the wrapping metrics. No application changes are required.
- Changed the calendar selection panel to wrap its metrics into rows when the panel is narrow. All four metrics
  stay visible without horizontal scrolling. No application changes are required.

### Charts and CanvasLib

#### Behaviour

- Changed chart and calendar shutdown so canceled browser cleanup no longer interrupts Blazor navigation.
  A canceled calendar update still releases the existing controller. No application changes are required.

### BaseLib and Gantt

#### Behaviour

- Changed `Tabs` and `GanttChart` disposal to finish when a departing Blazor circuit cancels browser interop.
  Gantt still releases callbacks, attempts canvas cleanup after a canceled update and reports faults.
  No application changes are required.

### CanvasLib workbench root focus

#### Behaviour

- Focus root selects the requested node once. The browser still recentres the viewport after layout.
  A new selection or a note created immediately afterwards now keeps its focus.

### BaseLib and CanvasLib

#### Internal

- Changed the package approval snapshots to record the BaseLib dialog focus fix and the CanvasLib API and assets
  for visual links and composer choices.

### BaseLib dialogs return the focus to the button that opened them

#### Behaviour

- A `Dialog` (and so every `DialogService` dialog) closed with Escape, its close button or a result now returns the
  focus to the button that opened it also when that button was a `Button` whose `Click` handler awaits the dialog: such
  a button is disabled while its handler runs, which ends only after the dialog closed, so the focus fell to the page.
  The dialog's script now waits until the button is enabled again (at most 5 s) and focuses it then, unless the focus
  moved elsewhere meanwhile. Nothing changes for an opener that is enabled when the dialog closes.
  Proof: IoniSim's browser test WIZ-09 (the editor's "Apply template…" dialog, closed with Escape).

### BaseLib periodic table

#### Public interface

- Added `PeriodicTable`: the 118 elements as buttons (atomic number and symbol) on the conventional 18-column table,
  coloured by block (s, p, d, f), with the lanthanoids La–Lu and actinoids Ac–Lr in two rows below a small gap and
  the "57–71" / "89–103" placeholders in group 3. Bind `@bind-SelectedNumber` (atomic number, null for none) and
  handle `ElementChosen` (`PeriodicTableChoice`: the element and `PeriodicTableChoiceSource.Table` or `List`; raised
  on every choice, after `SelectedNumberChanged`). Pass `States` (atomic number → `PeriodicTableElementState(Available,
  Note)`; elements without an entry are available): an unavailable element stays focusable and choosable (the host
  decides what that means), is dashed, hatched and marked ×, carries `aria-disabled="true"`, and its note is in its
  accessible name and tooltip (`UnavailableText` names the state). The choice is marked ✓ and `aria-pressed="true"`,
  never by colour only. The table is one tab stop: arrow keys move to the next element in the row or the nearest one
  in the next row, Home/End to the row's ends, Enter, Space or a click choose. `ShowSearch` (default true) adds a
  combobox listing up to 12 matches (exact symbol, exact atomic number, then name prefixes, other spellings included).
  `ElementTestIdPrefix` adds `data-testid` hooks (`{prefix}{Symbol}`, `{prefix}search`, `{prefix}list`,
  `{prefix}option-{Symbol}`); element buttons always carry `data-z` and `data-symbol`. Narrow containers scroll the
  table sideways inside the component, never the page. Existing components are unchanged.
  Proof: Sandbox `/data-display#periodic-table`.
- Added `PeriodicTableElements` (`All`, `ByNumber`, `BySymbol`, `Search`) and `PeriodicTableElement` (`AtomicNumber`,
  `Symbol`, `Name`, `Period`, `Group`, `Block`, `Row`, `Column`, `OtherName`) with the current IUPAC symbols and
  English names (aluminium, caesium, sulfur; Nh, Mc, Ts, Og). Layout choice: IUPAC's conventional table, so all
  fifteen lanthanoids and actinoids (including La, Lu, Ac and Lr) sit in display rows 9 and 10, columns 3–17, with
  `Group` 0 and `Block` 'f'; helium is 's'. Hosts preferring the Lu/Lr-in-group-3 convention can classify by
  `AtomicNumber` themselves.

#### Internal

- Added `Tailwind/data-display/periodic-table.css` (`.ui-periodic-table*`, theme tokens only: the soft info, success,
  warning and danger tones colour the s, p, d and f blocks; a forced-colours rule keeps the focus and the choice
  visible) and the colocated `PeriodicTable.razor.js` (moves the focus; keeps the handled keys from scrolling the
  page and Enter in the search field from submitting a form). No inline event-handler attributes, so a strict
  Content Security Policy keeps the behaviour.

### BaseLib tabs under a strict Content Security Policy

#### Public interface

- `Tabs` now implements `IAsyncDisposable` to release its browser module; the renderer disposes it, so consumers need
  no change.

#### Internal

- Changed `Tabs` to keep its navigation keys (the arrows along its `aria-orientation`, Home, End and Space) from
  scrolling the page through a listener added by the colocated `Tabs.razor.js` instead of an inline `onkeydown`
  attribute, which a strict Content Security Policy (`script-src 'self'`) refuses. Same keys and behaviour. The guard
  is an enhancement only: a refused or unavailable module (prerendering, a closed circuit, a strict bUnit renderer)
  is ignored and selection still works.

### WebGlLib float image view and display-window histogram

#### Public interface

- Added `WebGlFloatImageView`: raw sample planes (`WebGlImageSource` with `WebGlImageElementType` float, signed and
  unsigned integers; optional invalid-pixel mask and reference plane) drawn with WebGL2 through a display window
  (`WebGlImageWindow`), gamma, inversion and smoothing, as the samples or as `WebGlImageDisplayMode.NegativeLogRatio`
  against the reference. It outlines a `WebGlImageRegion` and a profile row, pans, zooms and fits on double-click,
  reports the pixel under the pointer (`OnProbe`), load results with statistics and a suggested window (`OnLoaded`,
  `SuggestWindowAsync`) and what it can draw (`OnStatusChanged`: no WebGL2, a lost context, too large, a failed load —
  values and statistics stay available). Display only: samples are never changed.
- Added `WebGlImageWindowHistogram`: the histogram of a view's displayed values (linked by `ViewId`, further views by
  `LinkedViewIds`) on a scale that stays while the window changes; edges and the window are dragged or stepped with
  keys, linked views follow in the browser, `WindowChanged` (bindable) reports the committed window, `WindowInput`
  the moving one, `StatsChanged` the fractions below and above it; `ScaleRevision` refits the scale.
- Added `WebGlImageElementTypes` (descriptor names), `WebGlImageLoadResult`, `WebGlImageProbe`,
  `WebGlImageViewStatus(EventArgs)` and `WebGlImageWindowStats`. Existing WebGlLib components are unchanged.
  Proof: WebGlSandbox `/image-view`.

#### Internal

- Added the ES module `wwwroot/js/image/webgl-image-display.js` (loaded on demand by both components; read-only
  proof hooks on `window.CanDoItAll.webglImage`), `wwwroot/css/image/webgl-image.css` (`.ui-webgl-image*`,
  `.ui-webgl-histogram*`, BaseLib theme tokens with fallbacks, forced-colours rules) in the asset manifest, so
  `WebGlLibHeadAssets` links it, and `InternalsVisibleTo` for the WebGlLib tests.

### BaseLib workspace tab strip

#### Public interface

- Added `WorkspaceTabStrip` with `WorkspaceTab` and `WorkspaceTabStripDensity` for a single, horizontally scrolling
  row of opened workspaces. A tab with `Href` is a link (the host maps the new location back to its tab, so bookmarks
  and reloads restore it; Ctrl+click opens a browser tab); without `Href` it raises `Activate`. It shows unsaved and
  pinned markers, a close control (`Close`), a tab menu offering only the handled commands (`TogglePin`, `MoveLeft`,
  `MoveRight`, `CloseOthers`, `CloseToRight`), an "All tabs" menu from `OverviewThreshold` open tabs and a Reopen menu
  for `RecentItems` (`Reopen`, `ClearRecent`). The host owns the tab list and its persistence; existing components are
  unchanged. Proof: Sandbox `/navigation#workspace-tab-strip`.

#### Internal

- Added `Tailwind/navigation/workspace-tab-strip.css` (`.ui-workspace-tabs*`, theme tokens only) and the colocated
  `WorkspaceTabStrip.razor.js` (menu anchoring for keyboard and pointer, scrolling the shown tab into view).

### CanvasLib composer editing

#### Public interface

- Added `CanvasWorkbenchInputField.SingleChoice` and `MultipleChoice` input modes for optional or required preset
  buttons with `CanvasWorkbenchInputOption.Glyph`. A single choice returns its option value. Multiple choices return
  a JSON array of option values in catalog order. An empty selection returns an empty string in both modes.
- Added `CanvasWorkbenchChrome.CreateInputFields` for settings shared by all creation wizards on a surface.
  Action-specific fields override matching keys. Edit forms continue to use their own fields.

#### Internal

- Changed inline note editors to use the existing canvas surface, text and muted tokens in both themes.
  Enter saves, Shift+Enter adds a line, and Escape cancels through the existing host-owned close guard.
- Changed creation composers to show one section at a time, with required settings and attachments before optional
  notes. Back/Next/Skip retain all fields, and Create can finish once required values are present; invalid fields
  are revealed before focus and validation. Name receives initial focus without stealing later user focus.
- Changed requests with `PlacementKind="edit"` to show a normal name-first form without creation steps. Empty
  optional setting groups use disclosures; configured groups remain open. Existing input keys, payloads,
  draft revisions and acknowledgement/close contracts are unchanged; consumers need no new parameters.
- Changed composer placement to keep its header, scrolling body and actions inside the visible canvas viewport,
  including when the canvas extends below the page viewport or optional groups expand and collapse; the canvas
  toolbar still reserves its space.

### CanvasLib visual links

#### Public interface

- Added `CanvasWorkbenchChrome.AllowVisualLinks`. In authoring mode, dragging a standard node handle onto
  another node emits `CanvasWorkbenchContextActionRequest.CreateVisualLink` with both node IDs. Set
  `CanvasWorkbenchLink.IsVisualLink` to display a dashed violet connection. Explicit input and output ports keep their
  existing flow commands.

#### Internal

- A host refresh during a visual drag keeps the current gesture on the same authoring surface and checks the destination
  against the updated layout. Switching surfaces or tools, removing the source or disabling its handles cancels the drag.
- Changed Workbench rendering to acknowledge the scene sent to the browser. A new link or other change
  received during an earlier render is drawn as soon as that render completes.

### CanvasLib selected-node actions

#### Public interface

- Added `CanvasWorkbenchNode.ToolbarActions` and `CanvasWorkbenchAction.KeyboardCommand` (`None` or
  `CopyIdentifier`). Reuse host-owned action descriptors to offer a fixed-size selected-node toolbar via
  Ctrl+M or the visible Node actions button; Ctrl+I requests the advertised identifier action through
  `ContextActionRequested`. Empty action lists preserve consumers without inventing delete or copy semantics.

#### Internal

- Changed both canvas keyboard routes to share one scoped dispatcher. Editing controls, nested canvases and
  overlays retain their own keys; native toolbar activation and existing host clipboard commands are preserved.
  Unimplemented shortcuts are not consumed. The toolbar retires on selection/removal, outside click or Escape,
  and stays inside the visible canvas viewport without scaling its buttons with scene zoom.
- Changed the SandboxWasm asset check to enforce the CanvasLib manifest's runtime script order and unique
  inclusion, including the new keyboard/toolbar module. Toolbar glyphs use the compact screen-space size.
- Changed the main Node actions entry to the existing icon-button convention so desktop canvas chrome keeps
  its available width; its accessible label, shortcut hint, disabled explanation and labeled action toolbar remain.

### OverlayLib and CanvasLib

#### Public interface

- Added `--ui-overlay-*` color overrides for overlay/toolbox surfaces, text, borders, shadows and status tones.
  They follow each `data-ui-theme` boundary; `IncludeBaseLibStyles="false"` retains the existing light fallback.
- Fixed `CanvasLibHeadAssets` to include CanvasLib's scoped stylesheet alongside its global workbench styles.
  Hosts already using this asset component need no extra import for `CanvasOverlayDialog` paint and layout.

#### Internal

- Changed `CanvasOverlayDialog` to use the existing `--ui-overlay-*` surface, text, border and shadow tokens,
  including live theme changes. Inline sizing no longer overrides its theme paint; no consumer changes are required.
- Changed disabled overlay and canvas actions to retain opaque, readable labels and icons without changing callbacks.
- Changed the canvas stage to a solid `BackgroundMid` fill in both themes, removing the backdrop gradient and glow.
  Existing theme tokens and the dot grid remain available; no consumer code changes are required.
- Changed calendar labels and canvas read-only subtitles, status text and preview metadata to the semantic muted
  foreground, keeping secondary content readable in both themes without changing interactions or decorative paint.
- Changed overlay windows, toolbox search/status controls, canvas primary nodes and accent washes to retain
  readable foreground/background pairs in dark mode. Viewport-preview labels and status notices also retain
  their matching foregrounds. Window state, gestures and tab behavior are unchanged.

- Fixed canceled browser cleanup during `OverlayWindow` and `AccessibilityMirrorLayer` disposal so retired components
  do not raise another renderer failure. Overlay callbacks are always released, and mirror disposal runs only once.
  Active create/update failures remain observable; no consumer API changes are required.
- Fixed canvas toolbar items shrinking under pressure: actions keep their width while the existing toolbar scrolls
  horizontally, preserving labels and click targets on crowded desktop workspaces.

### BaseLib integration with current development

#### Public interface

- Added optional `IPageHeaderOutlet` / `PageHeaderPresentation` shell composition. A cascaded outlet renders page
  title, description, actions and stats in the owning shell; pages still render inline without one.
  Each parameter update refreshes the outlet so reused fragments display their current captured values.
- Changed `TextAreaInput` to preserve pending drafts across unchanged parent renders and retain the semantic
  `TextAreaSize` / `Rows`, `Disabled`, `ReadOnly`, and `Change` contract while supporting `EditForm` validation.
- Added eight explicitly selectable robot SVG assets (`assets/identity/avatars/robot-01.svg` through `robot-08.svg`).
  `Avatar` continues to choose bundled human portraits by default.

#### Internal

- Changed disabled buttons, form controls, pickers, tabs, lists and wizard actions to readable semantic foregrounds
  instead of compounded opacity. Native disabled behavior and existing checked/selected states are preserved.
- Added a `CanvasOverlayDialog` example to the existing Sandbox modals page for theme and disabled-control proof.
- Fixed the Sandbox shell stacking context so its toolbar does not intercept maximized overlay controls.
- Changed fixed light cards (including HeroCard gradients), chips, navigation menus, ribbon/step controls, notifications and tooltips to use
  the current semantic theme tokens. Existing component parameters and human-avatar defaults are unchanged.
- Retired theme observers when their host leaves the document, preventing later theme changes from invoking
  disposed chart or diagram callbacks. Hidden mounted hosts continue to receive theme changes.
- Changed selection-list metadata to the semantic muted foreground so timestamps remain readable in dark mode.
- Changed filter counts, menu descriptions, secondary typography, empty/loading labels, storage facts and input
  placeholders to the semantic muted foreground. Existing parameters, disabled states and decorative icons are unchanged.
- Documented the required chart body assets and single shared theme-token loader for initial and live theme colors.
- Fixed checkbox and indeterminate glyph contrast at nested theme boundaries and solid default-button dark hover
  contrast. BaseLib SVG charts now consume the shared chart palette and grid-border tokens.

- Preserved current tab header refresh, mounted panel identity, tag drafts, dialog focus/lifetime, canvas gestures,
  and Gantt owner tracking while integrating the semantic theme and input APIs.
- Fixed tab keyboard navigation scrolling its containing page, and retained tab strip height in full-height layouts.
- Updated Sandbox controls to retain edits and tree examples to use theme-aware neutral backgrounds.
- Changed secondary tab and count colors to semantic theme tokens so both selection states remain readable in dark mode.
- Fixed `SelectInput<bool>` and `SelectInput<bool?>` native option parsing and lowercase boolean formatting;
  invalid choices report field validation, and `SelectInput<string>` keeps an empty option as an empty string.
- Applied chart theme tokens to axis text and grid lines and refresh options after the theme reaches the child chart.
- Kept npm asset commands compatible with the CI toolchain by removing the unsupported package-manager download policy.


### QRCode

#### Internal

- Changed QR captions, placeholders, dialog payloads, scan results and manual input chrome to use overlay theme tokens.
  QR symbols keep their fixed black-on-white scan palette; no consumer code changes are required.

### BaseLib

#### Public interface

- Added: `TextInput`, `NumberInput<TValue>`, `DateInput<TValue>`, `TextAreaInput`, `SelectInput<TValue>`
  — a new family of form controls under `Components/Forms/` that derive from
  `Microsoft.AspNetCore.Components.Forms.InputBase<TValue>`. These are true drop-in replacements for
  Blazor's own `InputText`/`InputNumber<TValue>`/`InputDate<TValue>`/`InputTextArea`/`InputSelect<TValue>`
  — real `ValueExpression`/`EditContext` support, so `@bind-Value` and validation-state CSS classes
  (`modified`/`valid`/`invalid`) work exactly as they do on the framework's own controls. No `EditForm`
  ancestor is required for basic use, and a plain `Value`/`ValueChanged` pair (no `ValueExpression`, the
  old family's binding shape) now works standalone too — see the `StyledInputBase<TValue>` entry below.
  They render the same `.ui-input`/`.ui-select`/`form-input`/`form-select` Tailwind classes the removed
  family below used, so nothing visually changes.
  `SelectInput<TValue>` takes arbitrary `<option>` `ChildContent` (including `@foreach`, `disabled`
  options, and enum/nullable `TValue`) rather than a `Data` collection — closer to `<select>`'s and
  `InputSelect<TValue>`'s own shape. All five accept a `Look` (`InputLook`) parameter matching the
  removed family's `Default`/`Filled`/`Plain` styles. `SelectInput<TValue>` does not support the
  `multiple` attribute / array-typed `TValue` (`InputSelect<TValue>`'s multi-select mode) — use the
  framework's own `InputSelect` for that case.
- **Breaking:** Removed `TextBox`, `Numeric<TValue>`, `TextArea`, `DropDown<TValue>` (and the
  `DropDownOption<TValue>` support record) — superseded by the `InputBase<TValue>`-derived family
  above, which covers the same rendered elements (`<input type="text">`, `<input type="number">`,
  `<textarea>`, `<select>`) with real `ValueExpression` support the old family never had. Migrate call
  sites as follows: `TextBox` → `TextInput` (drop the `Immediate` parameter unless you need live-typing
  updates — `TextInput` now also has one, opt-in, off by default to match `InputText`); `Numeric<TValue>`
  → `NumberInput<TValue>` (drop `Min`/`Max`/`Step`/`Format`; pass `min`/`max`/`step` as plain HTML
  attributes — clamping is no longer applied client-side, matching `InputNumber<TValue>`); `TextArea` →
  `TextAreaInput` (drop `Rows`/`Size`; pass `rows` as a plain HTML attribute); `DropDown<TValue>` →
  `SelectInput<TValue>` (drop `Data`/`TextProperty`/`ValueProperty`/`Placeholder`/`AllowClear`; write
  `<option>` elements as `ChildContent` instead, including an explicit empty `<option value="">` for a
  placeholder). A plain `Value`/`ValueChanged` pair (no `ValueExpression`) keeps working unchanged after
  migration — see the `StyledInputBase<TValue>` entry below — but a computed `Value` expression that
  isn't a plain member access (e.g. `x?.ToString("D")`) still needs its own backing member if you also
  want a real `ValueExpression`/`EditContext` validation binding. Also removed the now-unused
  `TextAreaSize` enum (`FormPrimitives.cs`), which existed only for `TextArea.Size`.
- Changed: `StyledInputBase<TValue>` (the shared base for `TextInput`/`NumberInput<TValue>`/
  `DateInput<TValue>`/`TextAreaInput`/`SelectInput<TValue>`) now overrides `SetParametersAsync` to
  synthesize a `ValueExpression` when the consumer doesn't supply one, instead of letting
  `InputBase<TValue>` throw `InvalidOperationException`. A plain `Value`/`ValueChanged` pair (or a
  manual `@onchange`/`@oninput`), with no `EditForm`/`EditContext` and no `ValueExpression`, now renders
  the same way the removed `TextBox`/`Numeric<TValue>`/`TextArea`/`DropDown<TValue>` family did. An
  explicit `ValueExpression` (including the one `@bind-Value` generates automatically) is always used
  as-is and still drives `EditContext.FieldCssClass`'s `modified`/`valid`/`invalid` classes normally —
  this only changes what happens when one was missing before, which was a hard crash.
- Added: `TextAreaInput.Immediate` (`bool`, default `false`) — brings it in line with `TextInput`/
  `NumberInput<TValue>`/`DateInput<TValue>`, which already had `Immediate` for live-typing updates
  (`oninput`) instead of the default blur/commit (`onchange`). `TextAreaInput` previously had no such
  parameter at all, so a consumer passing `Immediate="true"` (following the sibling controls' own
  convention) got it silently splatted onto the `<textarea>` as an inert HTML attribute — the value only
  ever updated on blur, never on keystroke, with no compile or runtime signal that anything was wrong.
- Added: `.ui-input.invalid`/`.ui-select.invalid`/`.ui-input.modified.valid`/`.ui-select.modified.valid`
  Tailwind rules (`Tailwind/forms/styled-input-base.css`) so `EditContext.FieldCssClass`'s
  `modified`/`valid`/`invalid` tokens — emitted automatically by the new `InputBase<TValue>`-derived
  family above — are visually styled; no existing component emitted these classes before, so there was
  previously nothing for this CSS to target.
- Added: `TextStyle.EyebrowCaption`, a looser eyebrow variant (12px, 0.2em tracking) for
  consumers who want the non-tight eyebrow look through `TextBlock`/`Eyebrow` instead of the
  legacy `cda-eyebrow` class.
- Added: `CheckboxOption` component — composes `CheckBox` inside a single bordered `<label>` row,
  for a checkbox paired with inline label text (e.g. a permission toggle). Renders the
  `.ui-checkbox-option`/`.ui-checkbox-option--muted` (via `Muted="true"`) Tailwind classes.
  Replaces the raw `<label class="cda-inline-option">...<input type="checkbox">...</label>`
  markup pattern some consumers hand-rolled — use `<CheckboxOption>` instead of that class name.
- Added: `FileInput` component (`Components/Forms/FileInput.razor`) — a plain inline wrapper around
  Blazor's native `InputFile`/`OnChange`/`InputFileChangeEventArgs`, styled with the new
  `.ui-file-input`/`.ui-file-input--outlined`/`.ui-file-input--filled` Tailwind classes and a `Look`
  parameter matching the rest of the Forms family. Unlike `TextInput`/`NumberInput<TValue>`/etc., it
  does **not** derive from `StyledInputBase<TValue>`/`InputBase<TValue>` — native file selection has no
  bindable value (the browser never lets script set a file input's value), so it inherits
  `StyledComponentBase` instead and simply forwards the native `InputFileChangeEventArgs` through its
  `Change` callback for callers to read `.File`/`.GetMultipleFiles()` from. It is distinct from the
  existing `FileUpload` component — `FileUpload` is a drag-and-drop card widget with its own JS module;
  `FileInput` is a single native-looking field for the common case of one file input styled like the
  rest of a form, with no drop zone.
- Added: `HelpCard` (`Components/Feedback/HelpCard.razor`) — a dismissible help/description card with
  its own close button, replacing the ad hoc paragraph text apps previously inlined next to a page
  title. Takes `Visible`/`VisibleChanged`, `Heading`, and `ChildContent` for the body. Intended to be
  toggled by a consumer's own page-chrome control via a shared bound field; not a replacement for
  `Alert` or `PageHeader.Description`, which are unchanged.
- Added: `theme-tokens.js`'s `readThemeMode(hostElement)` and `watchThemeMode(hostElement, dotNetRef,
  methodName)` — `readThemeMode` resolves the nearest `data-ui-theme` ancestor's current value
  (`"light"`/`"dark"`) directly, for components that need the discrete mode name rather than a CSS
  color read via `readTokens`, mirroring the pattern `MermaidDiagramOptions.Theme`'s `resolveTheme`
  already hand-rolled locally before this helper existed. `watchThemeMode` bridges `watchTheme`'s
  JS-only callback to a Blazor `[JSInvokable]` method.
- Added: `TextInput`/`NumberInput<TValue>`/`DateInput<TValue>`/`TextAreaInput`/`SelectInput<TValue>`.Density,
  `FileInput.Density`, `Password.Density`, and `CheckboxOption.Density` (new `FormDensity` enum:
  `Normal`/`Comfortable`/`Compact`, declared on `StyledInputBase<TValue>` for the five
  `InputBase<TValue>`-derived controls, and locally on `FileInput`/`Password`/`CheckboxOption`) control
  vertical padding independently of `Look`, following `ButtonDensity`'s own convention
  (`Comfortable`/`Compact` tighten spacing relative to `Normal`, rather than loosening it). `Normal`
  (the default) is a no-op — existing markup renders unchanged. New CSS: `.ui-input--density-*`/
  `.ui-select--density-*` in `form-controls.css`, `.ui-file-input--density-*` (outer element and its
  `::file-selector-button`) in `file-input.css`, and `.ui-checkbox-option--density-*` in
  `checkbox-option.css`. `CheckBox` and `Switch` are intentionally excluded — both are fixed-size
  controls (`size-4` square, `h-5 w-9` track) with no padding to scale; `CheckboxOption.Density` affects
  only its own label row and is not forwarded to its inner `CheckBox`. `.ui-select--density-comfortable`/
  `--compact` also pin an explicit `height` alongside the padding override, since WebKit/Safari can floor
  a native `<select>`'s rendered height below its author padding.
- Added: `Tabs.Rounded` and `Tabs.ContentRounded` (new `TabsRounded` enum: `None`/`Default`/`Medium`/
  `Large`, mirroring `ButtonRounded`). `Rounded` controls the corner radius of each tab button — only
  the two outer corners round (the corners facing away from the panel/other tabs); every `Density`
  (including `Compact`, which previously forced a full 4-corner pill regardless of `Rounded`) now
  respects it. `ContentRounded` (default `Medium`) controls the corner radius of the `.cad-tabs__panel`
  wrapper below the tab strip — only the two corners on the edge *away* from the tab strip round, so the
  seam between the tab strip and the panel always stays a flush straight line no matter which tab is
  active or which `TabPosition` is in use, fixing both vertical tabs (which previously rounded all four
  tab corners regardless of `TabPosition`) and the panel (which previously had one hardcoded "attached"
  corner that didn't track `TabPosition` and could round a corner right next to the tab-strip border).
- Added: `TabsDensity.Comfortable`, sitting between the existing `Normal` and `Compact` values,
  matching `ButtonDensity`'s three-way scale and bringing tab-strip heights closer to
  `Button`/`.ui-input`'s own Normal/Comfortable/Compact heights.
- Added: `Tabs.NoContent` (`bool`, default `false`) — when `true`, the `.cad-tabs__panels` wrapper (and
  its panel) is not rendered at all, for consumers using `Tabs` purely as a selector strip with their
  own panel markup elsewhere (see the `ExampleBlock` change under Internal below).
- Added: `Tabs.NoSlider` (`bool`, default `false`) — hides the active-tab underline/indicator.
- Added: `TabsItem.Link` (`string?`) — when set, that tab renders as an `<a href>` styled like a link
  (no button chrome) instead of a `<button>`, reusing `Button`'s `Href`/anchor pattern.
- **Breaking:** `Tabs`' default appearance changed: the tab strip no longer has horizontal inset padding,
  the active-tab underline now spans flush to the tab's edges instead of floating inset from them, and
  the default tab corner radius is smaller (`Rounded.Default`, ~0.375rem, replacing the previous
  hardcoded 1rem-on-top/all-corners shape). This look was already what the Sandbox showed everywhere —
  it forced this exact shape via `.sandbox-theme-host .cad-tabs`/`.cad-tabs__list` CSS overrides, now
  removed — so most consumers will see no change; a consumer styling directly against the old
  `--cad-tabs-tab-radius` custom property or the underline's previous inset position should re-check.

#### Internal

- Fixed `wwwroot/js/appShellNavigation.js` (the `ResizeObserver`/`MutationObserver`-driven row-capacity
  measurement behind `AppShell`'s nav overflow) silently doing nothing: `resolveRows()` and `observe()`
  looked up the nav list and its buttons via `.cda-shell-nav`/`.cda-shell-nav-button` selectors that
  never matched any class actually rendered by a consumer's `AppShell` (e.g. `CanDoItAll.AppComponents`
  renders `.app-shell-nav`/`.app-shell-nav-button`) — a naming drift between this library and a
  downstream app repo that nothing caught at compile time, so `UpdateNavigationRowCapacity` was never
  invoked and the nav always fell back to its hardcoded row-capacity constant regardless of viewport
  size or zoom. Removed the hardcoded class-name coupling entirely rather than re-syncing the strings:
  `observe(id, sidebar, dotNetRef)` is now `observe(id, sidebar, navigation, dotNetRef)` — the caller
  passes its own nav container element explicitly instead of BaseLib guessing its class name — and
  `resolveRows()` measures row height off `navigation.firstElementChild` instead of a hardcoded button
  selector. **Breaking (internal JS API):** any direct caller of
  `CanDoItAll.appShellNavigation.observe` must add the nav element as the third argument.
- Added `StyledInputBase<TValue>` (`Components/Forms/StyledInputBase.cs`) — the shared base class for
  the new `TextInput`/`NumberInput<TValue>`/`DateInput<TValue>`/`TextAreaInput`/`SelectInput<TValue>`
  family above. It replicates `StyledComponentBase`'s `Class`/`Style`/`BuildAttributes` contract by
  composition (`InputBase<TValue>` can't also derive from `StyledComponentBase`), and folds
  `EditContext.FieldCssClass(FieldIdentifier)` into the merged class string while deliberately bypassing
  `InputBase<TValue>.CssClass` to avoid double-emitting the consumer's `Class`. See AGENTS.md's new rule
  on when to use it instead of `StyledComponentBase`.
- Migrated every in-repo consumer of the removed `TextBox`/`Numeric<TValue>`/`TextArea`/
  `DropDown<TValue>` family to the new one ahead of removal: BaseLib's own `Editable.razor`;
  `CanDoItAll.Components.Gantt`'s `GanttChart.razor` time-scale selector; and ~25 Sandbox files,
  including the app-shell `MainLayout`/`SandboxToolbar` (search box and frame-preset picker). No
  application-visible behavior changed — no remaining in-repo call sites drove the removal above,
  matching the existing shim-removal precedent in `docs/standard-components-compatibility-policy.md`.
- `SummaryTile`, `Dialog`, `Steps`, `StorageSummaryCard`, `StickyActionFooter`, and the Sandbox's
  `OverlayWindowExample` now render their eyebrow text through `TextBlock`/`Eyebrow` instead of
  the raw `cda-eyebrow`/`cda-eyebrow--tight` classes; no visual change.
- `Tailwind/typography/eyebrow.css` moved to `Tailwind/typography/compatibility/eyebrow.css`
  since it no longer has an in-repo component owner — styles unchanged, kept only for the
  `CanDoItAll` app's existing raw-class usage.
- Removed the unused `.cda-inline-option`/`.cda-inline-option--muted` rules from
  `Tailwind/forms/fields.css`. That file was never imported into `input-base.css`, so these rules
  never reached the compiled `output.css` and this has no effect on any consumer's rendered
  output — unlike the `cda-eyebrow` case above, there was nothing live to preserve in
  `compatibility/`. The pattern now lives, wired into the build and namespaced per the `--ui-`
  convention, as `.ui-checkbox-option` behind the new `CheckboxOption` component
  (`Tailwind/forms/checkbox-option.css`).
- Removed the `.sandbox-theme-host .cad-tabs`/`.cad-tabs__list`/`.cad-tabs--density-compact` overrides
  from `Tailwind/sandbox/shell.css` and the `.sandbox-example__tabs .cad-tabs__panels { @apply hidden;
  }` override from `Tailwind/sandbox/examples.css`, now that `Tabs` itself defaults to that shape and
  exposes `NoContent` — `ExampleBlock.razor`'s own `<Tabs>` usage (the Example/API/Code toolbar) now
  passes `NoContent="true"` instead of relying on the removed CSS.
- The Buttons sandbox page (`Pages/Buttons.razor`) now passes `ApiTypes="@ButtonApiTypes"`
  (`typeof(Button)`) to each of its `Button` `ExampleBlock`s, which previously had no "API" tab because
  `ApiTypes` was never supplied.
- Widened `.sandbox-demo-frame` (`Tailwind/sandbox/catalog.css`) from `px-0` to `px-4` (matching its
  existing `py-4`) as extra clearance around demo content — belt-and-suspenders alongside the
  `focus:ring-inset` fix below, since the frame also has `overflow-hidden` for wide demo content.
  `ExampleBlock.razor`'s Example panel is the only consumer of this class.

## Historical development notes (2.0.0 was an internal label)

### BaseLib

#### Public interface

- **Breaking:** `Button.ButtonStyle` renamed to `Tone` (type `ButtonStyle` renamed to `ButtonTone`,
  matching the existing `BadgeTone`/`PillTone`/`TabsTone` naming convention). `Light` and `Base` collapsed
  into `Default`; `Dark` removed (both were only reachable from `Button.razor`'s own switch, never set by
  a consumer). Update `ButtonStyle="ButtonStyle.Light"` to `Tone="ButtonTone.Default"`. The same rename
  applies to `PageHeaderActionButton.ButtonStyle` -> `Tone`, `CopyButton.ButtonStyle` -> `Tone`,
  `QrCodeButton.ButtonStyle` -> `Tone`, and `QrScanButton.ButtonStyle` -> `Tone`.
- **Breaking:** `Button.Shade` and `Button.Look` (and the `ButtonLook` enum) removed. Both were dead
  escape hatches: `Shade` was declared but never read, and `Look` had zero consumers anywhere in the
  repo. The legacy `.cad-card-button`/`.zy-card-button`/`.btn`/`.btn.ghost`/`.btn.xs`/`.btn.primary` CSS
  backing `Look` was removed alongside it.
- **Breaking:** Button's CSS classes renamed from the `cda-button*`/bare `rz-button`/`rz-button-text`
  family to `.ui-button*` (e.g. `cda-button--tone-primary` -> `ui-button--tone-primary`,
  `rz-button-text` -> `ui-button__label`), per the `.ui-`/`--ui-` namespacing convention. A consumer with
  structural CSS targeting the old class names must update selectors.
- Added: `Button.Density` (`ButtonDensity`: `Normal`/`Comfortable`/`Compact`) controls vertical padding
  independently of `Size`. `Normal` (the default) is a no-op — existing markup is visually unchanged.
- Added: `Button.Rounded` (`ButtonRounded`: `None`/`Default`/`Medium`/`Large`) controls corner radius,
  increasing in that order. **Breaking:** `Default` (the parameter's default value) is now a smaller
  radius than the pre-`Rounded` button corner — `Medium` reproduces the old radius. A consumer relying on
  the previous default corner radius should set `Rounded="ButtonRounded.Medium"`. See the new
  standardized-`Rounded`-property development rule in `CLAUDE.md`.
- **Breaking:** `Variant.Flat` renamed to `Solid`, and `Button.Variant`'s default value changed from
  `Filled` to `Solid`. The four `Variant` treatments now render distinctly for every `Tone` (previously
  `Flat` silently aliased to `Filled`, and `Filled`/`Outlined` were visually identical apart from
  `Primary`):
  - `Solid` — fully saturated tone-colored fill with white/light text (what `Filled`'s `Primary` case
    used to look like; now available uniformly across every tone, and it's the default).
  - `Filled` — visibly tinted ("tonal") background, now applied uniformly to every tone including
    `Primary` (previously `Primary` alone rendered solid inside `Filled`). `Primary` and `Default` now use
    a distinct, more visible tint (new `--tone-primary-tonal-bg`/`--tone-default-tonal-bg`) instead of the
    shared `-soft-bg` tokens, which are a near-white 96% mix and were effectively invisible as a button
    fill; other tones already had a visible `-soft-bg` and are unchanged.
  - `Outlined` — no fill at rest (previously it shared `Filled`'s soft background); border now uses the
    tone's text color (`-soft-fg`) instead of the lighter `-soft-border`, for more contrast and a more
    uniform look with the text. A tint appears on hover.
  - `Text` — unchanged.

  A consumer that wants the previous default look should set `Variant="Variant.Filled"` explicitly (soft/tonal, no
  longer the default) or `Variant="Variant.Solid"` for the previous `Primary`-only solid look now
  available on every tone. Added `--tone-secondary-solid-*`, `--tone-default-solid-*`, `--tone-primary-tonal-*`,
  and `--tone-default-tonal-*` custom-property pairs (`Tailwind/theme.css`, light and dark blocks) plus
  missing `-solid-hover`/`-solid-border` pairs for `success`/`info`/`warning`/`danger`, deriving from the
  existing color scale per the centralized-color rule, to back every tone's new `Solid` treatment and the
  brighter `Primary`/`Default` `Filled` tint.

#### Internal

- Changed: `ButtonPrimitives.cs`/`Tailwind/buttons/button.css` migrated off the `cda-`/`rz-`-era class
  naming onto the `.ui-button` convention (rule 3), matching the existing per-component CSS reorg.
- Changed: `Tailwind/buttons/button.css`'s `.ui-button--solid` tone rules now express hover/active state
  via `@apply hover:bg-(--tone-*-solid-hover)`/`@apply active:bg-(--tone-*-solid-bg)`, matching the
  `tone-primary` rule, instead of a separate `:hover` selector that also toggled `border-color`. No
  emitted class names or default colors changed.
- Changed: `Tailwind/buttons/button.css`'s `.ui-button--filled`/`.ui-button--outlined` tone rules split
  out of their previous comma-grouped `.ui-button--filled.ui-button--tone-X, .ui-button--outlined.ui-button--tone-X`
  selectors into one selector per class combination, each declaring `color`/`border-color`/`background`
  then hover/active state via `@apply hover:bg-(...)`/`@apply active:bg-(...)`, matching the
  `.ui-button--solid`/`.ui-button--text` rules' shape. Filled/outlined `secondary`/`success`/`info`/
  `warning`/`danger` tones gained hover/active feedback they previously lacked (only `primary`/`default`
  had it before); values reuse each tone's existing `-soft-hover` token, so this is additive, not a
  color change.
- Changed: Tailwind source files under `Tailwind/` now mirror
  `src/CanDoItAll.Components.BaseLib/Components/<Group>/<Component>.razor`, in lowercase-kebab (e.g.
  `buttons/copy-button.css` for `Buttons/CopyButton.razor`). No emitted class names changed.
- Changed: Tailwind selectors with no current component owner moved into per-group `compatibility/` subfolders (e.g.
  `cards/compatibility/sheet-card.css`) instead of being deleted. Check there before assuming a class is dead.
- Added: `wwwroot/js/theme/theme-tokens.js`, a shared JS module (`window.CanDoItAll.themeTokens`) for reading
  `--cad-*`/component-scoped CSS custom properties from a specific host element and reacting to `data-cad-theme`
  changes on that element's nearest themed ancestor (`readTokens(host, tokenMap)`, `watchTheme(host, onChange)`).
  Other packages that already depend on BaseLib (Gantt, CanvasLib, WebGlLib, OverlayLib) can reference it via
  `_content/CanDoItAll.Components.BaseLib/js/theme/theme-tokens.js`, following the same `<script src>` composition
  pattern already used for `CanvasRuntimeBodyAssets`. See the new "Shared JS theme-token module" development rule in
  `CLAUDE.md`.
- Removed: all 12 `Tailwind/**/compatibility/*.css` files and their `@import`s from `Tailwind/input-base.css` —
  `compatibility/theme.css`, `forms/compatibility/fields.css`, `forms/compatibility/sheet-field.css`,
  `layout/compatibility/stacks.css`, `layout/compatibility/radzen-layout.css`, `layout/compatibility/stats.css`,
  `cards/compatibility/cards.css`, `cards/compatibility/sheet-grid.css`, `cards/compatibility/sheet-card.css`,
  `cards/compatibility/sheet-section.css`, `navigation/compatibility/tabs.css`, `typography/compatibility/text.css`.
  Verified against a repo-wide grep: none of these selectors had any `.razor`/`.cs` call site. **Breaking
  (compatibility-policy deviation):** `SheetField`, `SheetGrid`, `SheetCard`, and `SheetSection`
  (`Components/{Forms,Cards}/Compatibility/`) still apply their `cad-`/`zy-` classes via `BuildAttributes(...)`, but
  those classes now have no CSS backing — this jumps ahead of the SB12 consumer-migration gate in
  `docs/standard-components-compatibility-policy.md` at explicit maintainer request. A consumer still instantiating
  these shims will see unstyled markup; migrate to `Card`/`SectionCard`/`Grid`/`FormField` per that doc's
  replacement column.
- Changed: `Tailwind/navigation/tabs.css` — `.cad-tabs--variant-modal-compact` renamed to
  `.cad-tabs--density-compact`. Removed `.cad-tabs--variant-workspace-secondary`,
  `.cad-tabs--variant-workspace-tertiary`, and `.cad-tabs--variant-workstation`, along with the
  `--cad-workstation-*` tokens they referenced in `Tailwind/theme.css`.
- Added: `--cus-*` raw-color palette and semantic `--color-*` mapping `@theme` blocks to `Tailwind/theme.css`,
  ported verbatim from `input-test.css`'s prototype (CLAUDE.md rule 3) — a `/*CUSTOM COLORS, Should not be used
  directly*/` block (`--cus-lavender-blue-*`, `--cus-pervenche-*`, `--cus-iris-*`, `--cus-photon-barrier-*`, and 6
  more full OKLCH ramps) and a `/*SEMANTIC COLORS */` block (`--color-info-*`, `--color-success-*`,
  `--color-warn-*`, `--color-danger-*`, `--color-primary-*`, `--color-secondary-*`, `--color-tertiary-*`, plus the
  existing `--color-chrome-*` mapping, now folded into this block). Landing step only — nothing in `theme.css`
  consumes these yet, so no existing token's resolved value changed; wiring `--tone-*` to them is a follow-up
  change.
- Changed: `Tailwind/theme.css`'s `--tone-secondary-*`/`-success-*`/`-info-*`/`-warning-*`/`-danger-*` tokens
  (both `-soft-*` and `-solid-*` variants, light and dark blocks) now derive from the semantic `--color-secondary-*`/
  `-success-*`/`-info-*`/`-warn-*`/`-danger-*` tokens instead of raw Tailwind color families (`fuchsia`/`emerald`/
  `green`/`sky`/`amber`/`rose`/`red`/`pink`, plus one raw `#0f62d6` hex) — the follow-up mentioned above. Most steps
  are visually unchanged (`success`/`danger` already mapped to `emerald`/`rose`), but `--tone-info-*` shifts from a
  `sky`-based blue to the `--cus-pervenche-*`-based `--color-info-*`, and `--tone-warning-*` shifts from `amber` to
  the `yellow`-based `--color-warn-*` — both intentional per the semantic mapping, not regressions.
- Changed: the theme-host structural reset (box-sizing, form-element font inheritance, media max-width) and base
  component style (`background`/`color` from `--tone-page-bg`/`--tone-text`) moved from `Tailwind/theme.css` into
  new `Tailwind/layout/theme-host.css`, per the Tailwind file-layout convention (CLAUDE.md rule 6) — `theme.css` now
  holds only the shared `--color-chrome-*`/token blocks. Purely a file move at the time; the class itself
  (`.cad-theme-host` → `.ui-theme-host`) was renamed in the same release, see the Public interface entry below.
- Added a generated-asset convention (new "Bake a Tailwind plugin's static output into a generated,
  `@layer components` file" development rule in `CLAUDE.md`): `tools/forms/generate-form-plugin-css.cjs`
  (`npm run generate:forms`) bakes `@tailwindcss/forms`' compiled class-strategy output
  (`.form-input`/`.form-select`/`.form-checkbox`) into the checked-in, `@layer components`-wrapped
  `Tailwind/forms/form-plugin.generated.css`, instead of registering the plugin live via `@plugin`. Registering it
  live would emit those rules unlayered (verified by building `Tailwind/input-test.css`'s prototype and inspecting
  the compiled CSS), which would permanently defeat any consumer `Class="..."` utility override on the components
  that use them, regardless of source order. Regenerate via `npm run generate:forms` after editing
  `tools/forms/fixture.html` or bumping the `@tailwindcss/forms` version.
- Added `Tailwind/forms/form-controls.css` (`.ui-input`/`.ui-select`/`.ui-checkbox`, `@layer components`), ported
  from `Tailwind/input-test.css`'s prototype (CLAUDE.md rule 3) and extended with `min-w-0 max-w-full` (the
  prototype only has `w-full`; the flex containers these inputs sit in — `FormField`, `SecretField`,
  `PrefixedField` — rely on `min-w-0` to avoid overflow on narrow viewports) and `.ui-input--textarea`/`--mono`/
  `--toolbar` (folded in from the now-removed `Tailwind/forms/text-area.css`).
- Removed `Tailwind/forms/text-area.css` (its `.cda-input`/`.cda-input--textarea`/`--mono`/`--toolbar` rules moved
  into `form-controls.css` as `.ui-input`/`.ui-input--textarea`/`--mono`/`--toolbar`) and its `input-base.css`
  import.
- Moved `Tailwind/forms/prefixed-field.css`'s input-descendant override into `form-controls.css`, retargeted from
  `.cda-input`/`.rz-input`/`.rz-numeric`/`.rz-select` onto `.ui-input`/`.ui-select`.
- Fixed: `form-controls.css`'s `.ui-input--outlined`/`--filled` and `.ui-checkbox--outlined`/`--filled` (and the
  `[disabled]` background rule) now set `background-color` instead of the `background` shorthand. The shorthand
  was clearing `background-image` on any element combining these with a `@tailwindcss/forms` plugin class —
  `DropDown`'s `form-select ui-input ui-input--outlined` lost its dropdown-arrow icon, and `CheckBox`'s
  `form-checkbox ui-checkbox ui-checkbox--outlined`/`--filled` would have lost its checked-state checkmark icon
  the same way.
- Added `Tailwind/forms/switch.css`, `slider.css`, `fieldset.css`, `settings-switch-row.css`,
  `settings-switch-label.css`, `file-upload.css` — new `--tone-*`-token-based `.ui-switch`/`.ui-slider`/
  `.ui-fieldset`/`.ui-settings-row`/`.ui-settings-label`/`.ui-file-upload__*` classes, replacing hardcoded
  `chrome-*`/`indigo-*`/raw-hex-gradient utility strings that were previously written directly in each
  component's `.razor` markup rather than a Tailwind file (a pre-existing gap in the file-layout convention this
  change now closes for these six components).
- Removed the now-dead `Class="cda-input"` passthrough from five Sandbox Forms example components
  (`samples/CanDoItAll.Components.Sandbox/Components/Examples/Forms/{FieldSlots,FormRowVariants,
  FormSectionShowcase,ScoringFieldset,BudgetReference}.razor`) — the class no longer resolves to anything now that
  `text-area.css` is gone, and each component's own default look already matches it.

#### Public interface

- **Breaking:** `ThemeHost`'s theme-boundary attribute renamed `data-cad-theme` → `data-ui-theme`, and its wrapper
  class renamed `.cad-theme-host` → `.ui-theme-host`, per the new "`data-ui-theme` theming attribute" development
  rule in `CLAUDE.md`. Update any consumer CSS/JS/tests that key off `[data-cad-theme]`/`.cad-theme-host` to the new
  names — values (`"light"`/`"dark"`) are unchanged. Each `[data-ui-theme="light"|"dark"]` block in
  `Tailwind/theme.css` now also sets a `--ui-theme` discriminator custom property, and
  `Tailwind/input-base.css`/`input-sandbox.css` redefine Tailwind's `dark:`/add a `light:` variant to key off it via
  a CSS style container query (`@container style(--ui-theme: dark)`), so `dark:`/`light:` utility classes now
  correctly nest under a `ThemeHost` boundary instead of only following `prefers-color-scheme`. `theme-tokens.js`'s
  `readTokens`/`watchTheme` and Mermaid's `"auto"` theme resolution now read `data-ui-theme`.
- **Breaking:** `ThemeHost` no longer renders `data-cad-theme-key` on its wrapper `<div>`. It was an exact, unused
  duplicate of the (now-renamed) theme-boundary attribute, read nowhere in this repo. No replacement needed.
- **Breaking:** `Tabs.Variant` (`TabsVariant`) removed, per the new "Standardized appearance properties" development
  rule in `CLAUDE.md`. Replaced by `Tabs.Density` (`TabsDensity`: `Normal` default, `Compact`):
  - `TabsVariant.ModalCompact` → `TabsDensity.Compact`
  - `TabsVariant.WorkspacePrimary` → default (`TabsDensity.Normal`)
  - `TabsVariant.WorkspaceSecondary`, `TabsVariant.WorkspaceTertiary`, `TabsVariant.Workstation` → removed, no
    replacement; apply app-specific shell theming via `Class`/`Style` on `Tabs` instead.
- **Breaking:** Removed all 21 remaining `Components/*/Compatibility/*.razor` shims from
  `CanDoItAll.Components.BaseLib`, ahead of the SB12 consumer-migration gate in
  `docs/standard-components-compatibility-policy.md` at explicit maintainer request (no remaining call sites in this
  repo). Replace removed types with their listed successor:
  - `ProfileTagChip`, `ProfileTagChipRow` → `Chip`, `ChipRow`
  - `BuilderStatBox`, `BuilderStatStrip` → `Card`/`SummaryTile`, `SummaryTiles`/`Grid`+`SummaryTile`
  - `SheetCard`, `SheetSection` → `Card` or `SectionCard`
  - `SheetCardHeading` → `TextBlock` or `SectionCard` title/description
  - `SheetCardTop` → `Toolbar`, `Stack`, or explicit header layout
  - `SheetGrid` → `Grid`
  - `SheetNote` → `Alert`, `EmptyState`, or `TextBlock`
  - `DebugToggle`, `ProfileToggle` → `Switch` or `CheckBox`
  - `ProfileField`, `SheetField` → `FormField`
  - `TagTextEdit` → `TagEditor`
  - `CreatorAvatar` → `Avatar`
  - `ZyWorkspaceModal` → `Dialog`
  - `DashboardActions`, `PageHeaderActions` → `Toolbar`/`Button`/`ButtonGroup`
  - `ImmersiveRibbonTabs` → `RibbonTabs`
  - `PageHeaderCopy` → `PageHeader`, `TextBlock`, or page title/description slots
- **Breaking:** `Tailwind/theme.css` custom property prefixes standardized onto the target CSS namespacing
  convention (CLAUDE.md rule 3). Suffixes are unchanged, so update via prefix find-and-replace on any consumer
  CSS/JS that reads these tokens directly:
  - `--cad-color-*` → `--tone-*` (e.g. `--cad-color-surface` → `--tone-surface`)
  - `--cad-tone-*` → `--tone-*` (e.g. `--cad-tone-primary-soft-bg` → `--tone-primary-soft-bg`)
  - `--cad-chip-{0-9}-*` → `--tone-{0-9}-*` (e.g. `--cad-chip-0-bg` → `--tone-0-bg`)
  - `--cad-nav-*` → `--ui-nav-*` (e.g. `--cad-nav-bg` → `--ui-nav-bg`; `Tailwind/navigation/side-menu.css`'s
    `--cad-side-menu-*` alias block now points at `--ui-nav-*` internally, its own names unchanged)
  - No values changed — this is a naming-only migration. `Tailwind/input-test.css`'s separate, unrelated `--tone-*`
    prototype block (a different, disjoint palette, not built into production output) was intentionally left
    untouched.
- **Breaking:** `TextBox`, `Password`, `Numeric`, `DropDown`, `CheckBox`, `SecretField`'s inner input, and
  `TextArea` now render `@tailwindcss/forms`-plugin classes (`form-input`/`form-select`/`form-checkbox`) plus
  `.ui-input`/`.ui-checkbox`/`--outlined`/`--filled` (see `form-controls.css`, above) instead of the old
  untokenized `.rz-input`/`.rz-select`/`.rz-numeric`/`.rz-checkbox` strings — unifying their look with each other
  and with the rest of the design system. A consumer's `Class="..."` override on one of these six components still
  wins (verified against the compiled CSS: Tailwind's utility output stays unlayered in this repo's build, which
  unconditionally beats any `@layer components` content regardless of source order). `TextArea` moves from
  `.cda-input`/`.cda-input--textarea` to the same `.ui-input` family, which also changes its corner radius to
  match every other input (was `rounded-xl` via `--cad-radius-control`, now `rounded-md`).
- Added `InputLook.Filled`, mapping to `.ui-input--filled`/`.ui-checkbox--filled` (a lighter/tinted background),
  reachable from `TextBox`, `Password`, `Numeric`, `DropDown`, `CheckBox`, `SecretField`, and `TextArea`. The
  existing `InputLook.Default` now explicitly renders `.ui-input--outlined`/`.ui-checkbox--outlined` (today's
  `bg-white`-equivalent look, unchanged); `InputLook.Plain` is unchanged (renders no class).
- Added `--tone-*`-token-based looks for `Switch`, `Slider`, `Fieldset`, `FileUpload`, `SettingsSwitchRow`, and
  `SettingsSwitchLabel` (new `.ui-switch`/`.ui-slider`/`.ui-fieldset`/`.ui-file-upload__*`/`.ui-settings-row`/
  `.ui-settings-label` classes), replacing their previous hardcoded `chrome-*`/`indigo-*`/raw-hex-gradient
  rendering. No parameter changes; only the rendered class names and resulting colors changed. `FileUpload`'s drop
  zone loses its bespoke gradient/shadow art in favor of flat `--tone-*` fills for the idle/drag-active/disabled
  states — a deliberate simplification, not a partial port.

#### Internal (chrome color scale)

- Added: `--color-chrome-*` neutral color scale to `Tailwind/theme.css`, reachable from both `input-base.css` and
  `input-sandbox.css`. It inverts at each `data-cad-theme` boundary (step 50 <-> 950, ... 500 fixed) — see the new
  "Chrome is structural" guidance in `CLAUDE.md`.
- Changed: `Tailwind/theme.css` — structural `--cad-color-*` and the `primary`/`light`/`base`/`dark` `--cad-tone-*`
  tokens now derive from `--color-chrome-*` instead of raw `--color-slate-*` literals. Values that must stay fixed
  across themes (shadows, `--cad-color-scrim`, the permanently-dark `--cad-nav-*` rail) now reference
  `--color-neutral-*` directly instead of `--color-slate-*`, since chrome would incorrectly invert them. No visible
  change in either theme — this only replaces the token source.
- Changed: all direct `slate-*` Tailwind utility classes in `CanDoItAll.Components.BaseLib` and
  `CanDoItAll.Components.Sandbox` `.razor` markup renamed to the equivalent `chrome-*` utility, so they now respond
  to the `data-cad-theme` boundary instead of staying visually fixed. Two call sites were deliberately left on
  `slate-*`: `ThemeHostComparison.razor` (its whole point is to show the light and dark `ThemeHost` scopes side by
  side) and the canvas host `<canvas>` element in `BenchmarkPrototypeResults.razor` (an intentionally always-dark
  preview surface, not application chrome).
- Removed: the `.sandbox-theme-host[data-cad-theme="light"]` override block in `Tailwind/sandbox/shell.css` that
  redeclared `--cad-color-*` with raw hex/`rgba()` literals for a since-abandoned Sandbox-only modernization pass —
  this violated the centralized-color rule and diverged Sandbox's light theme from the BaseLib scheme it's meant to
  preview. `Tailwind/input-sandbox.css` now imports `theme.css` directly so the Sandbox build always shares
  BaseLib's theme tokens and the `--color-chrome-*` scale.
- Added: 22 `--ui-gantt-*` custom properties to `Tailwind/theme.css` — the public override surface for
  `CanDoItAll.Components.Gantt`'s own `--gantt-*` tokens, per the new "`--<pkg>-*` / `--ui-<pkg>-*` two-layer
  tokens" development rule in `CLAUDE.md`. 6 structural tokens (`surface`, `surface-muted`, `grid`, `border`,
  `text`, `text-muted`) get a `data-cad-theme` dark override; the remaining 16 "paint" tokens (accent, critical,
  handle, connector, progress, effort, and the 9 canvas-literal tokens added above) are declared once, matching how
  `--cad-tone-*` solid colors already behave. Same values as Gantt's existing literals — no visible change. This
  establishes the pattern for CanvasLib/WebGlLib to follow later (see `CHANGELOG.md` → Gantt → Internal and the
  color-unification plan's follow-on table).
- Added: 13 more `--ui-gantt-*` custom properties, completing the extraction of every remaining raw color literal
  out of `GanttChart.razor.css` — `header-bg`/`header-border` (task-table header row),
  `title-editor-bg`/`title-editor-text` (inline task-title editor),
  `shadow-color`/`table-shadow-color`/`assignment-tooltip-shadow-color` (the three box-shadows, previously baked
  directly into `box-shadow` declarations), and `assignment-indicator-text`/`-bg`/`-border` plus
  `assignment-tooltip-text`/`-bg`/`-border` (the purple DOM assignment badge and its hover tooltip — distinct from
  the canvas-drawn assignment badge tokenized earlier). 5 of the 13 are structural (get a dark override); the other
  8 are fixed-value like the existing paint-token family. Same values as before — no visible change, including the
  pre-existing minor discrepancy where `title-editor-text`'s dark value (`#f8fafc`) doesn't quite match
  `--gantt-text`'s dark value (`#f1f5f9`), preserved rather than "fixed" silently.
- Added: 13 `--ui-mermaid-*` custom properties to `Tailwind/theme.css` — the public override surface for
  `CanDoItAll.Components.Mermaid`'s own `--mermaid-*` tokens, following the same two-layer pattern as
  `--ui-gantt-*`. All 13 are structural chrome (title/description/toolbar/viewport/error surface), so all get a
  `data-cad-theme` dark override, unlike Gantt's paint-token subset. Same values as Mermaid's existing light
  literals — no visible change to light mode; dark mode is new (Mermaid previously had no dark palette at all).
- Added: 8 `--ui-zoom-pan-*` custom properties to `Tailwind/theme.css` — the public override surface for
  `ZoomPanFrame`'s own `--cda-zoom-pan-*` tokens, following the same two-layer pattern as
  `--ui-gantt-*`/`--ui-mermaid-*`. `ZoomPanFrame.razor.css`'s 8 color reads now chain through `var(--cda-zoom-pan-X,
  var(--ui-zoom-pan-X, <original literal>))`, previously falling straight to a bare hex literal with no `theme.css`
  declaration at all (a rule 9 gap). 6 of the 8 derive from `--color-chrome-*` and self-invert automatically; the 2
  pure-white surface tokens (`tool-background`, `background`) get an explicit `data-cad-theme` dark override to
  `--color-chrome-50`. The focus-ring token (`--ui-zoom-pan-focus`) reuses the existing
  `--cad-tone-primary-soft-border` token instead of a standalone raw blue literal. Same values as before in light
  mode; dark-mode chrome is new (`ZoomPanFrame` previously had no dark palette at all — its
  background/border/text/focus-ring stayed fixed regardless of `data-cad-theme`).

### Tooling

#### Internal

- Fixed: `.github/workflows/ci.yml`, `tools/deployment/nugets/Build-NuGets.ps1`, `CONTRIBUTING.md`, `README.md`, and
  `AGENTS.md` all invoked a nonexistent `npm run tailwind:build` script — the script is actually named
  `build:tailwind` in `package.json`. CI's Tailwind step and `Build-NuGets.ps1`'s pre-pack Tailwind build were both
  failing outright before this fix. Renamed every call site to `npm run build:tailwind`.

### Gantt

#### Public interface

- Added: `GanttChartBodyAssets.IncludeThemeTokens` (`bool`, default `true`). Set to `false` to omit the
  `theme-tokens.js` `<script>` tag, mirroring the existing `GanttChartHeadAssets.IncludeBaseLibStyles` opt-out. Not
  required for normal use — only relevant if a consumer composes Gantt's scripts manually rather than via
  `<GanttChartBodyAssets />` and wants to omit BaseLib's theme module deliberately.

#### Internal

- Changed: `wwwroot/js/gantt-chart.js` now reads `--gantt-*` colors through BaseLib's shared `theme-tokens.js`
  (`readTokens`) instead of an inline `getComputedStyle` closure, and subscribes to theme changes (`watchTheme`) for
  the lifetime of each chart instance, disconnecting on dispose. No public API change; behavior change: a Gantt
  chart repaints its colors live when its `data-cad-theme` ancestor flips, instead of staying stale until the
  component remounts. `GanttChartBodyAssets.razor` now also emits `<script
  src="_content/CanDoItAll.Components.BaseLib/js/theme/theme-tokens.js">` ahead of `gantt-chart.js`.
- **Visual behavior change:** `GanttChart.razor.css`'s dark palette (`--gantt-*` dark values) was previously keyed
  only on `@media (prefers-color-scheme: dark)` — the OS preference — and never responded to the app's own
  `data-cad-theme` attribute at all. It's now keyed on `[data-cad-theme="dark"] .cda-gantt` instead, matching the
  attribute-only convention the rest of the app's theming already uses (`--color-chrome-*`, CLAUDE.md rule 3), and
  the OS-preference path was removed. A `CanDoItAll` app rendering `GanttChart` inside a dark `ThemeHost` on a
  light-OS machine will now correctly get a dark chart (previously light); a light `ThemeHost` on a dark-OS machine
  will now correctly get a light chart (previously dark). No parameter/API change, but check any screenshot
  baselines that include a themed Gantt chart. **Note:** a Gantt chart with no `data-cad-theme` ancestor at all
  (standalone, no `ThemeHost`) is now light-only — there is no OS-preference fallback for that case any more.
- Fixed: `resolveColors()` no longer throws when BaseLib's `theme-tokens.js` isn't loaded (e.g.
  `IncludeThemeTokens="false"`, or scripts composed manually without `<GanttChartBodyAssets />`). It falls back to
  the same inline `getComputedStyle` read Gantt used before the shared module existed, and skips live theme-change
  reactivity in that case instead of crashing — this was a regression introduced when the shared module landed (see
  the entry above), now brought in line with the graceful-degrade contract in CLAUDE.md rule 8.
- Added: 9 new `--gantt-*` custom properties for canvas colors that were previously hardcoded string literals in
  `gantt-chart.js` (resize-handle outline, default task-bar border, task-title text, assignment-badge fill/glyph,
  dependency-port stroke, and the hover-popover background/title/subtitle) — `--gantt-handle-outline`,
  `--gantt-task-border-default`, `--gantt-task-title-text`, `--gantt-assignment-badge-bg`,
  `--gantt-assignment-glyph-text`, `--gantt-dependency-port-stroke`, `--gantt-popover-bg`,
  `--gantt-popover-title-text`, `--gantt-popover-subtitle-text`. Same values as before (no visible change); like the
  existing `--gantt-accent`/`--gantt-critical`/etc. family, these are painted atop colored bars/badges rather than
  page chrome, so they intentionally have no separate dark-mode value.
- Changed: all 22 `--gantt-*` custom properties in `GanttChart.razor.css` now read `var(--ui-gantt-*, <original
  literal>)` instead of declaring their literal value directly, and the `[data-cad-theme="dark"] .cda-gantt` block
  no longer redeclares the 6 structural ones (`--ui-gantt-*` in `Tailwind/theme.css` already resolves per theme on
  its own now — see the BaseLib entry above). Same rendered values, no visible change — this makes
  `Tailwind/theme.css` the single file a designer edits to restyle Gantt, instead of `GanttChart.razor.css`.
  **Note:** a consumer who both sets `IncludeBaseLibStyles="false"` *and* keeps a `data-cad-theme` ancestor now gets
  Gantt's un-themed literal fallback for all 22 tokens regardless of the attribute's value, since the override
  surface (`--ui-gantt-*`) requires `theme.css` to be loaded — this is a documented tradeoff (CLAUDE.md rule 9), not
  a bug.
- Changed: added 13 more `--gantt-*` custom properties (see the matching BaseLib `--ui-gantt-*` entry above) and
  converted every remaining hardcoded `background`/`color`/`border`/`box-shadow` value in `GanttChart.razor.css` to
  reference one, including the two box-shadows that used to be literal `rgba(...)` values baked directly into the
  `box-shadow` shorthand. The entire `[data-cad-theme="dark"] .cda-gantt__table-row--header` and
  `[data-cad-theme="dark"] .cda-gantt__title-editor` override rules, and the `box-shadow` line in
  `[data-cad-theme="dark"] .cda-gantt`, were removed — theme.css's own per-theme `--ui-gantt-*` values make them
  redundant. `GanttChart.razor.css` now has zero raw color literals outside `var()` fallback positions.
- Changed: `GanttChart.razor.css`'s doc comments updated from `data-cad-theme` to `data-ui-theme`, following the
  BaseLib rename (see BaseLib → Public interface). No functional change — Gantt's own dark-mode CSS already resolves
  through `theme.css`'s `--ui-gantt-*` tokens rather than a `[data-cad-theme="dark"]` selector of its own.

### Mermaid

#### Public interface

- Added: `MermaidBodyAssets` (new component), composing BaseLib's `theme-tokens.js` `<script>` tag ahead of
  Mermaid's own JS, with an `IncludeThemeTokens` (`bool`, default `true`) opt-out — mirrors
  `GanttChartBodyAssets`/`GanttChartBodyAssets.IncludeThemeTokens`. Mermaid's own script (`mermaidDiagram.js`) is
  always loaded via a dynamic ES-module `import()` from the component itself, not through this component, so
  `MermaidBodyAssets` only needs to emit the shared theme-tokens script tag.
- Added: `MermaidHeadAssets.IncludeBaseLibStyles` (`bool`, default `true`), mirroring
  `GanttChartHeadAssets.IncludeBaseLibStyles`. Set to `false` to omit `MermaidHeadAssets`'s link to BaseLib's
  scoped-CSS bundle when a consumer already loads it elsewhere.
- **Breaking:** `MermaidDiagramOptions.Theme` default changed from `"default"` to `"auto"`. `"auto"` (or leaving
  `Theme` unset) makes the rendered diagram follow the nearest `data-cad-theme` ancestor — mermaid's own `"dark"`
  theme when it resolves dark, `"default"` otherwise — and re-render live when that attribute flips. An explicit
  theme name (`"default"`, `"dark"`, `"forest"`, `"neutral"`, `"base"`, ...) always overrides and disables the live
  watch. Visually identical to before unless the host page is themed dark, where a diagram now correctly renders in
  mermaid's dark theme instead of staying light.

#### Internal

- Changed: 13 raw color literals in `MermaidDiagram.razor.css` (title/description/toolbar/viewport/state/error
  chrome) extracted to `--mermaid-*` custom properties, each reading `var(--ui-mermaid-*, <original literal>)` — see
  the matching BaseLib `--ui-mermaid-*` entry above. Same values as before in light mode; dark-mode chrome is new
  (previously unthemed regardless of `data-cad-theme`).
- Changed: `wwwroot/js/mermaidDiagram.js` resolves an `"auto"`/unset `Options.Theme` by reading the `data-cad-theme`
  attribute off the diagram's nearest themed ancestor directly (a discrete mode name, not a CSS color, so this
  doesn't go through `theme-tokens.js`'s `readTokens`), and subscribes to `window.CanDoItAll.themeTokens.watchTheme`
  for the component's lifetime when present, degrading to a static (no live-flip) resolution when it isn't loaded —
  same graceful-degrade contract as Gantt (CLAUDE.md rule 8). A theme flip routes back through the existing Blazor
  render pipeline (`HandleThemeChangedAsync` → `StateHasChanged` → the existing render-key/render-queue path) rather
  than re-rendering from JS directly, so `Rendered`/`Error` events and `ZoomPanFrame` reset still fire consistently.
- `samples/CanDoItAll.Components.Sandbox/Components/App.razor` now includes `<MermaidBodyAssets
  IncludeThemeTokens="false" />` (theme-tokens.js is already loaded once via the existing `<GanttChartBodyAssets />`
  in the same page). `samples/CanDoItAll.Components.SandboxWasm/wwwroot/index.html` now loads `theme-tokens.js` via
  a manual `<script>` tag — this file composes scripts by hand rather than through Razor components, and previously
  omitted `theme-tokens.js` entirely, which also silently disabled Gantt's live theme-flip under WASM; that's fixed
  as a side effect.
- Changed: `wwwroot/js/mermaidDiagram.js`'s `"auto"` theme resolution (`resolveTheme`) now reads `data-ui-theme`
  instead of `data-cad-theme`, following the BaseLib rename (see BaseLib → Public interface). Same behavior — only
  the attribute name changed.

### Charts

#### Public interface

- Added a `ProjectReference` from `CanDoItAll.Components.Charts.csproj` to
  `CanDoItAll.Components.BaseLib.csproj` (previously a standalone leaf package with no dependency on BaseLib at
  all). This is what makes BaseLib's shared `theme-tokens.js` module reachable from Charts, per CLAUDE.md rule 8's
  eligibility ("any package that already depends on BaseLib").
- Added: `ChartsBodyAssets` (new component), composing BaseLib's `theme-tokens.js` `<script>` tag ahead of the
  package's own new `charts-theme.js`, with an `IncludeThemeTokens` (`bool`, default `true`) opt-out — mirrors
  `GanttChartBodyAssets`/`MermaidBodyAssets`. Consumers that render `<CdaChart>` should add `<ChartsBodyAssets />`
  to their page to get theme-aware series/grid/legend/stroke colors and live theme-flip support; without it,
  `<CdaChart>` keeps behaving exactly as before (CLAUDE.md rule 8 degrade path).
- Added: `CdaChartPalette.StrokeDefault` (`const string`, `"#64748b"`) — the series stroke fallback used when
  neither a series nor point supplies its own color, previously an inline literal in `CdaChart.razor`.

#### Internal

- Changed empty-chart messages to the semantic muted foreground so they remain readable in both themes.
- Changed: `CdaChart.razor`'s shell/empty-state/heading markup now uses the theme-aware `--color-chrome-*` Tailwind
  utilities (`border-chrome-*`, `bg-chrome-*`, `text-chrome-*`) instead of raw `slate-*` classes, so the card
  border, background, and text now invert correctly under a dark `data-ui-theme` scope. Visually unchanged in
  light mode.
- Added `Tailwind/input-base.css`'s `@source` list now includes `../src/CanDoItAll.Components.Charts` (it was
  previously missing, so none of Charts' own Tailwind utility classes — including the `slate-*`/`chrome-*` ones
  above — were actually being compiled into BaseLib's `output.css`).
- Added 17 new `--ui-charts-*` tokens to `Tailwind/theme.css` (the public override surface for Charts' palette,
  grid-stripe, legend-text, and stroke-default colors): `--ui-charts-series-1` through `-8` (from the former
  `CdaChartPalette.Energetic`/`Default`), `--ui-charts-series-calm-1` through `-6` (from the former
  `CdaChartPalette.Calm`), `--ui-charts-grid-stripe`, `--ui-charts-legend-text`, and `--ui-charts-stroke-default`.
  `--ui-charts-grid-stripe`/`-legend-text` paint atop the shell's own inverting `--color-chrome-*` surface/text, so
  they get a dark-mode override; the series palette and stroke default paint atop chart lines/fills and are
  declared once, same as `--ui-gantt-*`'s paint tokens. Same values as before in light mode — no visual change
  without `ChartsBodyAssets`.
- Added `wwwroot/js/charts-theme.js`: exposes `window.CanDoItAll.charts.resolveTokens(host)` (reads the
  `--ui-charts-*` tokens above via BaseLib's `theme-tokens.js`, degrading to an inline `getComputedStyle` read with
  the same literal fallbacks when that module isn't loaded) and `watchTheme`/`unwatchTheme(host, dotNetReference)`
  (subscribes to theme flips and invokes the component's `HandleChartThemeChangedAsync` JS-invokable method).
- Changed: `CdaApexChartOptionsFactory.Build` takes an additional optional `ChartThemeColors? themeColors`
  parameter (new internal record: `Palette`, `GridStripe`, `LegendText`, `StrokeDefault`, `IsDark`). When
  supplied, its values replace the previously hardcoded palette/grid-stripe/legend-text/stroke-default literals;
  `null` keeps the exact previous hardcoded behavior (the degrade path for no `ChartsBodyAssets`/JS unavailable).
- Fixed: the ApexCharts hover tooltip and x-axis crosshair label were unreadable under a dark `data-ui-theme`
  scope (light background, near-white text) — ApexCharts styles both from a discrete `Tooltip.Theme`
  (`Mode.Light`/`Mode.Dark`) option rather than CSS custom properties, so it wasn't covered by the color-token
  work above. `charts-theme.js`'s `resolveTokens` now also returns the resolved `isDark` flag (read from the
  nearest `data-ui-theme` ancestor's attribute directly, mirroring CLAUDE.md rule 11's "auto" pattern, since it's
  a discrete mode rather than a color), and `CdaApexChartOptionsFactory.BuildTooltip` sets `Tooltip.Theme`
  accordingly when `themeColors` is supplied.
- Changed: `CdaChart.razor` now resolves `ChartThemeColors` via JS interop on first render and on every
  `data-ui-theme` flip (watched for the component's lifetime), rebuilding `_apexOptions` and pushing the change
  into the live ApexCharts instance via the existing `UpdateOptionsAsync` call. The component now implements
  `IAsyncDisposable` instead of `IDisposable` to unwind the JS theme watcher and the `DotNetObjectReference`
  alongside the existing `ApexChart.Dispose()` call.
- `samples/CanDoItAll.Components.Sandbox/Components/App.razor` now includes `<ChartsBodyAssets
  IncludeThemeTokens="false" />` (theme-tokens.js is already loaded once via the existing `<GanttChartBodyAssets
  />` on the same page). `samples/CanDoItAll.Components.SandboxWasm/wwwroot/index.html` now also loads
  `charts-theme.js` via a manual `<script>` tag, next to the existing hand-loaded `theme-tokens.js`.

### CanvasLib

#### Public interface

- **Visual behavior change:** `CanvasThemeTokenPack`'s default property values (`BorderSoft`, `ShadowSoft`,
  `ShadowStrong`, `BackgroundStart`/`Mid`/`End`, `AccentStart`/`End`, `DarkCard`, `DarkCardBorder`, `Panel`,
  `MutedText`, `ForegroundText`) now resolve through `var(--ui-canvas-*, <original literal>)` (or
  `var(--color-neutral-900, ...)` for `DarkCard`) instead of returning the raw literal directly, per the
  "`--<pkg>-*` / `--ui-<pkg>-*` two-layer tokens" development rule in `CLAUDE.md`.
  `CanvasWorkbench`/`CanvasCalendar` apply this pack's `ToInlineStyle()` unconditionally as an inline `style`
  attribute on their root element, which previously made the pack's hardcoded hex values impossible to override or
  theme — that's what this change fixes. Combined with the CSS changes below, `CanvasWorkbench`'s page-background
  gradient, toolbar, and action-button chrome now correctly darken under a `data-cad-theme="dark"` `ThemeHost` —
  verified in the Sandbox — which CanvasLib has never done before. Node cards and their palette accents
  (violet/success/info/warning/danger) intentionally keep the same vivid colors in both themes, matching how Gantt's
  accent/critical/progress tokens already behave.
  `ToCssVariables()`/`ToInlineStyle()`/`BuildPreviewSwatches()`/`BuildMetrics()` are unchanged in shape — they just
  now return strings containing `var()` expressions instead of bare literals.
- Added: `CanvasLibBodyAssets.IncludeThemeTokens` (`bool`, default `true`). Set to `false` to omit the
  `theme-tokens.js` `<script>` tag, mirroring
  `GanttChartBodyAssets.IncludeThemeTokens`/`MermaidBodyAssets.IncludeThemeTokens`. Not required for normal use —
  only relevant if a consumer composes CanvasLib's scripts manually, or already loads `theme-tokens.js` once via
  another package's `*BodyAssets` on the same page and wants to avoid the duplicate (harmless but redundant)
  `<script>` tag.

#### Internal

- Added: ~140 `--ui-canvas-*` custom properties to `Tailwind/theme.css` — the public override surface for
  `CanDoItAll.Components.CanvasLib`'s own `--cw-*` tokens, following the same two-layer pattern as
  `--ui-gantt-*`/`--ui-mermaid-*`/`--ui-zoom-pan-*`. Structural chrome (toolbar/action/panel surfaces, page
  background, borders, text) gets a `data-cad-theme` dark override; the much larger "tone" family
  (accent/info/mint/warn/danger/sky/etc., used by node-palette surfaces, marker/chip/priority variants, and
  decorative preview widgets in the Settings panel) is declared once, matching how `--cad-tone-*`/Gantt's accent
  family already behave — a colorful workflow diagram or badge shouldn't have its category color muddied by theme
  inversion. This completes the CanvasLib pass of the follow-on work flagged in the BaseLib `--ui-gantt-*` entry
  above, covering `CanvasThemeTokenPack.cs` and all six `workbench/**/*.css` files.
- Changed: all six `workbench/**/*.css` files' `--cw-*` declaration blocks (`shell/01-layout-and-shell.css`,
  `chrome/02-toolbar-and-windows.css`) moved from `:root` to `.cw-editor-shell, .cw-workbench-shell,
  .cdi-canvas-calendar-shell` — the package's own root wrapper classes — since declaring on `:root` would resolve
  `--ui-canvas-*` against the document root's `data-cad-theme` rather than a nested `ThemeHost` ancestor's, silently
  breaking theme-scoping for a consumer that nests a themed CanvasLib instance inside another theme scope (CLAUDE.md
  rule 8's per-host-element resolution requirement, mirrored here in CSS form). The shell file's `:root` block
  previously duplicated `CanvasThemeTokenPack.cs`'s literal defaults verbatim (a rule-2 duplicate-source-of-truth)
  and is now reconciled. Every remaining raw color literal across `panels/03-help-settings-and-preview.css`,
  `scene/04-scene-and-nodes.css`, `overlays/05-overlays-and-composer.css`, and
  `responsive/06-motion-and-responsive.css` (roughly 700 occurrences, mostly alpha variants of a small palette) was
  converted to either `color-mix(in srgb, var(--color-chrome-*|--ui-canvas-*) N%, transparent)` (for the
  neutral/slate scale and the new tone tokens) or a direct `var(--ui-canvas-*, <literal>)` reference — no raw color
  literals remain in any workbench CSS file outside `var()` fallback positions. Same rendered values as before in
  light mode; dark-mode chrome is new.
- Fixed: a stale pre-compressed `.gz` static-web-asset sidecar for `workbench/chrome/02-toolbar-and-windows.css`,
  dated 2026-08-10, was still being served to gzip-accepting clients (i.e. every real browser) after this session's
  edits — `curl` without `Accept-Encoding: gzip` got the fresh file while the actual app got the two-week-stale one
  with none of the new tokens, making the whole file's custom properties resolve empty. A full clean (`rm -rf obj
  bin`) + rebuild of the Sandbox project regenerated the compression manifest and fixed it. Worth checking for on
  any future CanvasLib CSS change that doesn't seem to take effect in a running Sandbox instance — verify via the
  emitted `Content-Length` in `obj/**/staticwebassets.build.endpoints.json` rather than assuming a `dotnet
  build`/`dotnet test` run always refreshes it.
- Added: `canvasColorTokenMap`/`resolveCanvasColors(host)` in `wwwroot/js/runtime/workbench/01-foundation.js`,
  following the same `readTokens`-or-inline-`getComputedStyle`-fallback degrade contract as `gantt-chart.js`
  (CLAUDE.md rule 8). Covers the 10 named accent colors
  (`violet`/`mint`/`sky`/`amber`/`rose`/`success`/`warning`/`danger`/`info`/`neutral`) that
  `resolveNodeAccentColor()` (`06a-canvas-scene-and-hit-testing.js`) previously returned as hardcoded hex literals —
  these now resolve through the matching `--ui-canvas-*`/`--color-chrome-600` tokens added above, with the same
  literal as the inline-fallback default. `resolveNodeAccentColor` takes a new second `colors` parameter (the
  resolved token map); its one call site (`renderNodes` in `07b-runtime-rendering.js`) passes `state.colors`.
  `hydrateState` (`05-viewport-and-events.js`) now populates `state.colors` at creation, and
  `root.canvasWorkbench.create()` (`07-runtime-entry.js`) wires `watchTheme(state.shell || host, ...)` to re-resolve
  `state.colors` and re-render on every `data-cad-theme` flip, disconnected in `disposeWorkbenchStateCore`. Verified
  live in the Sandbox: toggling the theme updates `state.colors` and repaints without a remount. **Now converted,
  see the entry below:** `resolveCanvasNodePaletteStyle`'s ~130 precomputed literal shades and the rest of
  `06-canvas-renderers.js`'s tone-keyed literals.
- Added: `theme-tokens.js` `<script>` (gated by the new `IncludeThemeTokens` parameter above) to
  `tools/canvaslib/build-assets.cjs`'s generated `CanvasLibBodyAssets.razor`, ahead of the package's own runtime
  scripts — same ordering as `GanttChartBodyAssets`. `tools/canvaslib/verify-assets.cjs` duplicates (rather than
  imports) `build-assets.cjs`'s body-component-building logic, so it needed the identical change to stop reporting
  the freshly generated file as stale — see the new CLAUDE.md rule 12 note about this trap for any future generator
  change. `samples/CanDoItAll.Components.Sandbox/Components/App.razor`'s `<GanttChartBodyAssets />` now also sets
  `IncludeThemeTokens="false"`, since `<CanvasLibBodyAssets />` (declared first on that page) already loads it once.
- Added: `samples/CanDoItAll.Components.Sandbox/Components/Pages/TestCanvas.razor` (`/test-canvas`), a proof page
  for the theme-token work above — a `CanvasWorkbench` with one node per named accent tone (`PaletteKey` set,
  `AccentColor` left empty so `resolveNodeAccentColor()` falls through to the token-resolved path instead of
  returning a literal verbatim), toggled via `?dark=true` the same way `/test` already works. Verified live: the
  shell/toolbar/canvas-background chrome now darkens under `data-cad-theme="dark"` while each node keeps its
  distinct accent color. Linked from the Sandbox sidebar next to the existing `/test` link. Later extended in the
  same session (see the tokenization entry below) to also exercise `resolveCanvasNodePaletteStyle`'s palette blocks,
  group frames, ports, link tones, progress-badge states, markers, an annotation badge, a media preview, a
  preview-only outline, and a decision node.
- Added: `tools/screenshots/screenshots.config.test-canvas.json` (`npm run screenshots:test-canvas`), a screenshot
  config scoped to only `/test-canvas` (light + dark), used to prove the palette/renderer-literal tokenization below
  is visually a no-op. Uses `tools/screenshots/`'s new `key` config field (`"test-canvas"`; default `"screenshots"`
  elsewhere) so its branch history doesn't collide with the main `screenshots_*` history in the same storage repo —
  `key` now drives the branch-name prefix, which branches count as candidates for baseline auto-detection/pruning,
  and the generated report's title (`tools/screenshots/README.md` documents it).
- Completed the tokenization flagged as follow-on work in the `canvasColorTokenMap`/`resolveCanvasColors` entry
  above: every remaining raw color literal in `resolveCanvasNodePaletteStyle`
  (`06a-canvas-scene-and-hit-testing.js`, 9 palette/read-only blocks × 15 literal slots — 14 keys, plus
  `surfaceStroke`'s selected/unselected split) and in `06-canvas-renderers.js` (`drawCanvasFrame`,
  `resolveCanvasPortVisualStyle`, `resolveCanvasLinkStyle`, `resolveCanvasLinkLabelStyle`,
  `drawCanvasProgressBadge`, `resolveMarkerToneAccentColor`, the annotation-badge default pill,
  `drawNodeMediaPreview`, `drawCanvasDecisionCues`, `renderCanvasDecisionNode`, `renderCanvasAdvancedNode`'s
  side-bar strip, `renderCanvasStandardNode`'s preview-only outline) is now tokenized, following the same
  `--ui-canvas-*`/`canvasColorTokenMap`/`state.colors` pattern as the accent-color pass — 246 new `--ui-canvas-*`
  custom properties added to `Tailwind/theme.css` (declared once, no `data-cad-theme` dark override, matching the
  existing tone/paint-token family) and 246 matching `canvasColorTokenMap` entries in `01-foundation.js`. Pure 1:1
  literal extraction — no `color-mix()`-derived computation, per the prior session's explicit rejection of that
  approach for `resolveCanvasNodePaletteStyle` (a computed formula doesn't numerically match the fixed literals).
  - Signature changes: `resolveCanvasNodePaletteStyle` gains a 4th `colors` parameter (all 5 call sites updated in
    the same edit). `resolveCanvasPortVisualStyle`, `drawCanvasPortPill`, `resolveCanvasLinkConnectionStyle`,
    `resolveCanvasLinkLabelStyle`, `drawCanvasLinkLabel`, and `renderCanvasLinkLabels` each gain a new `colors`
    parameter, threaded down from `state.colors` at their respective call chains (`07b-runtime-rendering.js`'s
    `renderCanvasLinkLabels` call, and `renderLinks`'s 4 `resolveCanvasLinkConnectionStyle`/`drawCanvasLink` call
    sites in `06-canvas-renderers.js`). `resolveCanvasLinkStyle` and `resolveMarkerToneAccentColor` also gain a
    `colors` source (via `options.colors` and a new 3rd parameter respectively). `drawCanvasFrame`,
    `drawCanvasProgressBadge`, `drawCanvasAnnotationBadges`, `drawNodeMediaPreview`, `drawCanvasDecisionCues`,
    `renderCanvasDecisionNode`, `renderCanvasAdvancedNode`, and `renderCanvasStandardNode` needed no signature
    change — they already receive `state` and now read `state.colors` directly.
  - Verified with `npm run screenshots:test-canvas`: extended `TestCanvas.razor` (see above) to paint every literal
    being converted, captured a baseline, then re-captured after the JS/CSS changes — 0 changed pages, proving the
    extraction is value-preserving. Followed by a mandatory positive control (a 0-diff alone doesn't prove the
    tokens are read, since an unthreaded `colors` param would also produce 0 diff): temporarily overrode
    `--ui-canvas-node-success-surface-fill`, `--ui-canvas-link-danger-stroke`, and `--ui-canvas-frame-accent-fill`
    to `#ff00ff` in `theme.css`, re-ran the screenshot diff and confirmed both pages changed, then reverted and
    confirmed back to 0 diff.
  - **Not exercised by the screenshot proof, verified by code review only:** `resolveCanvasLinkStyle`'s
    `hovered`/`preview` branches are interaction-driven (drag-to-connect, delete-mode hover) and not reachable from
    static `Surface` data.
  - **Still out of scope, not touched in this pass:** `07b-runtime-rendering.js`'s delete-mode hover overlay has its
    own 2 untouched literals (`rgba(254, 226, 226, 0.12)` / `rgba(220, 38, 38, 0.92)`).
- Changed: `wwwroot/css/workbench/shell/01-layout-and-shell.css`'s doc comment updated from `data-cad-theme` to
  `data-ui-theme`, following the BaseLib rename (see BaseLib → Public interface). No functional change — CanvasLib's
  dark-mode CSS already resolves through `theme.css`'s `--ui-canvas-*` tokens rather than a
  `[data-cad-theme="dark"]` selector of its own.
- **Fixed: `CanvasCalendar` was never wired into the theme-token system and always rendered a solid-white,
  un-themed surface under a dark `ThemeHost`, regardless of the app's theme.** Its DOM chrome was a JS-injected
  `<style>` string (`calendar/core/01-foundation.js`'s `injectStyles()`) declaring its own `--zy-cal-*` layer with
  raw literals (never `var(--ui-calendar-*, ...)`), and its `<canvas>`-painted surfaces (mini-month, timed grid,
  month grid, event chips in `zy-canvas-primitives.js`) hardcoded default fill/stroke colors that were never
  overridden — no code called `resolveColors`/`watchTheme` the way `gantt-chart.js`/the `CanvasWorkbench` runtime
  already do. `CanvasCalendar.razor`'s `style="@ThemeStyle"` (from `CanvasThemeTokenPack`, emitting `--cw-*`) was
  dead code that nothing in the calendar's own CSS/JS ever read.
  Added a new `--ui-calendar-*` token block to `Tailwind/theme.css` (light block always; dark-block restatement
  only for structural chrome — panel/border/text/shadow/grid — per CLAUDE.md rule 9; accent/status/event-paint
  tokens declared once) — a sibling namespace to `--ui-canvas-*`, not an instance of it, since `CanvasCalendar` has
  its own component-scoped palette distinct from the `CanvasWorkbench` editor pack (documented in CLAUDE.md rule 9).
  `injectStyles()`'s ~30 raw literals now route through `var(--zy-cal-*)` → `var(--ui-calendar-*, <literal>)`.
  Added `calendarColorTokenMap`/`resolveCalendarColors(host)` to `01-foundation.js`, mirroring
  `canvasColorTokenMap`/`resolveCanvasColors`'s `readTokens`-or-inline-`getComputedStyle`-fallback degrade contract
  (CLAUDE.md rule 8); `CalendarController` (`controller/02-controller-and-dom.js`) resolves `this.state.colors`
  from `this.host.closest('.cdi-canvas-calendar-shell') || this.host` at construction and wires
  `window.CanDoItAll.themeTokens.watchTheme(...)` to re-resolve and re-render on every `data-ui-theme` flip,
  disconnected in `destroy()`. `render/04-render-and-interaction.js`'s hardcoded canvas paint (surface backdrops,
  now-indicator, event/chip text and outlines, month-cell fills, "+N more" label) now reads `this.state.colors.*`
  instead of literals, and threads mapped `colors` objects into the `drawMiniMonth`/`drawTimedGrid` calls.
  Removed `CanvasCalendar.razor`'s dead `style="@ThemeStyle"`/`ThemeTokens`/`ThemeStyle` members — confirmed zero
  readers of `--cw-*` anywhere in the calendar's own CSS/JS; `.cdi-canvas-calendar-shell` already gets its `--cw-*`
  fallback chain from `01-layout-and-shell.css` regardless.
  Also fixed a structural bug introduced mid-pass and caught before landing: `.zy-calendar-backdrop`/
  `.zy-calendar-editor` (the event editor modal) render as a DOM *sibling* of `.zy-calendar-shell`, not a
  descendant, so declaring `--zy-cal-*` on `.zy-calendar-shell` alone left the modal unable to inherit them (its
  panel background resolved to fully transparent). The `--zy-cal-*` declaration block now lives on
  `.zy-calendar-host-workspace` (the outer host element, always present per `BuildHostClass()`, and the common
  ancestor of every calendar surface), fixing inheritance for the editor modal, choice dialog, and any future
  sibling surface.
  Verified live in the Sandbox (`/canvas` → `<CanvasCalendar>` → `CalendarRuntime`): toolbar, mini-month, timed
  grid, month grid, event editor modal, and selection panel all now darken correctly under `?dark=true` without a
  remount.
