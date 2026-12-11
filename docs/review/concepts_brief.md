# Web Match-Attendance Tracker (working name: Groundhopper v2)

* **Author:** Chester Sheu
* **Date:** 2026-12-07 (first written 2026-12-06)

## Overview

A public website where football fans log the matches they went to in person.
From those logs the site builds a list and map of the grounds (stadiums) each
fan has visited, basic stats (matches, grounds, goals seen), and a profile page
the fan can share as a link.

Apps in this category already exist, such as Futbology, but they are mobile-only.
No web version turned up in a search on 2026-12-06. That search was not
exhaustive, and the gap could close at any time.

**Who it is for:** first, the author, who will use it to log their own
matches. Second, employers looking at it as a portfolio project. The general
public comes later. That order sets the priorities: it has to work, it has to be
something the author actually uses, and the code has to be good enough to show.

**Hard constraints:**

* One developer. No tech stack chosen yet.
* $0 a month for data and hosting.
* The public product must not use the competitor's name, branding or data.
  "Groundhopper" was Futbology's former app name, so the public product needs a
  different name. The folder name can stay.

**Where the web is stronger than an app:** public profile pages that anyone can
open from a link without installing anything and that search engines can index,
and a large screen for filling in years of past matches. **Where it is weaker:**
logging at the stadium on a phone with bad signal. A website you can install to
the home screen helps, but it is clunkier than a native app.

## Analysis

Seven independent reviewers each looked at the concept from one angle. Their
findings are combined below. The reviewers had no web access, so any claim
about a vendor's free tier, terms or coverage is from memory and **must be
checked** before design.

### The main finding: this is two products, and only one of them is needed

The concept as stated combines:

1. **A personal attendance log.** This is where the value is.
2. **A fixtures data platform.** Two APIs, 13 leagues, a nightly sync, and
   matching the same team or match across several sources.

All three success criteria can be met with the first product plus **one**
well-built data integration. Most of the risk and work comes from the second.
The number of API calls is not the problem: a nightly sync needs about 15–25
calls, well inside both free tiers. The real problems are below.

**Author's response (2026-12-07):** the second product is cut down to one
source. The site looks a match up from football-data.org at the moment the
user logs it, instead of syncing leagues every night. Argentina, MLS, Liga MX,
Belgium and Turkey are manual entry only, and API-Football is dropped. Blocker
1 below is therefore closed, and Blocker 4 and the sync risks are much smaller.
The new risks this creates are under "Looking matches up at logging time."

### Blockers: settle these before designing

**1. (Closed: API-Football dropped; those five leagues are manual only.)
API-Football's free plan may not include the current season.** Several
reviewers recall that since about 2023 the free plan only serves a fixed set of
past seasons. If that is still true, Argentina, MLS, Liga MX, Belgium and
Turkey have no automated source. The failure is easy to miss: API-Football
reports errors inside a normal "200 OK" response, so code that only checks the
status code thinks it worked. *Check:* make one request with a free key for a
current-season fixture list and read the `errors` field in the response.

**2. Nobody has read the data licences.** Free API plans are usually for
non-commercial use, and may require attribution or forbid republishing the
data. In the UK and EU, fixture lists have a history of legal disputes.
Building a public page that lists fixtures or results, or committing API data
to a public GitHub repo, would probably count as republishing. *Safer design:*
show the public only each user's own attended matches, never a browsable
fixture list. Only put open data in the repo (Wikidata, openfootball). Record
which source every piece of data came from, so attribution is correct and one
source's data can be removed if needed. Add a "data sources" page.

**3. "Which ground was this match at?" can't be answered by assuming the home
team's current stadium.** The map is the main feature, and that shortcut is
often wrong:

* temporary homes: Spurs at Wembley 2017–19, Barcelona at Montjuïc 2023–25;
* moves: Arsenal from Highbury to the Emirates, Everton's new stadium in 2025;
* shared grounds: San Siro, Maracanã;
* neutral venues, such as play-off finals;
* sponsor renames;
* rebuilds on the same site, such as old and new Wembley.

