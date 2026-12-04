# Proton Calendar for Thunderbird

A standalone Thunderbird add-on that:

1. opens **Proton Calendar** in a Thunderbird tab, from a button in the spaces toolbar;
2. sends **invitations and `.ics` files received by email** to Proton Calendar, from a button in the message header.

This is an unofficial project. It is not affiliated with or endorsed by Proton AG.

> **Status:** confirmed working end to end in Thunderbird (December 2026): opening Proton Calendar from the spaces toolbar and importing an event from an email.

## Why

Proton Calendar has no CalDAV endpoint, and Proton Mail Bridge only handles mail, so Thunderbird's built-in calendar cannot sync with it. This add-on does not sync anything either: it embeds the Proton Calendar web app in a tab and automates the one step that is otherwise manual — getting an event out of an email and into the Proton import dialog.

## Features

| Button | Where | What it does |
| --- | --- | --- |
| **Proton Calendar** | Spaces toolbar (left edge) | Opens `https://calendar.proton.me` in a Thunderbird tab. |
| **Add to Proton Calendar** | Message header | Finds the event in the displayed message, switches to the Proton Calendar tab and hands the file to Proton's import dialog. |

The interface is available in English and French and follows Thunderbird's language.

## Requirements

- Thunderbird 128 or later.
- A Proton account, signed in inside the Proton Calendar tab.

## Installation

1. Download the latest `.xpi` from [`dist/`](dist/).
2. In Thunderbird: **Add-ons and Themes → gear icon → Install Add-on From File…** and pick the `.xpi`.
3. If you use *Proton Calendar Toolbar Button*, remove it to avoid two identical buttons.
4. Click the new **Proton Calendar** button and sign in.

Versions before 2.1 used a different add-on ID: if you installed one, remove it first, as 2.1 will not replace it automatically.

## Usage

1. Open an email that contains an invitation or an `.ics` attachment.
2. Click **Add to Proton Calendar** in the message header.
3. The Proton Calendar tab comes to the front and Proton's import dialog opens with the event.
4. Choose the target calendar and confirm.

If the message contains several calendar files, the first one is used.

## How it works

More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). In short:

- `background.js` registers the space, and on click looks for calendar data in three places, in order: `.ics` attachments, inline `text/calendar` MIME parts, and finally the raw message source (parsed by `mime.js`).
- It then activates an existing Proton Calendar tab or opens the add-on's space.
- `content.js`, running in the Proton page, builds a `File` from the calendar data and dispatches a synthetic `drop` event on the calendar grid. Proton Calendar accepts dropped `.ics` files there and opens its regular import dialog.

Nothing is sent anywhere except to the Proton Calendar page you are signed in to. The add-on never sees your Proton credentials.

## Permissions

| Permission | Reason |
| --- | --- |
| `messagesRead` | Read the displayed message's attachments and MIME parts to find the `.ics`. |
| `tabs` | Find and activate the Proton Calendar tab. |
| `scripting` | Inject `content.js` if it is not already present in the tab. |
| `https://calendar.proton.me/*` | Run the content script in the Proton Calendar page. |
| `notifications` | Report errors (no event found, not signed in, import failed). |
| `downloads` | Offer to save the `.ics` when the automatic import fails. |

## Limitations

- **No RSVP.** The event is imported into your calendar; no accept/decline reply is sent to the organiser.
- **No synchronisation.** Events do not appear in Thunderbird's own calendar.
- **Depends on Proton's web UI.** The import relies on the drag-and-drop zone of the calendar grid (CSS classes `calendar-time-grid` and `is-month-view`). A redesign on Proton's side can break it; the add-on then shows a notification and offers to save the `.ics` for manual import.
- **Import is blocked while a dialog or event popover is open** in Proton Calendar, because Proton disables its drop zone in that state.
- **No desktop notifications** from the Proton Calendar tab (a Thunderbird limitation for web pages in tabs).

## Troubleshooting

| Notification | Meaning | Fix |
| --- | --- | --- |
| *This message contains no invitation or .ics file.* | No calendar data found in the message. | Check the message really has an invitation or `.ics` attachment. |
| *Proton Calendar is not ready…* | The calendar grid did not appear within 30 s. | Sign in in the Proton Calendar tab, then click the button again. |
| *Proton Calendar did not open its import dialog…* | The drop was sent but no dialog opened. | Close any open dialog or event popover in Proton Calendar and retry. |
| *Could not communicate with the Proton Calendar tab.* | The content script could not be reached. | Reload the Proton Calendar tab and retry. |

Debug output is prefixed with `pcics` in the Error Console (**Ctrl+Shift+J**).

## Development

```
src/            add-on source (manifest, background, content script, icon)
src/_locales/   interface strings (en, fr)
docs/           architecture notes
dist/           built .xpi packages
build.sh        packages src/ into dist/
```

Build with `./build.sh` (requires `zip`). To test without packaging: **Add-ons and Themes → gear icon → Debug Add-ons → Load Temporary Add-on…** and select `src/manifest.json`.

## Credits

The spaces-toolbar idea comes from [Proton Calendar Toolbar Button](https://github.com/SaltyAimbOtter/Thunderbird-ProtonCalendar-Addon) by Lars Baum. This add-on shares no code or assets with it. "Proton" and "Proton Calendar" are trademarks of Proton AG.

## License

[MIT](LICENSE).
