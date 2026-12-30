# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [2.1.1] - 2026-12-29

### Fixed

- A typo in the MIT license text

## [2.1.0] - 2026-12-29

### Added

- Soft motion: clips slide to their new places, make room for one you drag and part briefly when split, menus and sheets spring open, and handles pop in. None of it runs when the device asks for reduced motion

### Changed

- The zoom buttons, the mouse wheel and the Fit, Fill and Corner framings move smoothly instead of jumping

## [2.0.0] - 2026-12-29

Snip has its own address: https://snip.melkoh.dev

### Changed

- **Breaking:** Snip moved to https://snip.melkoh.dev, and the old address redirects there. Browsers keep projects per address, so projects saved at the old one don't appear at the new one. If you installed the app, remove it and install it again from the new address

## [1.3.0] - 2026-12-29

The editor has a name: Snip.

### Changed

- The page, the installed app and the documentation now say Snip. Saved projects are not affected

### Fixed

- A copy kept for offline use now follows the editor if it moves to another address, instead of showing an error page. Open the editor once to get this before the address changes

## [1.2.0] - 2026-12-29

An editor you can install, with several projects.

### Added

- Install the editor as an app. Once opened, it also works without a connection
- Several projects, listed under the arrow next to the project's name, to open, start or delete
- Blend one clip into the next, picture and sound together, from the Fade menu
- "Quieter under other sound" in a sound clip's Volume menu, which lowers music while something else can be heard

### Changed

- Starting a new project keeps the previous one instead of clearing it
- Projects are stored in a new way. The one you had is kept, but close other tabs that still have the old version open

### Fixed

- A long project name no longer squeezes the buttons beside it on a phone

## [1.1.0] - 2026-12-29

Music, photos and fades, and quicker trimming.

### Added

- Music and voice on their own layers below the video, and a way to separate a video's sound from its picture
- Photos on the timeline
- Fades in and out for video, photos, titles and sound
- Rotate and flip
- Trim to the playhead with `[` and `]`, and delete a clip together with its space with `Shift+Delete`
- Save the current frame as a PNG
- A list of keyboard shortcuts (`?`), and pinch to zoom the timeline on touch screens

### Changed

- Titles and overlays move with the clip they sit on
- The timeline grows as layers are added

### Fixed

- The tools no longer run into the play button on medium-width windows

## [1.0.0] - 2026-12-29

A complete rebuild as a small, focused editor.

### Added

- Open several videos at once, by picking or dropping them
- Split, trim, reorder, duplicate and stack clips on layers; close gaps with one click
- Speed with the pitch kept, volume and mute per clip
- Crop, resize and position clips, and four picture shapes
- Titles
- MP4 export at 720p, 1080p or 4K
- The project and its files are remembered in the browser
- Phone layout
- Lint, tests and build run on every pull request and before each deploy

### Removed

- The previous interface and engine, including keyframes, transitions, colour effects and image or audio clips. Projects saved in the old version don't open in this one.

[2.1.1]: https://github.com/Melkoh02/video-editor/releases/tag/v2.1.1
[2.1.0]: https://github.com/Melkoh02/video-editor/releases/tag/v2.1.0
[2.0.0]: https://github.com/Melkoh02/video-editor/releases/tag/v2.0.0
[1.3.0]: https://github.com/Melkoh02/video-editor/releases/tag/v1.3.0
[1.2.0]: https://github.com/Melkoh02/video-editor/releases/tag/v1.2.0
[1.1.0]: https://github.com/Melkoh02/video-editor/releases/tag/v1.1.0
[1.0.0]: https://github.com/Melkoh02/video-editor/releases/tag/v1.0.0
