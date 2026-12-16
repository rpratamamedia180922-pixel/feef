# RasaOps Business Suite (Windows)

RasaOps Business Suite brings restaurant sales, kitchen operations, inventory, workforce, and finance into one Windows application. It runs the React interface and local Express/SQLite/WebSocket service together; the service listens only on `127.0.0.1`, so no separate browser or hosted server is required.

## Development

Install dependencies with `bun install`, then run `bun run dev` to keep using the existing local web development workflow. To launch the packaged-style Electron app during development, use `bun run desktop:dev` on Windows.

## Build the Windows installer

Run `bun run build:win` on Windows. The RasaOps NSIS installer is written to `release/` and can optionally let users choose the installation directory. The package also produces `latest.yml` and a block map for supported updates.

The SQLite database and database backups are stored under the current Windows user's Electron application data directory (`%APPDATA%/feef-desktop/data`). The internal application ID and data path intentionally remain unchanged to preserve existing installations and databases. Uninstalling the application does not remove that user data.

If SQLite reports corruption or cannot open the database, startup now stops with the error and leaves the database and its journal files untouched. Preserve a copy of the complete data directory before attempting recovery; do not delete the database, WAL, or shared-memory files as a quick fix.

## Application updates

Open **Settings → Pembaruan aplikasi** to check for a release, review the available version, download it, and choose when to restart and install. Updates are user-triggered; the app does not download or install silently. The default source is the public GitHub repository `rpratamamedia180922-pixel/feef`. Owners can configure a different public GitHub owner/repository using its name (not a URL). Only change it to a repository whose publisher you trust. Updates are available in installed Windows builds, not development mode.

Publish the Windows installer together with `latest.yml` and the generated `.blockmap` asset to the configured repository's GitHub Release. The package uses the stable release channel.

## Business architecture

Open **Business architecture** in the application to follow the restaurant's order-to-finance flow, see role-preview-filtered module handoffs, and explore the core business ERD. It is an explanatory map of the business system, not a backend architecture diagram. Role preview only filters the interface; it is not API authorization.
