# Makon demo (concept)

Concept demo of a hostel-delivery shopping app for students near Makon Mega Market, Bukhara.
Not the official Makon app. No real payments.

- `/` buyer app
- `/staff` (or `/admin`) staff app, PIN 1234
- `/api/orders` shared order service (Vercel Function + private Vercel Blob store)

Setup on Vercel (free Hobby plan): import this repo, 
optionally Storage > Create > Blob (Private) to keep orders permanently. Staff PIN is 1234 unless `STAFF_PIN` is set.
