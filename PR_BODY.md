Title: Cover every day up to the visitor's yesterday, show every month, run lighter and redo the look
Base: main. Head: feat/ui-dates-perf.

## Summary

The report now covers 1 January through the visitor's last complete day, shows every month and day, runs lighter on a phone, has a new soundtrack and a new look.

```
browser                         server
localDateString() ──?today=──▶  clampVisitorDate(raw, now)   (server UTC date ±1 day)
                                windowForVisitorDate(today)  (null on 1 Jan: 409 YEAR_NOT_STARTED)
                                cache key = username + end of last day (+ ":partial" while that day still runs in UTC)
card / OG ──same ?today=──────▶ same key, so story, card and link preview agree
```

`shared/reportingWindow.ts` is the one owner of "the visitor's last complete day". The contract gains `reporting.through` and `reporting.elapsedDays`. There was no 365 divisor anywhere, so nothing to change there. The old client `getReportingWindow` was dead code and is gone.

### Grilling, with the answers I took

1. Whose day is it? The visitor's own date, sent as `?today=YYYY-MM-DD`. The report ends the day before.
2. The date is untrusted. It must be a real YYYY-MM-DD and is clamped to the server UTC date ±1 day (UTC-12 to UTC+14). Junk becomes the server date.
3. What does GitHub do with days? Its docs say `from` and `to` are inclusive instants and say nothing about time zones. Calendar days are UTC dates in practice. I keep that: the end day is the visitor's date label, GitHub's day edges stay UTC, and `to` is capped at now so GitHub is never asked about the future.
4. Cache key? It holds the end day, not the fixed year. A report cut off at the current instant (visitor ahead of UTC) gets its own `:partial` key and a 5 minute CDN lifetime. An Opus review found that case.
5. Card and OG? Both read `?today=`. OG with no date (a link bot) checks today, +1 and -1 on the server clock.
6. 1 January of the reporting year? No complete day. The client shows "Your year starts tomorrow" without a request, and the API answers 409.
7. Next year onward? Full year, `isYearToDate` false.
8. Days after yesterday? Dashed "not yet" cells, months say "Not yet". Never a zero.
9. Labels? "Jan 1 to Dec 17".
10. Music? Same pre-render design, better hook, drums, bass, lifts on slides 2 and 3, bigger finale. No audio files.
11. Which design? Five branches, one Opus judge, winner merged.

### Time zones tested (fake clock)

Tests cover 30 Nov, 18 Dec, 31 Dec late evening, 1 Jan next year and 1 Jan of the reporting year for UTC+14, UTC-12 and India (UTC+5:30). Example: at 2026-12-18 10:00Z India sees data through Dec 17, UTC+14 through Dec 18, UTC-12 through Dec 16.

## Evidence

- **Before:** `contributionsCollection` ended at the server's current instant. A report cached for 12 hours kept a stale end day, and future months drew as zero bars.
  **After:** end day in the cache key, 12 months always drawn, future ones dashed. 422 unit tests, 15 e2e tests, lint, typecheck and build pass. A real-code script (`tsx`) confirmed: two calls for one end day make one fetch, the next day refetches, the OG peek finds the story's entry, 1 Jan has no window.

### Speed (Playwright, 390x844, 4x CPU, production build, mocked API, median of 3)

| | Before | After |
|---|---|---|
| Time to first slide | 619 ms | 614 ms |
| Long tasks over 50 ms | 18, 3110 ms | 19, 1277 ms |
| Worst long task | 573 ms | 111 ms |
| Long tasks during slide changes | 12, 2258 ms | 14, 928 ms |
| Frames over 24 ms during slide changes | 27 | 30 |
| Worst frame | 600 ms | 100 ms |
| Entry JS raw / gzip | 539,811 / 171,944 | 533,304 / 169,800 |
| Soundtrack chunk (lazy) | in entry | 13,899 / 4,781 |
| API, warm cache | 0.91 ms | 0.98 ms |
| Nodes on the year grid slide | 812 | 445 |

Dropped frames did not improve with sound on. The soundtrack now renders in small steps spread over the run, so more frames lose a little instead of a few losing a lot. With sound off that count was 8 in the earlier run. Each loop still costs one 55 to 65 ms task from convolver setup. Biggest wins: no 570 ms freeze, half the long-task time, clip-path wipes and per-cell SVG animations gone, count-up writes to the text node.

### Before and after, 390 wide unless noted

