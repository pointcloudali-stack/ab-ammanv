# Amman Vision dashboards

Open `index.html` in a browser (internet required: Tailwind, Chart.js, SheetJS, fonts, Firebase load from CDNs).
Each app also opens on its own.

```
index.html, css/launcher.css, js/launcher.js   two-tab launcher
leads-dashboard/                               real-estate leads dashboard
rental-system/                                 rental management & finance 2027
  index.html            markup only
  css/styles.css        custom styles
  js/tailwind-config.js theme colors and fonts
  js/data.js            initial data (edit data here)
  js/app.js             application logic
```
Notes
- localStorage keys and data formats are unchanged, so existing saved data keeps loading.
- The Firebase module in `rental-system/index.html` stays inline on purpose: browsers block
  external ES-module files when a page is opened straight from disk (file://).

## Login (leads dashboard)
Adding, editing and deleting plots/leads asks for a username and password (once per browser session).
Viewing needs no login. Default: user `admin`, password `AmmanVision@2026`.
To change them, edit `AUTH_CONFIG` in `leads-dashboard/js/auth.js` (username + hash from `hashCredentials(user, pass)`),
or ask for the new values to be set. This is a client-side lock, not server-side security.

## Rental system
The admin password lock and the e-mail notification feature were removed; all actions are always available.

## Update: one shared login for both apps
`shared/auth.js` is used by both apps: one username/password unlocks add/edit/delete in the leads dashboard AND the rental
system; logging in or out in one applies to the other. Each app has a login/logout button in its header.
The old rental admin password (AV2027) is gone. `shared/whatsapp.js` holds the phone/WhatsApp helpers used by both apps.
Rental WhatsApp: editable reminder message, a button next to every phone number, and a "send to all" list (Upcoming tab).
