# Favorites & Import

Simple distinction: **History tracks your editing trail; Favorites stores proven, reusable prompt assets.**

- **Save & Organize**: Click **Save to Favorites** from any workspace or result card to add a title, description, category, tags, cover image, or reproducible example. Open **Favorites** in the top toolbar to search, filter, organize, and import/export.
- **One-Click Reuse**: Clicking **Use Now** switches to the matching workspace (Basic / Pro / Image) and restores the prompt, variables, and attached media.

<!-- more -->

## Single-Item Sharing & Re-Import

Click **Share** inside a favorite's detail view to export a single prompt:

- **HTML**: Self-contained web page anyone can open to read, copy, or re-import into Prompt Optimizer.
- **PNG**: Shareable card image with embedded import data inside the **original PNG file** (screenshots or social-media compression strip embedded data—prefer HTML when reliable re-import matters).

Under **Favorites → Import**, one upload dialog accepts `.po-favorites.zip`, `.json`, shared `.html`, original shared `.png`, as well as [Prompt Garden](prompt-garden.md) import codes.

## Reproducible Examples & Source Binding

- **Reproducible Examples**: Favorites can bundle verified variable values, parameters, and input images so you can resume iterating from the exact same test case.
- **Prompt Garden Binding**: Favorites imported from Prompt Garden automatically keep their import code and source link; re-importing the same code updates the existing favorite.

## Favorites Export vs. Data Management

| Entry point | Formats | Best for |
| --- | --- | --- |
| **Favorites → Export** | `.po-favorites.zip` / `.json` / `.html` / `.png` | Sharing or moving curated prompts and images (no API keys) |
| **Data Management → Export** | `.po-backup.zip` | Full environment backup and device migration (includes model configs) |

Always review prompt text, examples, and images for private details before sharing.

## Related Pages

- [Prompt Garden](prompt-garden.md)
- [History Management](history.md)
- [Data Management](data.md)
