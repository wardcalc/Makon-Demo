# Makon demo (concept)

Concept demo of a hostel-delivery shopping app for students near Makon Mega Market, Bukhara.
Not the official Makon app. No real payments.

- `/` buyer app
- `/staff` staff app (PIN)
- `/api/orders` shared order service (Vercel Function + private Vercel Blob store)

Setup on Vercel (free Hobby plan): import this repo, add environment variable `STAFF_PIN` (6 digits),
then Storage > Create > Blob (Private) and connect it to the project, then redeploy.
