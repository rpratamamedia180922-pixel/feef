# FEEF Desktop (Windows)

FEEF Desktop runs the React interface and local Express/SQLite/WebSocket service in one Windows application. The service listens only on `127.0.0.1`; it does not require a separate browser or hosted server.

## Development

Install dependencies with `bun install`, then run `bun run dev` to keep using the existing local web development workflow. To launch the packaged-style Electron app during development, use `bun run desktop:dev` on Windows.

## Build the Windows installer

Run `bun run build:win` on Windows. The NSIS installer is written to `release/` and can optionally let users choose the installation directory.

The SQLite database and database backups are stored under the current Windows user's Electron application data directory (`%APPDATA%/feef-desktop/data`). Uninstalling the application does not remove that user data.

If SQLite reports corruption or cannot open the database, startup now stops with the error and leaves the database and its journal files untouched. Preserve a copy of the complete data directory before attempting recovery; do not delete the database, WAL, or shared-memory files as a quick fix.
