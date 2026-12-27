# NTProxy 5.0

QR attendance for IIIT Surat. Students scan on their phone, professors run the class, admins manage everyone.

Node 22 or newer and PostgreSQL. `npm ci`, then `npm start`.

- Settings come from `.env`, which is never committed. Never test against the live database.
- Tests: `npm test`. The server tests also need `TEST_DATABASE_URL`, a local database whose name contains "test". They erase it.
- `schema.sql` creates an empty database. Attendance changes only through its `mark()` function, which keeps the history.
- A session counts once it has ended and someone was present, unless its professor or an admin archived it or counted it by hand. That one rule is in `lib/sessions.js`, and every page and spreadsheet uses it.
- `MIN_ATTENDANCE` is the college's minimum percentage, 75 if left out. Students see how many sessions they can still miss.
- Sign-in emails: `MAIL_FROM`, `SES_ACCESS_KEY_ID`, `SES_SECRET_ACCESS_KEY` and `SES_REGION` (Mumbai, `ap-south-1`, if left out). Each email gets three tries. With `RESEND_API_KEY` also set, Resend takes over if SES can't send. `MAIL_PER_SECOND` is 10 if left out; keep it under the limit SES shows for the account.
- `scripts/` holds practice tools and is not in the repo.
