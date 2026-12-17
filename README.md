<p align="center">
  <img src="assets/logo-no-bg.png" alt="bat logo" width="180" />
</p>

<h1 align="center">bat</h1>

<p align="center">
  Fast, lightweight desktop API client built with <strong>Tauri 2</strong>, <strong>React</strong>, and <strong>Rust</strong>.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Tauri-2.x-24C8D8?style=flat-square&logo=tauri&logoColor=white" alt="Tauri 2" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Rust-Backend-DEA584?style=flat-square&logo=rust&logoColor=black" alt="Rust" />
  <img src="https://img.shields.io/badge/Platform-Linux%20%7C%20Windows-4B5563?style=flat-square" alt="Linux and Windows" />
</p>

<p align="center">
  <img src="assets/screenshots/response-search.png" alt="Get Posts request with the second of five title matches highlighted in a sample JSON response" width="100%" />
</p>

<p align="center">
  <a href="#screenshots">Explore the interface</a> · <a href="https://github.com/ka11den/bat/releases/latest">Download bat</a>
</p>

## Features

- **Request testing** — Run selected requests from a folder, repeat a suite, check status and latency, and inspect failures.
- **Code generation** — Copy requests as cURL, fetch, Axios, Python, Go, Rust or HTTPie.
- **Command palette** — Press `Ctrl+K` to jump to requests, environments, pages and themes. Customize shortcuts in Settings.
- **Multi-Protocol Support** — HTTP/HTTPS (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS`), **GraphQL**, **WebSocket**, **Server-Sent Events (SSE)**, and **gRPC** (`.proto` imports, reflection, unary and streaming calls).
- **Split Workspace** — Side-by-side or stacked request and response panels, plus a collapsible sidebar with compact folder icons and color-coded method badges.
- **Response Inspector** — Auto-detected & selectable response formats (`JSON`, `XML`, `HTML`, `JavaScript`, `Text`), `Pretty` / `Raw` / sandboxed HTML `Preview` modes, syntax highlighting, headers table, response search, file downloads, image and PDF previews, and a fullscreen code viewer.
- **Full Request Authoring** — URL-synced query parameters, custom & auto-generated headers, CodeMirror JSON editor with live linting and formatting, `form-urlencoded` & `multipart/form-data` (with file uploads), and authentication (`Bearer`, `Basic`, `API Key`, `OAuth 2.0`, `AWS SigV4`, `Digest`).
- **Collections & Disk Storage** — Nested folders, drag-and-drop reordering, quick search, optional local JSON/YAML workspace sync, and **Import / Export** for JSON/YAML collections, OpenAPI specs, and cURL commands.
- **Environments, Cookie Jar & History** — `{{variable}}` interpolation with base URL switching, built-in Cookie Jar, and request execution history.
- **Themes** — `System`, `Dark`, `VScode`, `Terminal`, `Light`, and `Vesper`.

## Screenshots

### Customize your workspace

**Settings** now has five sections. Choose your theme, panel layout and animations in **Interface**. Switch between six languages in **Language**, or choose a local JSON or YAML workspace in **Storage**.

![Interface settings with six theme choices, two panel layouts and an animations switch](assets/screenshots/settings-interface.png)

| Hotkeys                                                                                                      | HTTP & Network                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Remap six shortcuts, clear a binding or restore the defaults.                                                | Set the timeout, redirect limit, proxy and TLS verification policy.                                                                    |
| ![Keyboard shortcuts for sending, saving, searching and navigating](assets/screenshots/settings-hotkeys.png) | ![HTTP defaults with a 30-second timeout, ten redirects and certificate verification enabled](assets/screenshots/settings-network.png) |

<details>
<summary>View the full desktop screenshots for Interface, Hotkeys and HTTP &amp; Network</summary>

**Interface**

![Interface settings over the request editor](assets/screenshots/settings-interface-full.png)

**Hotkeys**

![Hotkeys settings over the request editor](assets/screenshots/settings-hotkeys-full.png)

**HTTP & Network**

![HTTP and network settings over the request editor](assets/screenshots/settings-network-full.png)

</details>

### Test a collection

Right-click a folder, choose **Request Testing**, select the requests to check and click **Run Tests**. The runner uses your active environment and sends real requests, including writes and deletes.

<table>
  <tr>
    <td width="35%"><img src="assets/screenshots/testing-menu.png" alt="Request Testing highlighted in the collection folder menu" width="100%" /></td>
    <td width="65%"><img src="assets/screenshots/testing-results.png" alt="Run Tests button and four completed checks with three passes and one latency failure" width="100%" /></td>
  </tr>
</table>

In this example with simulated responses, **Update Post #1** returned `200 OK` but took 313 ms. The runner flagged it because the limit was 250 ms.

<details>
<summary>View the full desktop screenshot of the test setup</summary>

![Request Testing with seven selected requests, status and latency controls, iterations, delay and the Run Tests button](assets/screenshots/testing-setup-full.png)

</details>

### Find a request and copy its code

Press **Ctrl+K** to find a saved request. Open it and click **Code** to generate a snippet in one of seven formats.

| Command Palette                                                                               | Code Snippets                                                                                          |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| ![Command Palette filtered to requests matching post](assets/screenshots/command-palette.png) | ![JavaScript fetch example for Create Post with the Copy button](assets/screenshots/code-snippets.png) |

<details>
<summary>View the JSON body editor with the sidebar collapsed</summary>

![Compact sidebar and JSON request body editor](assets/screenshots/request-editor.png)

</details>

## Tech Stack

| Layer                 | Technologies                                                               |
| --------------------- | -------------------------------------------------------------------------- |
| **Frontend**          | React 19, TypeScript, Vite, React Router, CodeMirror 6, CSS Modules        |
| **Backend / Desktop** | Tauri 2, Rust (`reqwest`, `tonic`, `tokio-tungstenite`, `prost`, `protox`) |

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) 22+
- [pnpm](https://pnpm.io/)
- [Rust](https://www.rust-lang.org/tools/install) (stable toolchain)
- **Linux only:** WebKitGTK & GTK3 development packages (`libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libappindicator3-dev`, `librsvg2-dev`, `patchelf`, `libssl-dev`)

### Development

```bash
# Install dependencies
pnpm install

# Run frontend only
pnpm dev

# Run full Tauri desktop app in dev mode
pnpm tauri dev
```

### Frontend code quality

After `pnpm install`, Lefthook runs Biome and Prettier on staged frontend files
before each commit. Both checks are read-only. If a check fails, fix the files
and stage the changes again. Run `pnpm exec lefthook install` to restore the hook.

Install the recommended Biome and Prettier extensions in VS Code to format on save
and organize TypeScript imports. Prettier reads `.prettierrc.json` for indentation,
quotes and line wrapping. Biome reads `biome.json` for lint rules and import order.

Run `pnpm lint:fix` to apply safe Biome fixes and organize imports, then
`pnpm format` to format the frontend. Run `pnpm check` before pushing to check
lint rules, import order, formatting and TypeScript types without editing files.

### Build

```bash
# Type-check and build frontend bundle
pnpm build

# Build native desktop installers (.AppImage/.deb/.rpm or .exe/.msi)
pnpm tauri build
```

## License

[MIT](LICENSE) © 2026 [ka11den](https://github.com/ka11den)
