# Data Management

**Data Management** in the top toolbar handles full backups, cloud backups, cross-device transfer, and local storage inspection.

| Feature | When to use it |
| --- | --- |
| **Local Backup / Restore** | Export or import a full `.po-backup.zip` archive (also reads legacy `.json`), including settings, history, favorites, and images |
| **Cloud Backups** | Back up to Google Drive, Cloudflare R2, S3-compatible storage, or WebDAV with selective restore |
| **Cross-Device Transfer** | Generate an import code or QR code from a cloud backup to restore on another device |
| **Storage Overview** | Inspect local storage usage by category; desktop builds can open the data folder directly |

<!-- more -->

## Local Backup & Restore

Click **Export Backup** to create a `.po-backup.zip` archive containing model connections, history, custom templates, settings, favorites, and referenced images.

When importing:

- Both `.po-backup.zip` archives and legacy `.json` backups are supported; historical modality-split backups automatically migrate losslessly into unified provider connections on import.
- You can pick which parts to restore (app data, favorites, or image assets) before overwriting local state.
- Backups may contain saved API keys. **Never share a full backup publicly**, and inspect files from others before importing.

## Cloud Backups & Cross-Device Transfer

Cloud backups help with off-device safety and machine migration (this is not real-time multi-user sync):

- Supported providers include **Google Drive**, **Cloudflare R2**, **S3-compatible storage**, and **WebDAV**.
- Web builds may hit browser CORS restrictions on custom endpoints; the desktop app connects more reliably to self-hosted storage.
- To move data to another device, generate an **Import Code / QR Code** from a cloud backup and restore it on the target device.
- If some image assets were missing when a backup was created, the restore dialog warns you and lets you restore app/text data only.

## Storage Overview & Desktop Directory

- **Default location**: Web uses the current browser's local storage; Desktop uses the local app data directory; Extension uses its own extension storage.
- **Storage overview**: Shows approximate size per category so you can spot oversized caches before exporting.
- **Desktop extras**: Displays the user data path, main/backup file sizes, and a button to open the storage directory.

## Data Management vs. Favorites Export

| Entry point | Format | Best for |
| --- | --- | --- |
| **Data Management → Export** | `.po-backup.zip` | Full environment backup or device migration (includes model configs) |
| **Favorites → Export** | `.po-favorites.zip` | Sharing or moving selected prompts and media assets |

To share a few curated prompts without exposing model configs, use [Favorites & Import](favorites.md).

## Related Pages

- [Favorites & Import](favorites.md)
- [History Management](history.md)
- [Context Workspace](../advanced/context.md)
- [Troubleshooting](../help/troubleshooting.md)