| Screen | Before | After |
|---|---|---|
| Landing 390 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/landing-390.png" width="150"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/landing-390.png" width="150"> |
| Slide 1 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/slide-1.png" width="150"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/slide-1.png" width="150"> |
| Slide 2 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/slide-2.png" width="150"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/slide-2.png" width="150"> |
| Slide 3 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/slide-3.png" width="150"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/slide-3.png" width="150"> |
| Slide 4 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/slide-4.png" width="150"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/slide-4.png" width="150"> |
| Slide 5 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/slide-5.png" width="150"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/slide-5.png" width="150"> |
| Slide 6 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/slide-6.png" width="150"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/slide-6.png" width="150"> |
| Slide 7 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/slide-7.png" width="150"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/slide-7.png" width="150"> |
| Slide 8 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/slide-8.png" width="150"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/slide-8.png" width="150"> |
| Landing 768 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/landing-768.png" width="260"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/landing-768.png" width="260"> |
| Landing 1440 | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/before/landing-1440.png" width="380"> | <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/after/landing-1440.png" width="380"> |

### Five designs

**poster (winner)**, branch `design/1-poster`. Flat full-bleed colour blocks (red, sun, blue, white) and one giant condensed Archivo number per slide. Blocks wipe off with scaleX, numbers slam in.

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-1-poster/slide-1.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-1-poster/slide-2.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-1-poster/slide-4.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-1-poster/slide-8.png" width="90">

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-1-poster/story.gif" width="240">

**neon night**, branch `design/2-neon-night`. Violet and blue grounds, cyan and magenta light, Martian Mono numerals. Bars and numerals pulse on the 536 ms beat.

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-2-neon-night/slide-1.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-2-neon-night/slide-2.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-2-neon-night/slide-4.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-2-neon-night/slide-8.png" width="90">

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-2-neon-night/story.gif" width="240">

**paper collage**, branch `design/3-paper-collage`. Torn pastel scraps on a kraft-grey board, Instrument Serif italic, grain. Stop-motion movement with steps().

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-3-paper-collage/slide-1.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-3-paper-collage/slide-2.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-3-paper-collage/slide-4.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-3-paper-collage/slide-8.png" width="90">

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-3-paper-collage/story.gif" width="240">

**data art**, branch `design/4-data-art`. The contribution grid is the art on every slide, one teal-to-lime ramp, Martian Mono. Columns of cells sweep in.

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-4-data-art/slide-1.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-4-data-art/slide-2.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-4-data-art/slide-4.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-4-data-art/slide-8.png" width="90">

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-4-data-art/story.gif" width="240">

**minimal mono**, branch `design/5-minimal-mono`. White and black fields that alternate, one electric blue accent, wide thin Archivo numerals. Fades and count-ups only.

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-5-minimal-mono/slide-1.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-5-minimal-mono/slide-2.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-5-minimal-mono/slide-4.png" width="90"> <img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-5-minimal-mono/slide-8.png" width="90">

<img src="https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/design-5-minimal-mono/story.gif" width="240">

Side by side: [landing](https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/compare/landing-390.png), [slide 1](https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/compare/slide-1.png), [slide 4](https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/compare/slide-4.png), [finale](https://raw.githubusercontent.com/Visalan-H/git-wrapped/pr-media/ui-dates-perf/compare/slide-8.png).

The Opus judge ranked poster first: every slide is one confident colour field with one huge stat, which is the share-worthy feel. It named three flaws; all three are fixed on the merged branch (rhythm slide stacked two stats, low-contrast bar tracks and heat levels, small finale text). Swapping designs later means merging another `design/*` branch over the shared files.

## Merge Danger

**Door:** one-way for cache keys, two-way for everything else.
**Blast Radius:** wide. Every story screen, the card and the OG image change.

- Cache schema moves to version 3 and keys change, so the first visitors after deploy refetch from GitHub.
- New API field `through` and `elapsedDays` and error `YEAR_NOT_STARTED`. Deploy the server and client together, since the client schema is strict.
- Soundtrack and design are the only places a taste call lives.

### Not verified

- I did not listen to the music. Only tests and node counts back it.
- I did not see a Vercel preview, and I did not trigger one.
- GitHub's time zone for calendar days is not documented; UTC is from observed behaviour and the existing code.
- The card can end one day later than the story if someone opens the story before midnight and shares after it.
- The OG image still uses the old fonts; only its colours moved to the poster palette.
- Neon night screenshots were retaken once after a timing slip; the other four were not re-checked after the final merge.
- Media is in branch `pr-media/ui-dates-perf`, not in this branch. Delete it after merge.