No free source reliably gives venue plus coordinates for each match. *What the
design needs:*

* Each match stores its own ground, plus whether that came from the data
  provider, was guessed, or was confirmed by the user.
* A ground is a physical place with a stable ID. Its name can change over time
  without it becoming a new ground.
* Team-to-ground links have date ranges and are only used to suggest a default.
* The user can always change the ground.
* The author writes down a rule for when two venues count as the "same ground"
  (renamed, rebuilt, temporary home). This is a product decision, and
  groundhoppers argue about it.

**4. Matching the same team, ground or match across sources.** Different
sources spell names differently ("Man Utd" vs "Manchester United FC", Atlético
with and without the accent, Turkish dotted and dotless I) and use different
IDs. If a user's attendance points directly at one provider's match ID,
dropping that provider breaks their history. Importing the same match from two
sources creates a duplicate. *What the design needs:*

* The site's own IDs for everything.
* A single lookup table that maps each provider's ID to the site's own ID.
* A hand-checked list of team name variants in the repo, about 250 rows for
  these leagues.
* Automatic name matching only suggests links; it never creates records by
  itself.
* Duplicate check: same local date (± 1 day) and same two teams.
* User corrections are stored separately, so a later lookup never overwrites
  them.

With only one API and lookup at logging time, this shrinks a lot: the sources
are now football-data.org, Wikidata (teams and grounds) and manual entry. The
site's own IDs and the provider-ID lookup table are still needed, because
manual entries and looked-up matches must not create duplicates, and dropping
football-data.org later must not break anyone's history.

**5. (Decided 2026-12-07: one user, sign-in limited to an approved list.) One
user or open sign-up?** Open sign-up brings account management, spam,
privacy duties (GDPR for EU and UK users), moderation, and merging matches that
different users entered. None of that is needed for "the author uses it." The
reviewers mostly agreed on:

* a data model built for many users, with a user ID on every row from day one;
* running it for one user: sign in through Google or GitHub only, limited to an
  approved list;
* public profiles turned on by choice.

*A side effect for the portfolio:* with sign-in limited to approved accounts,
an employer can't try logging a match, which is the core feature. Employers
would see the public profile but not how the app is used. A cheap fix is a
**demo mode**: a visitor can try the logging flow in a sandbox that lives only
in their own browser and is never saved to the server. That shows the full
flow without opening sign-up or inviting spam.

**6. (Decided 2026-12-07: aimed at full-stack roles.) "Portfolio-quality" has
no definition.** A backend role, a frontend role
and a data role each point to a different smallest version. Without a target,
scope grows to cover everything, which is how 13 leagues got into version 1.
The author should write 3 or 4 checkable "done" criteria (candidates are listed
under Key Decisions).

*Risk with "full-stack":* it invites doing a bit of everything to the same
shallow level, which reads as average at both ends. A better signal is **one
deep part on each side**:

* **Backend depth:** the match and ground model, covering grounds that change
  name or move, the lookup with fallback, and duplicate prevention. Back it
  with an automated test suite of tricky real cases.
* **Frontend depth:** the phone logging flow (3 taps, works on a bad
  connection, falls back to manual entry) and the ground map.

Everything else (settings, account pages, admin tools) can stay plain.

### Major risks

* **Free hosting pauses, sleeps or expires.** As recalled: Supabase free
  projects pause after about a week without activity; Vercel's free plan is
  non-commercial only; GitHub turns off scheduled jobs in public repos after
  about 60 days without commits. An employer clicking a portfolio link and
  getting an error does real harm. With lookup at logging time there is no
  scheduled job, which removes the GitHub scheduled-job risk. *Response:*
  * Build public profile pages ahead of time as static files, so they load even
    if the database is asleep.
  * Use plain SQL with versioned migrations.
  * Keep the sign-in provider's user ID in a separate table.
  * Write down an exit plan for each free service.
