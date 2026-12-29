# Video editor

A small video editor that runs in the browser, for quick jobs with one or more videos: cut, trim, rearrange, add a title or music, export. Made for desktop first, and usable on a phone.

**[Open the editor](https://melkoh02.github.io/video-editor/)**

Your files never leave your device: everything is read, edited and exported in the browser. Projects are saved as you work, in that browser only; the arrow next to the project's name lists them.

It can be installed as an app and then opens without a connection. In Chrome or Edge, choose **Install as an app** in the settings menu at the top right. On an iPhone or iPad, use Safari's **Share → Add to Home Screen**.

## What it does

- Opens several videos (MP4, MOV, WebM, MKV), photos and sound files at once, by picking or dropping them
- Split, trim, reorder, duplicate, and stack clips on layers
- Speed from 0.25× to 4× with the pitch kept, volume, and mute
- Music and voice on their own layers, and a video's sound can be separated from its picture
- Music that gets quieter by itself while something else can be heard
- Fades in and out, for picture and sound, and blends from one clip into the next
- Crop, resize, rotate, flip and position clips; 16:9, 9:16, 1:1 and 4:5 pictures
- Titles
- Keeps several projects
- Exports MP4 at 720p, 1080p or 4K, or a single frame as a PNG

## Limits

- A blend uses what was trimmed off the end of the first clip. If nothing was, its last frame is held.
- Projects stay in the browser that made them. Clearing its site data deletes them, so export anything you want to keep.
- Needs a browser with WebCodecs, including for sound: current Chrome, Edge or Safari. Which formats open depends on the device; iPhone HEVC video, for example, needs hardware support.
- Photos open only if the browser can show them. HEIC photos, for example, open in Safari but not in Chrome.
- The exported file is built in memory, so very long or 4K exports can fail on phones.

## Ideas behind the design

- **No panels to manage.** The picture, one row of tools, and the timeline. A tool's settings open only while you use them.
- **Colour belongs to the footage.** The interface is neutral grey. Each source file gets a colour, and every piece cut from it keeps that colour.
- **Layers look after themselves.** Drag a clip above the others to make a layer. Empty layers disappear. Titles stay with the clip they sit on when it moves; music stays where it is.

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
| `src/service-worker.js` | Keeps a copy of the app for opening offline; `vite.config.ts` fills in the file list |
| `src/media` | Opening files, preview playback, sound, export, and saving in the browser |

## Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play or pause |
| `S` | Split at the playhead |
| `[` `]` | Trim the start or end to the playhead |
| `T` | Add text |
| `Delete` | Delete the selected clip; with `Shift`, also close the space it leaves |
| `Ctrl+D` | Duplicate |
| `Ctrl+Z`, `Ctrl+Shift+Z` | Undo, redo |
| `←` `→` | One frame; with `Shift`, one second |
| `Home`, `End` | Start, end |
| `Ctrl` + wheel | Zoom the timeline (pinch on a touch screen) |
| `?` | Show the shortcuts |

## License

[MIT](LICENSE)
