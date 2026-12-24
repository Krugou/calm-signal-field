# Calm Signal Field

A dark topographic wallpaper for [Lively Wallpaper](https://www.rocksdanister.com/lively/). Contour lines drift slowly, soft rings travel through them with your music, and the terrain parts around the cursor.

**Live:** https://krugou.github.io/calm-signal-field/

![Calm Signal Field](lively/thumbnail.png)

## Add it to Lively

| | Lively package | Pasted URL |
| --- | --- | --- |
| Terrain, ambient rings, cursor | Yes | Yes |
| Reacts to system audio | Yes | No |
| Customise menu | Yes | No, use the query string |
| Updates by itself | No | Yes |

Lively only sends audio, pause events and properties to wallpapers installed as a package, so use the package for the full version.

- **Package:** download [calm-signal-field.zip](https://krugou.github.io/calm-signal-field/calm-signal-field.zip) and drag it onto the Lively window.
- **URL:** choose Add wallpaper in Lively and paste the live address.

## Settings

| Name | Values | Default |
| --- | --- | --- |
| `palette` | Tidewater, Ember, Moss, Dusk, Graphite | Tidewater |
| `waveSpeed` | 0 to 100 | 40 |
| `audioReactivity` | 0 to 100 | 50 |
| `cursorInteraction` | true or false | true |
| `density` | 0 to 100 | 45 |

For a URL wallpaper, put them in the address: `https://krugou.github.io/calm-signal-field/?palette=ember&density=70`

## Behaviour

- With no audio, or in a normal browser, slow synthetic swells take the place of music.
- Rendering stops when Lively reports a pause (`livelyWallpaperPlaybackChanged`) or the page is hidden.
- It runs at 30 fps while only the terrain drifts, and up to 60 with audio or cursor movement.
- WebGL2 is required. Without it, a plain dark gradient is shown.

## Develop

```sh
npm install
npm run dev
npm run build
```

Pushing to `main` builds and deploys to GitHub Pages.
