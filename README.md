# Quire — your reading journal

A calm, animated reading journal that runs in the browser and installs like an app on your phone or computer. No account, no server: everything is saved privately on the device.

## Run it on your computer

```bash
node server.js
```

Then open http://localhost:5180. In Chrome or Edge you can click the install icon in the address bar to get a desktop app.

## Put it on your phone

Phones only install web apps that are served over **https**, so host the `app` folder somewhere free:

- **Netlify Drop**: go to https://app.netlify.com/drop and drag the `app` folder onto the page. You get an https link right away.
- **GitHub Pages** or **Cloudflare Pages**: upload the `app` folder as a static site.

Then open the link on your phone:

- **Android (Chrome)**: menu ⋮ → *Install app* (or *Add to Home screen*).
- **iPhone (Safari)**: Share button → *Add to Home Screen*.

It opens full-screen with its own icon and works offline.

## Sync between your phone and computer

Quire can keep every device in step through a private (secret) GitHub Gist. It's free and there's no server to run.

1. Sign in to GitHub (or create a free account).
2. Open **Settings → Sync between devices** and follow the **Create a sync code** link. It opens GitHub with the "gist" permission already ticked. Generate the token and copy it.
3. Paste the code and press **Connect**.
4. On your other device, open the same section and paste the code, or use **Link another device** to show a QR code and scan it.

After that, changes sync automatically a few seconds after you make them and whenever you open the app. Both devices can be edited: the newest change to each book wins, and deletions carry over.

The sync code stays on your devices. Anyone holding it can read and change your Quire data, so keep it private. You can revoke it any time at github.com/settings/tokens.

Without sync, use **Settings → Back up (JSON)** on one device and **Restore backup** on the other.

## What's inside

| Area | Features |
|---|---|
| Home | Currently-reading carousel with progress and time left, reading streak, today's minutes ring, yearly goal pace, up next, library due dates, quote of the day, recently finished |
| Library | 3D bookshelf (spines coloured from each cover), cover gallery, spreadsheet-style tracker; shelves for Reading / Up next / Finished / Wishlist / Paused / DNF; search; filters by genre, rating, year, format, source, mood; rainbow sort |
| Book page | Floating 3D book, one-tap shelf changes, progress ring, half-star ratings, spice level, pace, moods, review journal, quotes & thoughts, characters, reading sessions, series, source, price, dates, library due date, rereads, content warnings, custom cover |
| Reading session | Focus timer with session goals, animated candle, synthesised ambient sounds (rain, fireplace, café, waves, night), keeps the screen awake, logs pages, a reaction and a note |
| Planner | Reading calendar (finish-day covers and reading heat), monthly wrap-up with book of the month, monthly TBR, reading bingo, TBR jar with prompt cards, wishlist with prices, priority and monthly book budget, library loans, series tracker, quote journal, reading log |
| Stats | Goal ring, pages, hours, average rating, streaks, pages per hour, money spent, books/pages per month, genres, formats, moods, ratings, pace, reading heatmap, highlights |
| What should I read? | **Match my mood**: pick how you want to feel, plus length and format, and get ranked picks from your own TBR with the reasons ("you loved Pride and Prejudice", "short", "library copy due soon"). **Discover new**: more from authors you rated highly, popular books in your favourite genres, and what's trending, skipping books you already own. Add to Up next or Wishlist in one tap |
| Recap stories | Animated year and month recaps (books, pages, hours, top genre, moods, favourite read, busiest month, streaks, cover collage), saved or shared as a 1080×1920 image. From Stats, the Planner's monthly wrap-up, or Home in December and January |
| Finish-by plans | Pick a finish date for a book and get a daily page (or minute) target. Today's progress shows on the book page and the Home reading card |
| Shelves & challenges | Your own shelves (Comfort reads, Book club…) as Library filters. Challenges like "5 classics" or "3 books over 500 pages" fill in automatically as you finish books, with a celebration when one completes |
| Sync | Automatic sync between phone and computer through a private GitHub Gist, with QR linking |
| Settings | 6 themes (AMOLED black default, Espresso, Forest, Paper, Sage, Rosé), goals, budget, currency, your own genres/formats/sources, motion toggle, JSON backup/restore, CSV export, Goodreads & StoryGraph CSV import, sample library |

Book search uses Open Library (free, no key). Google Books results are added when Google allows them. For reliable Google results, add a free API key in **Settings → Book search**.
