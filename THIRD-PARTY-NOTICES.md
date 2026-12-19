# Third-Party Notices

## Mermaid 11.14.0

- Upstream: [Mermaid](https://github.com/mermaid-js/mermaid)
- Use: the official ESM distribution is vendored by
  `CanDoItAll.Components.Mermaid` and redistributed as static web assets.
- License: MIT
- Copyright: Copyright (c) 2014-2022 Knut Sveidqvist
- License text: `src/CanDoItAll.Components.Mermaid/LICENSE.mermaid`

The vendored bundle retains its upstream bundled-license comments for Mermaid's
transitive browser dependencies.

## three.js 0.184.0

- Upstream: [three.js](https://github.com/mrdoob/three.js)
- Use: selected runtime modules and add-ons are vendored by
  `CanDoItAll.Components.WebGlLib` and redistributed as static web assets.
- License: MIT
- Copyright: Copyright (c) 2010-2026 three.js authors
- License text: `src/CanDoItAll.Components.WebGlLib/LICENSE.three`

## Tailwind CSS 4.2.1

- Upstream: [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss)
- Use: generates `CanDoItAll.Components.BaseLib/wwwroot/css/output.css`, which is
  redistributed by the BaseLib NuGet package.
- License: MIT
- Copyright: Copyright (c) Tailwind Labs, Inc.
- License text: `src/CanDoItAll.Components.BaseLib/LICENSE.tailwindcss`

The generated CSS retains its upstream Tailwind license banner.

## Material Symbols Rounded

BaseLib distributes the Material Symbols Rounded web font (version 2.962)
from [Google Fonts](https://developers.google.com/fonts/docs/material_symbols).
Copyright 2026 Google LLC. The package includes the
[Apache License 2.0](https://github.com/google/material-design-icons/blob/master/LICENSE)
in `licenses/LICENSE.material-symbols`.

## Noto Sans and Noto Sans Mono

BaseLib distributes the regular and italic variable fonts for
[Noto Sans](https://github.com/google/fonts/tree/main/ofl/notosans) (2.015)
and the regular variable font for
[Noto Sans Mono](https://github.com/google/fonts/tree/main/ofl/notosansmono) (2.014).
Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic).
The package includes the SIL Open Font License 1.1 in `licenses/LICENSE.noto`.
