# Abyss × Nebula for Jellyfin

A Jellyfin 12 theme that combines [Abyss](https://github.com/AumGupta/abyss-jellyfin) (overall look, header, icons, settings, player) with the item pages, episode cards and featured carousel from [Nebula](https://github.com/nemesbak/jellyfin-nebula).

## Install the theme (CSS)

Dashboard → **Branding** → **Custom CSS**, paste this as the **first** line, Save, then reload with Ctrl+F5:

```css
@import url('https://cdn.jsdelivr.net/gh/SidSajan/abyss-nebula@v1.0.0/abyss-nebula.css');
```

Your user settings → Display → Theme must be **Dark**.

Optional tweaks go **below** the import line, e.g.:

```css
:root {
  --custom-osd-tint: 0;      /* player bar: 0 = transparent, 0.69 = original Abyss */
  --nb-hero-count: 10;       /* carousel titles */
}
```

All available knobs are listed at the bottom of `abyss-nebula.css` under **THEME KNOBS**.

## Install the script (carousel, dropdowns, clickable episodes)

1. Install the **JavaScript Injector** plugin by n00bcodr (add the plugin repository for your Jellyfin version from its README: https://github.com/n00bcodr/Jellyfin-JavaScript-Injector), then restart Jellyfin.
2. Open the plugin's settings, add a script, and paste in the contents of `abyss-nebula.js`. Save and reload with Ctrl+F5.

The script adds:
- the featured carousel on the home page (skips titles whose artwork fails to load)
- full track names and a themed dropdown on the audio / subtitle / version tiles
- click anywhere on an episode card to open the episode
- the theme on the Jellyfin 12 admin dashboard (which ignores Custom CSS)

## Updating

Edit the files, commit, create a new tag (e.g. `v1.0.1`) and change the version in the `@import` line. Using tags rather than `@main` avoids jsDelivr serving a stale cached copy.

## Credits

- Abyss by Om Gupta (AumGupta) — MIT
- Nebula by nemesbak — MIT
