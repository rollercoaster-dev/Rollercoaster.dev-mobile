# App media

Device captures of the running app, for READMEs, funding write-ups and as a
source for store assets. Final store dimensions and listing metadata are owned
by #666; these are the realistic captures that work reuses.

| File                        | What it shows                                                                  |
| --------------------------- | ------------------------------------------------------------------------------ |
| `theme-strip-goals.png`     | Goals screen in four themes: The Full Ride, Bold Ink, Warm Studio, Still Water |
| `goals.png`                 | Goals screen (The Full Ride): one goal in progress, one kept warm              |
| `focus-mode.png`            | Focus Mode on the next step of "Run my first 5K"                               |
| `badge-detail.png`          | An earned, verifiable badge with the evidence that earned it                   |
| `settings-theme-picker.png` | Settings theme picker with all seven themes                                    |

![Goals screen in The Full Ride, Bold Ink, Warm Studio and Still Water](./theme-strip-goals.png)

## How they were captured

- Android emulator, Pixel 8 (API 36), 1080x2400, font scale 1.0, English.
- Debug build with the Expo dev-client Tools button switched off in the dev
  menu and Android System UI demo mode for a fixed status bar (9:41, full
  battery), so no dev chrome or debug overlay is visible.
- Data entered through the app itself, not seeded into the database: a
  sourdough goal completed and baked into a badge, a 5K goal with its first
  step done, a Spanish goal with its first step done.
- The strip is the four Goals captures scaled to 540 px wide each with a
  16 px white border, joined left to right.

To refresh one, repeat the same data on a clean install so the set stays
consistent. iOS captures, a demo recording and a social card are not here yet.
