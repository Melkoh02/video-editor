# Video editor

A small video editor that runs in the browser, for quick jobs with one or more videos: cut, trim, rearrange, add a title, export. Made for desktop first, and usable on a phone.

**[Open the editor](https://melkoh02.github.io/video-editor/)**

Videos never leave your device: everything is read, edited and exported in the browser. The current project is remembered in that browser until you start a new one.

## What it does

- Opens several videos at once (MP4, MOV, WebM, MKV), by picking or dropping them
- Split, trim, reorder, duplicate, and stack clips on layers
- Speed from 0.25× to 4× with the pitch kept, volume, and mute
- Crop, resize and position clips; 16:9, 9:16, 1:1 and 4:5 pictures
- Titles
- Exports MP4 at 720p, 1080p or 4K

## Limits

- Needs a browser with WebCodecs, including for sound: current Chrome, Edge or Safari. Which formats open depends on the device; iPhone HEVC video, for example, needs hardware support.
- The exported file is built in memory, so very long or 4K exports can fail on phones.

## Ideas behind the design

- **No panels to manage.** The picture, one row of tools, and the timeline. A tool's settings open only while you use them.
- **Colour belongs to the footage.** The interface is neutral grey. Each source file gets a colour, and every piece cut from it keeps that colour.
- **Layers look after themselves.** Drag a clip above the others to make a layer. Empty layers disappear.

## Development

```bash
npm install
npm run dev
```

`npm run lint`, `npm test` and `npm run build` are the checks to run before committing.

| Folder | Contents |
| --- | --- |
| `src/editor` | Timeline model and edits (pure functions, tested), state, and drawing the picture |
| `src/ui` | Interface |
| `src/media` | Opening files, preview playback, sound, export, and saving in the browser |

## Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play or pause |
| `S` | Split at the playhead |
| `T` | Add text |
| `Delete` | Delete the selected clip |
| `Ctrl+D` | Duplicate |
| `Ctrl+Z`, `Ctrl+Shift+Z` | Undo, redo |
| `←` `→` | One frame; with `Shift`, one second |
| `Home`, `End` | Start, end |
| `Ctrl` + wheel | Zoom the timeline |

## License

[MIT](LICENSE)
