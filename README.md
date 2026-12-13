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
  <img src="assets/screenshots/workspace.png" alt="bat split workspace with collection sidebar and formatted JSON response" width="100%" />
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

| Compact Sidebar & JSON Body Editor | Settings, Themes & Disk Storage |
| --- | --- |
| ![Compact sidebar and JSON request body editor](assets/screenshots/request-editor.png) | ![Settings modal with themes and disk storage](assets/screenshots/settings.png) |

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

### Build

```bash
# Type-check and build frontend bundle
pnpm build

# Build native desktop installers (.AppImage/.deb/.rpm or .exe/.msi)
pnpm tauri build
```

## License

[MIT](LICENSE) © 2026 [ka11den](https://github.com/ka11den)
