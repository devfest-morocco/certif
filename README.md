# DevFest Morocco 2026 · Certificates

Static site: participants enter their name + registration email → preview → download PDF/PNG,
add to LinkedIn. Each certificate has a unique ID and a QR code pointing to `verify.html?id=…`.

## 1. Load the real attendee list
Export attendees from gdg.community.dev (Event → Attendees → Export CSV), then:

    node tools/build-participants.mjs ~/Downloads/attendees.csv --checked-in-only

(drop `--checked-in-only` to include everyone who registered, not only people scanned at the door).
This overwrites `site/data/participants.json` (it currently holds 3 demo people).
Works with Bevy / Google Forms / Excel CSVs: it looks for "Email" + "First/Last Name" or "Name" columns.

⚠️ Keep `tools/.salt` — it makes the IDs stable. Re-running with the same salt keeps every
already-issued ID valid (e.g. when you add late attendees). Never upload `tools/`.

## 2. Test locally
    cd site && python3 -m http.server 8000    →  http://localhost:8000
Demo: any name + salma@example.com

## 3. Deploy (only the `site/` folder)
- Netlify: drag the `site` folder onto https://app.netlify.com/drop
- Vercel: `cd site && npx vercel --prod`
- GitHub Pages: push `site/` contents to a repo, enable Pages

Deploy BEFORE sharing the link: the QR code uses the URL the participant generated from,
so certificates generated on localhost point to localhost.

## Notes
- Name: the typed spelling is kept if it shares a word with the registered name (accents/case
  ignored); otherwise the registered name is used. Verification always shows the registered name.
- Privacy: the public JSON holds names + sha256(email) + ID, no plain emails.
- Edit event text/date in `site/cert.js` (EVENT + body text), design in `drawCertificate`.
