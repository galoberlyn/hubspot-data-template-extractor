# Prompt Template Copier

A Chrome extension for saving reusable prompt templates, copying a detail from
any web page, and applying the filled-in template into a text field on
another tab.

## How it works

1. Open the extension and create a template, e.g.
   `Hi {{name}}, following up at {{email}} / {{phone}}.` Each `{{placeholder}}`
   token maps to a known field (see below) and gets replaced with whatever
   was last copied for that field.
2. Go to a tab that has any of the known fields on it and click **Copy
   details from this page**. The extension reads each known field it can
   find and saves the values, keyed by field name.
3. Go to another tab, click into the text field/input you want to fill, open
   the extension, and click **Apply** on a template. Every `{{placeholder}}`
   is replaced with its matching copied value and the result is inserted
   into whatever input, textarea, or content-editable field was last focused
   on that page.

Templates and copied field values are stored locally via
`chrome.storage.local` — nothing leaves your browser. Copying on one page
merges into previously copied values, so you can gather `{{name}}` from one
page and `{{phone}}` from another before applying.

## Known fields

Field name → selector mappings live in `FIELD_SELECTORS` at the top of
`popup.js`:

| Placeholder | Selector |
| --- | --- |
| `{{name}}` | `[data-test-id="highlight-record-label"]` |
| `{{email}}` | `[data-test-id="multiple-email-input"]` |
| `{{phone}}` | `[data-selenium-test="property-input-phone"]` |
| `{{address}}` | `[data-selenium-test="property-input-address"]` |
| `{{city}}` | `[data-selenium-test="property-input-city"]` |
| `{{company}}` (optional) | `[data-selenium-test="company-chicklet-domain"]` |

To support another field, add a new `key: { selector }` entry to that
object — no other code changes needed. The extractor reads `.value` for
`<input>`/`<textarea>` elements and `innerText`/`textContent` for everything
else. Mark a field `{ selector, optional: true }` if it won't always be
present — Apply will fill it in with an empty string instead of blocking
when no value has been copied for it, unlike required fields.

## Install (load unpacked, for local development)

1. Download or clone this folder to your machine.
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked**.
5. Select this project folder (the one containing `manifest.json`).
6. The extension icon should now appear in your toolbar. Click the puzzle
   piece icon in the toolbar and pin it for easy access.

To pick up changes after editing the code, go back to `chrome://extensions`
and click the refresh icon on the extension's card.

## Usage notes

- **Copy details**: reads every field in `FIELD_SELECTORS` it can find on
  the active tab and stores each trimmed value under its field name. Fields
  not present on the current page are left untouched in storage (not
  cleared).
- **Apply**: before clicking Apply, click into the input/textarea/editable
  field on the target page so it has focus — the extension fills whatever
  field was last focused when you opened the popup. If a template uses a
  placeholder with no copied value yet, Apply is blocked with an error
  naming the missing field(s).
- Placeholders use the syntax `{{fieldName}}` and must match a key in
  `FIELD_SELECTORS` (e.g. `{{name}}`, `{{email}}`, `{{phone}}`).
- Templates can be created, edited, and deleted from the popup at any time.

## Permissions

- `storage` — save templates and copied field values.
- `activeTab` + `scripting` — read the target element and insert text into
  the page only when you click a button in the popup (no background page
  access, no always-on content script).

## File structure

```
manifest.json   Extension manifest (Manifest V3)
popup.html      Popup UI markup
popup.css       Popup UI styling
popup.js        Popup logic: template CRUD, copy/apply actions
README.md       This file
```