* **A public profile is a dated record of where someone was.** It reveals home
  city, routines and when they are away. *Response:*
  * Private by default.
  * A public/private setting on each logged match.
  * An option to show only the month or year instead of the exact date.
  * An optional delay before new logs appear publicly.
  * Account deletion and data export from day one.
* **(Decided 2026-12-07: lookup at logging time.) A nightly sync of 13 leagues
  doesn't fit a log filled in after the fact.** One fan goes to perhaps 20–80
  matches a year, so most synced data would never be used. The reviewers'
  worries about silent sync failures (scheduled jobs switched off, seasons
  rolling over, alerts when no run happens) mostly go away, because there is no
  scheduled job.
* **Looking matches up at logging time: the new risks.**
  * *Logging depends on football-data.org being up.* If it is down or the
    request fails, the form must fall back to manual entry with what the user
    already typed kept, not show an error page.
  * *How far back the lookup works depends on the free plan.* If the free tier
    only serves recent seasons, older matches in covered leagues become manual
    entry too. That needs checking (see Checks), and the site should say
    plainly which leagues and seasons it can fill in automatically.
  * *The search needs a starting point.* The cheapest flow is: the user picks a
    date, the site asks football-data.org for that date's matches (believed to
    be one request covering all free competitions, still to be checked), and
    the user taps the right one. Searching by team without a date needs a local
    list of teams, which the Wikidata seed can provide.
  * *What is saved after the lookup.* The date, teams, score, status and ground
    are copied into the site's own database when the match is logged. After
    that the API is never needed for that match. Check the terms on keeping
    data this way.
  * *Score corrections.* A match logged soon after full time may later have its
    result changed (an awarded result, a correction). With no sync, the site
    won't notice. A manual "refresh from source" button is enough for v1.
  * *Errors hidden inside normal responses.* Treat an empty or malformed
    response as a failure, show it to the user, and record it, rather than
    saving an empty match.
  * *Request limit.* The free tier is believed to allow about 10 requests a
    minute. That's plenty for one user, as long as results are saved and the
    same date isn't fetched repeatedly.
* **Manual-only leagues need help so that entry isn't free typing.** For
  Argentina, MLS, Liga MX, Belgium and Turkey, the team and ground lists can
  still come from the Wikidata snapshot. Then manual entry means picking two
  teams from a list, picking or confirming the ground, and typing the score,
  not spelling club names by hand. Without this, manual entries for the same
  club drift into several spellings.
* **Manual entry is the main way data gets in, not a backup.** Groundhoppers go
  to lower-league, non-league, women's and friendly matches, and no free API
  covers those. The author also wants years of history. Design the manual path
  first:
  * search suggestions that ignore accents;
  * create a new ground by dropping a pin on a map;
  * allow partial records (unknown score, approximate date);
  * a "no results" screen that leads straight into manual entry.
* **Rules for counting.** Each of these needs a written rule:
  * abandoned, postponed, awarded and walkover matches;
  * extra-time goals (count them), shootout kicks (don't) and own goals (count
    them);
  * a fan who left early.

  *Response:*
  * Store a match status.
  * Store the score in parts: regular time, extra time, shootout.
  * Calculate stats when they are displayed, not stored, so corrections apply
    everywhere.
* **Time zones.** Evening matches in the Americas fall on the next day in UTC.
  Store kickoff in UTC plus the venue's time zone, and work out the local date
  from those.
* **Leave room for cups later without building them now.** Avoid choices that
  make cups hard to add later: a field that only allows "league," a single
  score column, a season stored as one year. Play-offs (EFL, Liga MX Liguilla,
  MLS Cup) already behave like cups inside "league only" scope. Decide whether
  version 1 includes them.
