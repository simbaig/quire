# Quire — your reading journal

A calm, animated reading journal that runs in the browser and installs like an app on your phone or computer. No account needed: everything is saved privately on the device, and an optional account syncs it between your devices.

## Run it on your computer

```bash
node server.js
```

Then open http://localhost:5180. In Chrome or Edge you can click the install icon in the address bar to get a desktop app.

## Put it on your phone

Quire is live at **https://simbaig.github.io/quire/**. It's published by GitHub Pages: every push to `main` runs `.github/workflows/pages.yml`, which publishes the `app` folder. Updates appear about a minute after you push.

Open that link on your phone:

- **Android (Chrome)**: menu ⋮ → *Install app* (or *Add to Home screen*).
- **iPhone (Safari)**: Share button → *Add to Home Screen*.

It opens full-screen with its own icon and works offline.

## Accounts and sync

Sign up in **Settings → Account** with an email and password. Your library, reading progress and uploaded
ebooks then follow you to every device you sign in on: changes upload a second after you make them, and
each device pulls the others' changes when it opens and every 30 seconds while open. Both devices can be
edited: the newest change to each book wins, and deletions carry over. Without an account, Quire keeps
everything on one device and works fully offline.

Accounts run on a free [Supabase](https://supabase.com) project. Setting one up is in
[supabase/README.md](supabase/README.md); the project's public URL and publishable key live in
`app/js/config.js`.

## Reading ebooks

Upload ebooks from **Add book**, the **Upload** button in the Library, a book's **Attach an ebook file**,
or by dropping files anywhere on the page. Quire reads **EPUB, PDF, MOBI, AZW3/KF8, FB2, CBZ and TXT**
(DRM-protected files can't be opened). Title, author and cover come from inside the file, or the file is
attached to a matching book already in your library.

The reader remembers where you stopped, moves the book to Reading, keeps the page count and progress up
to date, and logs each reading session for your stats and streaks. Files are stored on the device; when
you're signed in they're also saved to your account (up to 50 MB each on the free plan) and download the
first time you open the book elsewhere.

### In the reader

- **Turning pages on a computer:** click the left or right side of the page (the middle shows or hides
  the bars), scroll with a mouse wheel or trackpad (one notch or one swipe is one page), or use the
  keyboard. A double-click on a word selects it without turning the page.
- **Highlights and notes:** select text to highlight it in yellow, green, blue or pink, add a note, copy
  it, look it up, search for it or read it aloud from there. Highlights land in the book's quotes, and
  each one has **Open in book** to jump back to it.
- **Look up:** words go to a dictionary, and names, places and anything else go to Wikipedia. Save a
  word to your **vocabulary** (Planner → Words) and review it with flashcards; Home reminds you when
  words are due.
- **Search the book**, **bookmarks** (with a ribbon on the page), and **footnote pop-ups** that show the
  note without leaving the page.
- **Read aloud** with the browser's voices: the word being read is highlighted and the pages turn by
  themselves. Choose the voice and speed, skip back or ahead, and set a sleep timer.
- **Time left** in the chapter and the book, from your own reading pace. Chapter ticks on the position
  slider. After a jump (contents, search, a link) a **Back** pill takes you to where you were, and a
  jump never changes your saved page.
- **Type and page:** font, text size, line spacing, margins, alignment, one or two columns, page colours
  (theme, paper, sepia, grey, night), brightness, pages or scrolling, full screen, and for PDFs and
  comics fit-to-page or fit-to-width plus a dark mode.
- **Contents, highlights and bookmarks** in one side panel, and **Export notes** as Markdown.
- **Kindle highlights:** Settings → Import Kindle highlights takes the `My Clippings.txt` file from your
  Kindle and puts each highlight and note into the matching book's quotes, adding the books you don't
  have yet.

| Key | Does |
|---|---|
| → · Space · Page Down | Next page |
| ← · Shift+Space · Page Up | Previous page |
| [ · ] | Previous or next chapter |
| T · N · B | Contents · Highlights and notes · Bookmark this page |
| / · Ctrl+F | Search the book |
| A · + · − | Type and page · Text size |
| R · F · H | Read aloud or pause · Full screen · Hide the bars |
| Esc · ? | Close the book · All shortcuts |

**Your book and its ebook stay on the same page.** Your book's page count is the shared measure. The
ebook's position is mapped onto it, using the publisher's print page numbers when the ebook has them, and
otherwise only the main text (cover, contents and previews of other books don't count). If it's ever off,
tap the page number in the reader and type the page you're on; each match makes it more exact.

**Time read:** when you update pages without typing the minutes, Quire estimates them from your reading
pace (about 1.5 minutes a page until it knows yours), so the daily goal and your stats keep counting.

**Ebooks you don't want uploaded:** link a folder of ebooks on your computer (Chrome and Edge read them
from the folder directly) or add a folder in other browsers (copied to that device only). Either way they're
never uploaded. Single ebooks can be kept on one device from their menu, and saving uploaded ebooks to your
account can be switched off on the Account page.

The reader is built on [foliate-js](https://github.com/johnfactotum/foliate-js) (MIT), vendored in
`app/vendor/foliate-js`.

## What's inside

| Area | Features |
|---|---|
| Home | Currently-reading carousel with one-tap page updates, progress and time left, reading streak, today's minutes ring, yearly goal pace, up next, library due dates, quote of the day, recently finished |
| Library | 3D bookshelf (spines coloured from each cover), cover gallery, spreadsheet-style tracker; shelves for Reading / Up next / Finished / Wishlist / Paused / DNF; search; filters by genre, rating, year, format, source, mood; rainbow sort |
| Book page | Floating 3D book, one-tap shelf changes, add your own genres, formats and sources right where you pick them, progress ring, half-star ratings, spice level, pace, moods, review journal, quotes & thoughts, characters, reading history, series, source, price, dates, library due date, rereads, content warnings, custom cover |
| Planner | Reading calendar (finish-day covers and reading heat), monthly wrap-up with book of the month, monthly TBR, reading bingo, TBR jar with prompt cards, wishlist with prices, priority and monthly book budget, library loans, series tracker, quote journal, reading log |
| Stats | Goal ring, pages, hours, average rating, streaks, pages per hour, money spent, books/pages per month, genres, formats, moods, ratings, pace, reading heatmap, highlights |
| What should I read? | **Match my mood**: pick how you want to feel, plus length and format, and get ranked picks from your own TBR with the reasons ("you loved Pride and Prejudice", "short", "library copy due soon"). **Discover new**: more from authors you rated highly, popular books in your favourite genres, and what's trending, skipping books you already own. Add to Up next or Wishlist in one tap |
| Recap stories | Animated year and month recaps (books, pages, hours, top genre, moods, favourite read, busiest month, streaks, cover collage), saved or shared as a 1080×1920 image. From Stats, the Planner's monthly wrap-up, or Home in December and January |
| Finish-by plans | Pick a finish date for a book and get a daily page (or minute) target. Today's progress shows on the book page and the Home reading card |
| Shelves & challenges | Your own shelves (Comfort reads, Book club…) as Library filters. Challenges like "5 classics" or "3 books over 500 pages" fill in automatically as you finish books, with a celebration when one completes |
| Ebooks | Upload and read EPUB, PDF, MOBI, AZW3, FB2, CBZ and TXT in the built-in reader, or read them from a folder on your computer; click, scroll or key page turns, highlights in 4 colours with notes, look up, search, bookmarks, footnote pop-ups, read aloud with a sleep timer, time left, Markdown notes export; progress, position and sessions saved automatically |
| Vocabulary | Words you looked up while reading, with the sentence they came from, and flashcards that bring them back when they're due |
| Editions | Your book and its ebook kept on the same page: print page numbers, main-text alignment and "match my page" |
| Accounts | Email and password sign-up; library and ebooks sync across devices through Supabase |
| Settings | 5 brand themes (Nothing default, Spotify, Teenage Engineering, Gumroad, Windows 95), goals, budget, currency, motion toggle, JSON backup/restore, CSV export, Goodreads & StoryGraph CSV import, Kindle highlights import, sample library |

Book search uses Open Library (free, no key). Google Books results are added when Google allows them. For reliable Google results, add a free API key in **Settings → Book search**.
