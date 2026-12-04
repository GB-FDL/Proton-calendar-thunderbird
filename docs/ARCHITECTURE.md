# Architecture

The add-on is a Manifest V3 Thunderbird WebExtension with no build step and no dependencies.

## Files

| File | Runs in | Role |
| --- | --- | --- |
| `src/manifest.json` | – | Declares the background scripts, the message header button, the content script and permissions. |
| `src/background.js` | Background page | Creates the space, handles the button click, finds the `.ics`, opens the tab, talks to the content script. |
| `src/mime.js` | Background page | Minimal MIME parser used as a last-resort way to find calendar parts in the raw message. |
| `src/content.js` | `calendar.proton.me` page | Simulates dropping the `.ics` file onto the calendar grid. |
| `src/_locales/` | – | Interface strings in English (default) and French. |
| `src/icon.svg` | – | Generic calendar icon (not a Proton asset). |

## Flow

```
click on message header button
        │
        ▼
getDisplayedMessage(tab)
        │
        ▼
findIcs(messageId) ── 1. messages.listAttachments + getAttachmentFile
        │             2. messages.getFull → text/calendar parts
        │             3. messages.getRaw  → PCICS_findCalendarParts (mime.js)
        ▼
openProtonTab() ───── a. existing tab on calendar.proton.me
        │             b. spaces.open(own space)
        │             c. tabs.create (fallback)
        ▼
deliver(tabId, {type: "pcics-import", name, ics})
        │   retries tabs.sendMessage for up to 40 s,
        │   injecting content.js once if nobody answers
        ▼
content.js: wait for grid → dispatch drop → wait for dialog
        │
        ▼
{ok: true}  or  {ok: false, reason} → notification + "save as" fallback
```

## Finding the calendar data

Invitations arrive in different shapes depending on the sender:

- as an attachment (`invite.ics`, `text/calendar` or `application/ics`);
- as an inline `text/calendar` alternative next to the text and HTML bodies (typical of Google Calendar and Outlook), which Thunderbird does not list as an attachment;
- both at once.

`findIcs` tries the cheapest API first and only falls back to parsing the raw source when the structured APIs return nothing. Every candidate must contain `BEGIN:VCALENDAR` to be accepted.

`mime.js` handles nested `multipart/*` and `message/rfc822` parts, `base64` and `quoted-printable` transfer encodings, and the declared charset. It exposes a single global, `PCICS_findCalendarParts(raw)`, returning `[{name, ics}]`.

## Handing the file to Proton Calendar

Proton Calendar's main view is wrapped in a drop zone: dropping files on the day/week grid (`.calendar-time-grid`) or the month grid (`.is-month-view`) opens the import dialog pre-filled with those files. This was confirmed by reading Proton's open-source web client (`InteractiveCalendarView.tsx`, `Dropzone.tsx`, `useDragOver.ts` in `ProtonMail/WebClients`).

`content.js` therefore:

1. waits up to 30 s for one of the two grid elements (covers page load and sign-in redirects);
2. wraps the calendar text in a `File` (`text/calendar`, name ending in `.ics`) inside a `DataTransfer`;
3. dispatches one bubbling `drop` `DragEvent` on the grid;
4. waits up to 6 s for a new dialog element and reports success or `no-modal`.

The file is passed through unchanged, including `METHOD:REQUEST`; Proton's importer accepts invitation files.

The content script is declared in the manifest and is also injectable on demand through `scripting.executeScript`; a `window.__pcicsLoaded` guard makes double injection harmless.

## Failure reasons

| Reason | Raised by | Cause |
| --- | --- | --- |
| `no-contact` | background | The content script never answered. |
| `no-calendar` | content | The grid never appeared (not signed in, different view, UI change). |
| `no-modal` | content | Drop dispatched but no dialog opened (drop zone disabled, UI change). |

On any failure the user gets a notification and a "save as" prompt for the `.ics`.

## Things to verify when Proton changes its UI

- the grid selectors in `content.js` (`GRID`);
- the dialog selector (`MODAL`);
- that the main view still accepts dropped files.