* **Historical data is thinner than it looks.** openfootball uses a custom text
  format with no IDs and almost no venues. Better ways to fill in history:
  * a CSV import of the author's own records;
  * a "season checklist": pick a club and season, tick the matches attended.

  Other possible sources, with licences not yet checked: football-data.co.uk
  CSVs, engsoccerdata (English results back to 1888), OpenLigaDB (Germany).
* **What an employer sees in the first 10 seconds.**
  * The home page shows the author's filled-in profile without logging in.
  * The repo runs without API keys: tests use saved API responses.
  * The README has a data-flow diagram and short notes on key decisions.
  * Go deep on one hard part, the data import and record matching, rather than
    building many shallow features.
* **Backups and export are the same feature.**
  * Free databases have little or no backup.
  * Build a JSON/CSV export and an import of the same format.
  * Test it: export, wipe, import, and check the stats match. That one feature
    covers disaster recovery, moving host, and users taking their data with
    them.
* **Maps cost money above a certain usage.** OpenStreetMap's public tile
  servers only allow light use, and free tiers from tile companies are often
  capped or non-commercial. Options, simplest first:
  1. a plain world map image with dots, which has no limits;
  2. OpenFreeMap (free, no key);
  3. a self-hosted map file.

  Group nearby dots together in cities with many grounds, like London or Buenos
  Aires.
* **Wikidata as a snapshot.** Wikidata is free to reuse, but small grounds
  often lack coordinates, and home-ground records often lack dates. Save a
  dated copy of the query results in the repo, and keep manual fixes in a
  separate file that survives a refresh.
* **Choose the public name before anything public exists.** That means before
  the repo name, the sign-in app setup or any shared link. Keep the name in one
  config value.

### The trade-offs and how to get out of them

The best possible outcome, as the reviewers described it:

* The author's match history is a small, portable set of records that the
  author owns outright.
* The public site is built from those records and served as static pages.
  When nobody is logging, nothing is running, so nothing can pause.
* Outside data is only used to fill in a match at the moment it is logged, and
  is never needed afterwards.
* If every API, database and host disappeared, every logged match and stat
  would still be correct and could be put back online in minutes.

| Trade-off | Way out |
| --- | --- |
| More leagues make logging easier, but add dependency, licence exposure and fragility | **Adopted:** look up data when a match is logged, not in bulk. The user's log is the source of truth; the API only fills in fields. |
| A public site is a better portfolio, but data licences restrict what can be shown | Show the public only each user's own matches. Use open data for anything public. Record the source of every field. |
| The site must always load, but free servers sleep | Build pages ahead of time on each new log. Viewing needs no server. |
| Full history wanted, but manual entry is tedious | CSV import, the season checklist, and partial records filled in later. |
| Impressive, but one developer | One deep, well-tested, documented part instead of many shallow ones. |
| Many users eventually, one user now | Data model ready for many users; run it for one. |
| APIs cover the top divisions, but groundhoppers go to lower leagues | Manual entry and user-added grounds come first; APIs only speed up the leagues they cover. |

## Goals vs. Non-Goals

* **In-Scope Goals:**
  * A website, usable on phone and desktop, that can be installed to a phone's
    home screen.
  * Log a match attended: look it up from football-data.org at logging time, or
    enter it by hand.
  * Manual entry for any match, including ones at grounds not yet in the
    system, with team and ground lists from a Wikidata snapshot.
  * A list and map of grounds visited.
  * Basic stats: matches, grounds, goals in matches attended.
  * A shareable public profile page (if the author chooses to make it public).
  * Sign-in limited to an approved list (the author only, at first), through
    Google or GitHub. No passwords.
  * A demo mode where visitors try the logging flow in a sandbox stored only in
    their browser.
  * Automatic lookup for the top divisions of England, Spain, Germany, Italy,
    France, the Netherlands, Portugal and Brazil (football-data.org free tier,
    to be confirmed).
  * Argentina, MLS, Liga MX, Belgium and Turkey: manual entry only.
  * A data model that allows cups, internationals and friendlies later without
    a redesign.
  * Portfolio-quality code: tests, CI, documented decisions.
