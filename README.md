# Video editor

A small video editor that runs in the browser, for quick jobs with one or more videos: cut, trim, rearrange, add a title, export. Made for desktop first, and usable on a phone.

**Status:** being rebuilt from scratch. The interface works with drawn sample clips. Opening real files, sound and exporting are not built yet.

## Ideas behind the design

- **No panels to manage.** The picture, one row of tools, and the timeline. A tool's settings open only while you use them.
- **Colour belongs to the footage.** The interface is neutral grey. Each source file gets a colour, and every piece cut from it keeps that colour.
- **Layers look after themselves.** Drag a clip above the others to make a layer. Empty layers disappear.

## Development

```bash
npm install
npm run dev
```

`npm run lint`, `npm test` and `npm run build` are the checks to run before committing. Open `/#empty` to see the empty project.

| Folder | Contents |
| --- | --- |
| `src/editor` | Timeline model and edits (pure functions, tested), state, and drawing the picture |
| `src/ui` | Interface |
| `src/sample` | Stand-in footage, to be removed once real files work |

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
