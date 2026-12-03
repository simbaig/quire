# Setting up Quire accounts (Supabase)

Quire's sign-up, library sync and ebook storage run on a free Supabase project that you own.
This takes about five minutes and only has to be done once.

## 1. Create the project

1. Go to <https://supabase.com> and sign up (GitHub sign-in is fine), then **New project**.
2. Pick any name (for example `quire`), set a database password (keep it somewhere safe;
   Quire never needs it) and the region closest to you. Wait for the project to finish starting.

## 2. Create the tables and the ebook bucket

1. In the left sidebar open **SQL Editor** → **New query**.
2. Paste everything from [`setup.sql`](setup.sql) and press **Run**. It should finish with
   "Success. No rows returned".

## 3. Tell Supabase where Quire lives

**Authentication → URL Configuration**:

- **Site URL**: `https://simbaig.github.io/quire/`
- **Redirect URLs** → add both:
  - `https://simbaig.github.io/quire/**`
  - `http://localhost:5180/**`

These are the pages the "confirm your email" and "reset password" links open.

Email + password sign-in is on by default (**Authentication → Sign In / Providers → Email**).
New accounts get a confirmation email first; Supabase's built-in mailer sends only a few emails
an hour, which is plenty for personal use.

## 4. Send Claude the two public values

**Project Settings → API Keys** (or the **Connect** button at the top):

- **Project URL**, like `https://abcdefghijklm.supabase.co`
- **Publishable key** (starts with `sb_publishable_`), or the legacy **anon public** key

Both are meant to be public: they go into the app's code, and the row-level security rules from
`setup.sql` make sure each account can only read and change its own library and files.
**Never** share the `service_role` / secret key.

## Free plan notes

- 50,000 monthly users, 500 MB database, 1 GB file storage, files up to 50 MB each.
- A free project is paused after a week with no activity; open the Supabase dashboard and
  press **Restore** to wake it. Using Quire regularly keeps it awake.