* **Out-of-Scope Non-Goals:**
  * Open sign-up (the data model allows many users, but only approved accounts
    can sign in).
  * Domestic cups, European competitions, international matches (wanted later).
  * Friends, activity feed, badges, leaderboards.
  * GPS check-in, push notifications, native mobile app.
  * Live scores.
  * Any scheduled or nightly data sync.
  * A second fixtures API (API-Football or similar).
  * A public page for browsing fixtures or results.
  * Club crests and stadium photos.
  * Matching Futbology's full scope.
  * Any spending on data or hosting.

## Alternatives Weighed

**Rejected during the conversation:**

* **Native mobile app.** Rejected by author: the goal is a web version, because
  no web version of this kind of app exists today.
* **Matching Futbology's full scope in version 1.** Rejected by author: too
  large for a first version.
* **Paid data APIs (such as Sportmonks, from €29/month).** Rejected by author:
  the budget is strictly $0 for now.
* **Using "Groundhopper" as the public name.** It was Futbology's former name,
  so it would cause confusion and possible trademark problems.
* **A nightly sync of all leagues.** Rejected by author (2026-12-07): looking a
  match up when it is logged is simpler, needs no scheduled job, and fits a log
  filled in after the fact. One user logs a few dozen matches a year, so a
  nightly copy of every league would mostly go unread.
* **API-Football for Argentina, MLS, Liga MX, Belgium and Turkey.** Rejected by
  author (2026-12-07): its free plan may not cover the current season, and a
  second API doubles the work of matching records across sources. Those five
  leagues are manual entry only.
* **Open sign-up in version 1.** Rejected by author (2026-12-07): it adds
  account management, spam handling, privacy duties and moderation, none of
  which is needed while the author is the only user.

**Raised by reviewers, not yet decided:**

* **A spreadsheet or CSV file in git, turned into a static site.** Could be
  built in a weekend, has nothing to pause, and has no privacy exposure. It is
  a weak signal for backend roles and supports one user only. Best treated as
  a fallback.
* **Git as the database.** The log is a file in the repo, and an automated
  build regenerates the static site on each change. No database and nothing to
  pause, but no accounts to show employers and it doesn't grow to many users.
  The inventive reviewer recommended this, plus looking up a match from
  football-data.org at the moment it is logged.
* **Many-user data model, run for one user, manual entry first, with API data
  only filling in fields.** Gets most of the portfolio value with low running
  risk, but needs a database that doesn't pause. The scope reviewer
  recommended this, and the readability and maintainability reviewers leaned
  the same way.
