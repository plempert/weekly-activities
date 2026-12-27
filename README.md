# My Week

A small installable web app that lists your recurring weekly activities by day. Plain HTML, CSS and JavaScript, with no
build step. Styled to match [groups-directory](https://github.com/plempert/groups-directory).

Live at https://plempert.github.io/weekly-activities/. Pushing to `main` updates it.

Run it locally:

```bash
python3 -m http.server 8124 --bind 127.0.0.1
```

Then open http://localhost:8124.

To use it on a phone, put these files on any static host with HTTPS, open the address on the phone and choose
**Add to Home Screen**. Activities are stored in that browser only; use "Save a backup" and "Restore a backup" to move them.
