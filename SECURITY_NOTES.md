# PetAlong — security update, 6 Dec 2026

## Database (Supabase)
- Row Level Security on listings, messages, reports, profiles.
- Trust badges (Facebook connected, Phone verified, rating) are set only by the server, never by the browser.
- Users read only their own messages; reports are visible only in the dashboard.
- Anti-spam: max 5 listings per day, 30 messages per 10 minutes.
- Pet photos: public read; each user can upload only into their own folder. Anonymous uploads are blocked.

## API (Vercel)
- `/api/send-code`: SMS only to US/Canada numbers, requests only from petalonggo.com.
- `/api/verify-code`, `/api/verify-fb`: verification is checked on the server and saved to `profiles`.

## Required Vercel environment variables
`REACT_APP_SUPABASE_URL`, `REACT_APP_SUPABASE_ANON_KEY`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SID`, `SUPABASE_SERVICE_ROLE_KEY`, `FB_APP_ID`, `FB_APP_SECRET`.
Secret values live only in Vercel. Never put them in code.

## Note
Supabase legacy API keys retire in early 2027. Before then, create a new secret key in Supabase → Settings → API Keys and replace `SUPABASE_SERVICE_ROLE_KEY` in Vercel.