* **Full serverless app for many users** (for example Cloudflare Pages, Workers
  and D1, which reportedly don't pause and include scheduled jobs). The most
  "real app," but premature before a second user exists.
* **Self-contained attendance record vs. a shared match table.** In the first,
  each logged match copies in the date, teams, score and ground; losing a
  provider does no harm, but corrections don't spread. In the second,
  attendances point at shared match records; corrections spread, but it needs
  the ID lookup table and merge logic. Reviewers split on this. A hybrid is
  possible.
* **Open data (openfootball, Wikidata) as the base, with APIs only for current
  fixtures.** Losing an API then costs freshness, not history.
* **SQLite instead of Postgres.** Backup and moving host mean copying one file.
  Fewer free hosts support it.
* **TheSportsDB** as a free source for the five manual-only leagues. Coverage
  and terms are unknown. Worth a look later if manual entry for those leagues
  gets tedious.

## Key Decisions & Staging for Next Steps

**Decided so far:**

1. A website, not a native app. Public eventually; the author is the first
   user.
2. $0 a month for now. One developer.
3. Success means: it works, the author uses it, and it is portfolio-quality.
4. Leagues: automatic lookup for the top divisions of England, Spain, Germany,
   Italy, France, Netherlands, Portugal and Brazil. Argentina, MLS, Liga MX,
   Belgium and Turkey are manual entry only.
5. Full history is the long-term aim; manual entry is acceptable for now.
6. Cups and internationals come later, but the data model must allow them.
7. The public product gets a new name, not "Groundhopper."
8. Matches are looked up from football-data.org when the user logs them. There
   is no nightly sync. The looked-up details are saved with the logged match.
9. football-data.org is the only fixtures API. API-Football is dropped.
10. Version 1 is for one user: sign-in through Google or GitHub, limited to an
    approved list. The data model still has a user ID on every row, so opening
    sign-up later doesn't need a redesign.
11. The portfolio is aimed at full-stack roles: one deep part on the backend
    (match and ground model, lookup, duplicate prevention) and one on the
    frontend (phone logging flow and map).

**Checks to run before drafting (one evening):**

1. On football-data.org's free tier, confirm:
   * which competitions are included (reportedly also the Championship and the
     Champions League);
   * how many past seasons are available, since this decides how far back
     automatic lookup works;
   * whether one request can return all of a given date's matches across the
     free competitions;
   * whether each match has a venue;
   * the request limit.
2. Read the terms of football-data.org, the chosen map provider and the chosen
   host. Look for rules on public display, attribution, keeping copies of
   data, and commercial use.

**Decided from the reviewers' proposals (accepted by the author, 2026-12-07):**

12. **"Version 1 is done" criteria:**
    * logging a looked-up match takes 3 taps or fewer, and a failed lookup
      falls back to manual entry without losing what was typed;
    * an automated test of about 30 tricky matches (abandoned, awarded, extra
      time, shootout, own goal, relocated or renamed ground) gives the right
      stats;
    * a 2018 Spurs home match shows Wembley, and changing a team's current
      ground changes no past match;
    * a visitor can try the full logging flow in demo mode without signing in.

    Further checks the reviewers suggested, worth adding as tests but not part
    of the definition of done:
    * a manual entry plus a later lookup of the same match gives one match, not
      two;
    * export, wipe and import gives identical stats;
    * the public profile loads without logging in and hides private matches.
13. **Attendance record:** self-contained. Each logged match stores its own
    copy of date, teams, score, status and ground, plus the football-data.org
    match ID as an optional reference for the "refresh" button. With one user
    there's nothing to share, and this survives losing the provider.
14. **Same ground:** a ground is a physical stadium. A rename is the same
    ground. A new stadium, including a full rebuild on the same site (old vs.
    new Wembley), is a new ground. A temporary home is its own ground. The site
    suggests the ground from the home team's dated ground history, and the user
    can always change it.
15. **Counting rules:**
    * played: counts as a match and a ground;
    * abandoned: counts as a match and a ground, with goals up to the
      abandonment;
    * postponed or cancelled: doesn't count;
    * a result awarded without the match being played: doesn't count;
    * goals: regular time plus extra time, own goals included, shootout kicks
      excluded.
16. **Championship and play-offs:** include the Championship if the free tier
    covers it, since it gives English tier-2 grounds at no extra cost. Include
    play-offs as matches in their league with a stage label ("Play-off final").
17. **Privacy:** the profile is private until the author makes it public. Each
    match can be hidden individually. Exact dates are shown. A delay before new
    logs appear publicly is left for later.
18. **Map:** an interactive map using OpenFreeMap tiles (free, no key; check
    the terms), with nearby dots grouped in busy cities. A plain world map
    image is the fallback if the terms don't allow it.

**Still open, to settle during drafting or before launch:**

1. **Public name.** The author picks it, before the repo name, the sign-in app
   setup or any shared link.
2. **Custom domain** (about $10 a year): whether it's an allowed exception to
   the $0 budget. Can wait until launch.
3. **Tech stack:** chosen during drafting. It must fit the $0 constraint, avoid
   free databases that pause (or serve public pages as static files so a pause
   doesn't matter), and support sign-in through Google or GitHub.
