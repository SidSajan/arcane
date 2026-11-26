# Arcane

A dark Jellyfin 12 theme. It combines the overall look of [Abyss](https://github.com/AumGupta/abyss-jellyfin) (header, icons, settings, player) with the item pages, episode cards and featured carousel from [Nebula](https://github.com/nemesbak/jellyfin-nebula), plus a few fixes of its own.

## 1. Install the theme (CSS)

Dashboard → **Branding** → **Custom CSS**, paste this as the **first** line, Save, then reload with Ctrl+F5:

```css
@import url('https://cdn.jsdelivr.net/gh/SidSajan/arcane@main/arcane.css');
```

Your user settings → Display → Theme must be **Dark**.

Optional tweaks go **below** the import line, for example:

```css
:root {
  --custom-osd-tint: 0;      /* player bar: 0 = transparent, 0.69 = original Abyss */
  --abn-detail-dim: .86;     /* how dark the backdrop is behind item pages */
  --nb-hero-count: 10;       /* number of carousel titles, 0 = no carousel */
}
```

All available knobs are listed at the bottom of `arcane.css` under **THEME KNOBS**.

## 2. Install the script (carousel, dropdowns, clickable episodes)

The script adds:
- the featured carousel on the home page (skips titles whose artwork fails to load)
- full track names and a themed dropdown on the audio / subtitle / version tiles
- click anywhere on an episode card to open the episode
- the theme on the Jellyfin 12 admin dashboard (which ignores Custom CSS)

Steps:
1. Dashboard → Plugins → Repositories → ➕, and add n00bcodr's plugin repository for your Jellyfin version:
   - Jellyfin 12: `https://raw.githubusercontent.com/n00bcodr/jellyfin-plugins/main/12/manifest.json`
   - Jellyfin 10.11: `https://raw.githubusercontent.com/n00bcodr/jellyfin-plugins/main/10.11/manifest.json`
2. Catalog → **JavaScript Injector** → Install, then restart Jellyfin.
3. Dashboard → Plugins → JavaScript Injector → add a script, make sure it's enabled, and paste **one** of these:
   - **Self-contained (safest):** the full contents of `arcane.js`. Paste it again when the script changes.
   - **Auto-updating loader:** always runs the latest `arcane.js` from this repo.
     ```js
     (function () {
       var s = document.createElement('script');
       s.src = 'https://cdn.jsdelivr.net/gh/SidSajan/arcane@main/arcane.js';
       document.head.appendChild(s);
     })();
     ```
4. Save and reload with Ctrl+F5.

## Updating

Changes pushed to `main` reach Jellyfin through jsDelivr, which caches `@main` for a while. To see a change straight away, open these purge links once after pushing:

- https://purge.jsdelivr.net/gh/SidSajan/arcane@main/arcane.css
- https://purge.jsdelivr.net/gh/SidSajan/arcane@main/arcane.js

## Credits

- [Abyss](https://github.com/AumGupta/abyss-jellyfin) by Om Gupta (AumGupta) — MIT
- [Nebula](https://github.com/nemesbak/jellyfin-nebula) by nemesbak — MIT
