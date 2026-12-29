# Changelog

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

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

[1.1.0]: https://github.com/Melkoh02/video-editor/releases/tag/v1.1.0
[1.0.0]: https://github.com/Melkoh02/video-editor/releases/tag/v1.0.0
