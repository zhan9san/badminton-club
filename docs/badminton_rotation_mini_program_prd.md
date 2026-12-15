# Badminton Rotation Mini Program — Product Requirements Document

## 1. Product Summary

A lightweight WeChat Mini Program for a fixed badminton group. Administrators create a session, select players, generate the full doubles schedule before play starts, and enter only the final score after each match. Players can view their own upcoming matches, their personal match history, and the standings of the sessions they play in.

The MVP is designed for low operating cost and must use text-only data. It does not include photos, videos, chat, payments, live point-by-point scoring, or public registration.

## 2. Goals

- Remove manual work when organizing a small badminton session.
- Generate a complete, fair doubles schedule before the session starts.
- Let authorized administrators record the final score of each completed match.
- Let each player see their own matches, their historical results, and the standings of sessions they play in.
- Keep the backend usage small enough for a free CloudBase environment during private/experience use.

## 3. Non-Goals

The MVP must **not** include:

- Public matchmaking or public user registration
- Payments, fees, bookings, venue reservations, or AA cost splitting
- Photos, avatars, video, audio, match recordings, file uploads, or chat
- Point-by-point scoring, live scoreboards, or real-time score synchronization
- All-time rankings, leaderboards, charts, advanced statistics, or exports (per-session standings are in scope; see Section 10.1)
- Singles, mixed doubles, multiple courts, knockouts, leagues, or tournaments
- Support for player counts other than 5 or 6
- Re-generating remaining matches after the session has started

## 4. Users and Roles

### 4.1 Player

A player can:

- Open the Mini Program
- Enter their name on first use; their player is created automatically
- View their own upcoming matches
- View their own completed matches and personal history
- View match pairings and final scores
- View the standings of sessions they play in

A player cannot:

- Create or delete sessions
- Generate schedules
- Edit match scores
- Change players or roles
- Choose, claim, or switch to another player

### 4.2 Administrator

An administrator can do everything a player can, plus:

- Manage the fixed player list
- Add players by hand for friends who do not use the app
- Merge a duplicate player into an existing player
- Create a session
- Select participating players
- Add a guest player while creating a session
- Generate the full schedule
- Review and confirm the schedule before play begins
- Record and correct final scores
- End a session early
- Promote app users to administrator and remove administrator rights

## 5. Identity and Access

There must be no visible account/password login page.

The application must use the WeChat Mini Program OpenID silently in the backend to identify the current WeChat user.

### 5.1 Players and App Users

- A **player** is a person who can be scheduled. Matches always reference players, never app users.
- An **app user** is a WeChat user who has opened the app. Each app user has exactly one player, created automatically on first use.
- Administrators can also add players by hand for friends who do not use the app. These players are scheduled and scored like any other player.
- A player has at most one app user. A user can never choose, claim, or switch to another player.

### 5.2 First Use

1. A friend opens the Mini Program experience build.
2. The app identifies the WeChat user silently.
3. The app asks: `What name does the group know you by?` The user's WeChat nickname is offered as a suggestion; the user may type any name.
4. If the name is already used by an active player (ignoring letter case and surrounding spaces), the app explains that the name is taken and, if that player is them, asks them to enter another name for now and ask an admin to merge (see Section 5.3).
5. The app creates the user's player and opens Home immediately. No administrator action is needed.
6. Until the player is scheduled, `My Matches` shows: `No matches yet. An admin will add you to a session.`
7. On later visits, the app identifies the user automatically and opens Home.

### 5.3 Merging Duplicate Players

A friend who was added by hand may later open the app and create a second player for themselves.

- An administrator can merge the app user's player into the hand-added player.
- After merging, the hand-added player keeps its name, belongs to the app user, and contains all matches from both players. The duplicate player is removed.
- Merging is allowed only when at most one of the two players has an app user and the two players never appear in the same session.
- Before merging, the app shows both names and their match counts and asks for confirmation. Merging cannot be undone.

### 5.4 Administrators

- Administrator is a global role that applies to all sessions.
- The first administrator is configured once during deployment, outside the app.
- An administrator can promote any player who uses the app to administrator from `Players`, and can remove administrator rights.
- The last remaining administrator cannot be removed.

### 5.5 Authorization Rules

- Only administrators may create, edit, delete, or score sessions; add, rename, deactivate, or merge players; and manage administrators.
- A user may read a session, including all of its matches and standings, only if their own player plays in that session. `My Matches` and `My History` list only the user's own matches.
- The server determines the caller's player from the caller's identity. The client is never trusted to say which player it is.
- All sensitive reads and writes must be validated server-side using the caller OpenID.
- The client must not contain any administrator key, database secret, or server credential.

### 5.6 Access Gate

- In the MVP, only WeChat users added as experience members can open the app (see Section 14).
- Because opening the app creates a player, the experience member list controls who can join. The app provides no public registration.
- A public release requires revisiting identity and access (see Section 16).

## 6. Supported Match Formats

The MVP supports exactly one court and doubles only.

### 6.1 Five Players

- One court
- Doubles
- Five matches per full schedule
- Each player plays four matches
- Each player has one match off
- Every pair of players is teammates exactly once

### 6.2 Six Players

- One court
- Doubles
- Nine matches per full schedule
- Each player plays six matches
- Each player does not play three matches
- Every player partners with every other player at least once
- Three teammate pairings repeat because nine matches contain eighteen teammate slots while six players have only fifteen unique pairs

The app must not display or persist a `resting players` field in the MVP UI. The scheduler may calculate non-playing players internally if needed, but the generated schedule shown to users only contains the two teams for each match.

## 7. Core User Flows

### 7.1 Manage Players

1. Administrator opens `Players`.
2. Administrator adds a player name.
3. Administrator may rename or deactivate a player.
4. Duplicate active player names must be rejected. This also applies to names entered on first use.
5. Existing historical match records must keep their original player references even if a player is later renamed or deactivated.
6. Each player shows whether they use the app (`App`) or not (`No app`). Both can be selected for sessions.
7. Administrator may merge a duplicate player into an existing player (see Section 5.3).
8. A deactivated player cannot be selected for new sessions, but their app user can still view their history.

### 7.2 Create a Session

1. Administrator taps `New Session`.
2. Administrator enters a session name and date.
3. Administrator selects either 5 or 6 active players. If a player is missing, the administrator may add a new player from this screen without leaving it. The duplicate-name rule applies, and the new player stays in the player list for future sessions.
4. The app automatically selects the corresponding supported format.
5. Administrator taps `Generate Full Schedule`.
6. The app generates every match for the session before play starts.
7. Administrator reviews the complete schedule.
8. Before confirmation, the administrator may regenerate the entire schedule or return to edit players. Nothing is saved until confirmation; leaving the screen discards the draft.
9. Administrator taps `Confirm and Start`. The session and all of its matches are saved, the session becomes `active`, and match 1 becomes `current`.
10. The schedule becomes fixed; no remaining match is dynamically regenerated in the MVP.

### 7.3 Record a Final Score

1. Administrator opens the current match. Matches are scored strictly in schedule order; skipping or reordering matches is not supported.
2. Administrator enters the final score for each pair. Each score field is labeled with the pair's player names.
3. The app validates that both values are non-negative integers and are not equal.
4. Administrator taps `Save Result and Open Next Match`.
5. The backend saves the result, marks the match as `finished`, and marks the next pending match as `current`.
6. If no pending match remains, the session becomes `completed`.
7. Steps 5 and 6 succeed or fail together; if any part fails, nothing is changed.

### 7.4 Correct a Score

1. Administrator opens a finished match.
2. Administrator taps `Edit Result`.
3. Administrator enters corrected final scores.
4. The app shows a confirmation dialog with old and new scores.
5. After confirmation, the backend updates the score and the winner.

### 7.5 End a Session Early

1. Administrator opens an active session and taps `End Session`.
2. The app asks for confirmation and shows how many matches are unplayed.
3. After confirmation, unplayed matches are removed and the session becomes `completed`.
4. Finished matches still count toward standings and personal history.
5. An active session with no finished matches can instead be deleted after confirmation.

### 7.6 View My Matches

1. A player opens `My Matches`.
2. The app finds the player belonging to the current user.
3. The app lists only upcoming and current matches containing that player. Finished matches appear in `My History`.
4. Each match row shows date, session name, match number, teammate, and opposing pair.

### 7.7 View My History

1. A player opens `My History`.
2. The app loads only finished matches containing that player, newest first.
3. The header shows total matches, wins, losses, and win rate across all of the player's finished matches, not only the matches loaded on screen.
4. Win rate is rounded to one decimal place; it shows `—` when the player has no finished matches.
5. The app displays the latest 20 matches by default.
6. The user may tap `Load More`; the list must use pagination and must not load all history at once.

## 8. Screens

### 8.1 Home

- `My Matches`
- `My History`
- `Manage Sessions` (administrator only)
- `Players` (administrator only)

While a session is active, Home also shows a card at the top:

- Administrators: `Now playing: Wednesday Badminton · Match 4/9`, which opens score entry.
- Players in the session: their next match, e.g. `You're up next · Match 5/9` or `You play in 2 matches`.

First-time users see the Welcome screen (Section 8.8) before Home.

### 8.2 My Matches

For each match:

```text
Session name · Date · Match 3/9
Jack + Amy
vs
Kevin + Tony
Status: Upcoming / Current
```

### 8.3 My History

Header:

```text
Matches: 24
Wins: 15
Losses: 9
Win Rate: 62.5%
```

Match row:

```text
2026-10-08 · Wednesday Badminton · Match 4
Jack + Amy  21 : 18  Kevin + Tony
Result: Win
```

### 8.4 Manage Sessions

- Create new session
- List active and completed sessions
- Open a session
- End an active session early (see Section 7.5)
- Delete an active session that has no finished matches, after confirmation

### 8.5 New Session

```text
Session name
Date
Selected players: exactly 5 or exactly 6
[ + Add new player ]
[ Generate Full Schedule ]
```

### 8.6 Schedule Review

```text
Match 1: Jack + Amy vs Kevin + Tony
Match 2: ...
...
[ Regenerate Schedule ]
[ Back ]
[ Confirm and Start ]
```

### 8.7 Session Detail

```text
Wednesday Badminton
6 players · 1 court · doubles · 9 matches

Current: Match 4/9
Jack + Amy vs Kevin + Tony

Jack + Amy:   [  ]
Kevin + Tony: [  ]
[ Save Result and Open Next Match ]
[ End Session ]

All matches:
1. Finished: 21:18
2. Finished: 21:16
3. Finished: 18:21
4. Current
5. Upcoming
...

Standings after Match 3/9
#  Player  W  L  +/-
1  Amy     3  0  +14
2  Jack    2  1   +5
2  Kevin   2  1   +5
4  Tony    1  2   -3
...
```

Players in the session see the same screen read-only, without score entry or `End Session`. They open it by tapping a match in `My Matches` or `My History`.

### 8.8 Welcome (First Use)

```text
What name does the group know you by?
[ Kevin ]        (WeChat nickname offered as a suggestion)
[ Continue ]
```

Name already used:

```text
"Kevin" is already in the group. If that's you, enter another name for now
(e.g. "Kevin W") and ask an admin to merge.
```

### 8.9 Players (Administrator)

```text
Jack      App · Admin
Amy       App
Kevin     No app
Kevin W   App          [ Merge into… ]
Tony      App          [ Make admin ]
[ + Add player ]
```

Merge confirmation:

```text
Merge "Kevin W" into "Kevin"?
Kevin W: 0 matches · uses the app
Kevin: 12 matches · no app
After merging, Kevin uses the app and has 12 matches.
This cannot be undone.
[ Cancel ]  [ Merge ]
```

## 9. Schedule Requirements

The scheduling algorithm must run locally before the schedule is confirmed.

### 9.1 General Requirements

- Generate all matches before the session starts.
- Every match must have exactly two teams of two different players.
- A player cannot appear twice in the same match.
- Player appearances should be balanced according to the supported format.
- Avoid repeated teammate pairs whenever possible.
- Six-player format only: no player sits out two matches in a row, no player plays more than three matches in a row, and repeated teammate pairs do not play back to back.
- Do not show non-playing players in the generated schedule.

The five-player format needs no ordering rule: each player sits out exactly one match, so the players sitting out the first and last matches always play four in a row.

### 9.2 Five-Player Acceptance Rule

For five selected players, the generated five-match schedule must satisfy:

- Every player appears in exactly four matches.
- Every unordered pair of players appears as teammates exactly once.

### 9.3 Six-Player Acceptance Rule

For six selected players, the generated nine-match schedule must satisfy:

- Every player appears in exactly six matches.
- Every unordered player pair appears as teammates at least once.
- Exactly three teammate-pair occurrences are repeats across the full nine-match schedule.
- No teammate pair appears more than twice.

## 10. Score Rules

- Scores are entered only after a match ends.
- The MVP does not record individual points.
- The MVP does not enforce official badminton scoring rules such as win-by-two or a score cap.
- Both scores must be non-negative integers.
- Scores cannot be equal.
- `winner = A` when `scoreA > scoreB`; otherwise `winner = B`.
- An administrator may correct a completed score after confirmation.
- Team A and Team B are internal names only. The UI always labels scores with the pair's player names.

### 10.1 Session Standings

Each session shows a ranking of its players, updated after every saved or corrected score.

- Only finished matches in that session count.
- For each player: wins, losses, and point difference (their team's score minus the opposing team's score, summed over their finished matches).
- Players are ranked by most wins, then by higher point difference.
- Players with the same wins and point difference share the same rank.
- Standings are visible to administrators and to every player in the session.
- Standings cover one session only; there is no all-time ranking in the MVP.

## 11. Data Model

Use a document database. IDs below are logical identifiers; exact field names may differ in implementation.

### 11.1 Users

```json
{
  "id": "user_xxx",
  "openId": "wechat_openid",
  "playerId": "player_amy",
  "role": "player",
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

Allowed roles:

```text
player
admin
```

Notes:

- A user is created on first use together with their player, so every user has exactly one `playerId`.
- A player has zero or one user. A player with no user was added by hand.
- `playerId` changes only when an administrator merges players.

### 11.2 Players

```json
{
  "id": "player_amy",
  "displayName": "Amy",
  "active": true,
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

### 11.3 Sessions

```json
{
  "id": "session_xxx",
  "title": "Wednesday Badminton",
  "date": "2026-10-08",
  "playerIds": ["player_jack", "player_amy", "player_kevin", "player_tony", "player_wang", "player_zhe"],
  "format": "six_players_one_court_doubles_nine_matches",
  "status": "active",
  "currentMatchNumber": 1,
  "createdByOpenId": "openid_admin_1",
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

Allowed session statuses:

```text
active
completed
```

Sessions are saved only when the schedule is confirmed; drafts exist only on the administrator's screen.

### 11.4 Matches

```json
{
  "id": "match_xxx",
  "sessionId": "session_xxx",
  "sessionTitle": "Wednesday Badminton",
  "matchDate": "2026-10-08",
  "matchNumber": 4,
  "teamAPlayerIds": ["player_jack", "player_amy"],
  "teamBPlayerIds": ["player_kevin", "player_tony"],
  "participantPlayerIds": ["player_jack", "player_amy", "player_kevin", "player_tony"],
  "scoreA": null,
  "scoreB": null,
  "winner": null,
  "status": "pending",
  "version": 0,
  "recordedByOpenId": null,
  "recordedAt": null,
  "createdAt": "timestamp",
  "updatedAt": "timestamp"
}
```

Allowed match statuses:

```text
pending
current
finished
```

`sessionTitle` and `matchDate` are intentionally duplicated in each match document to make personal-history queries cheaper and simpler.

## 12. Concurrency and Data Integrity

Although scores are entered only after a match ends, multiple administrators may have the match page open.

### 12.1 Save Result

The save-result request must include:

```text
matchId
scoreA
scoreB
expectedVersion
```

The server must:

1. Validate that the caller OpenID is an administrator.
2. Validate the score values.
3. Validate that `expectedVersion` equals the current document version.
4. Atomically save the result, winner, recorder OpenID, timestamp, and incremented version, together with the next match becoming `current` or the session becoming `completed`. If any part fails, nothing is changed.
5. If the version is stale, reject the save and return the latest saved match data.

### 12.2 Score Correction

Score correction uses the same version-check process. The UI must show the current saved score before confirming a replacement.

## 13. Backend and Cost Constraints

### 13.1 Backend

Use WeChat Cloud Development / CloudBase for:

- Document database
- Server-side functions for sensitive writes and authorization
- OpenID-based identity

Do not use:

- A custom domain
- A custom server
- Cloud hosting/container services
- File storage
- CDN
- WebSocket services
- Long-lived real-time database listeners

### 13.2 Resource Rules

- Create all match documents once when a session is confirmed.
- Save one final-score update per completed match.
- Do not write per-point score events.
- Do not upload files.
- Paginate personal history; default to 20 records.
- Query only fields needed for the current screen where possible.
- Do not maintain precomputed rankings or per-player statistics in the MVP.
- Calculate session standings from that session's match records when displayed; do not store them.
- History totals (matches, wins, losses, win rate) must cover all of the player's finished matches even though the list is paginated. Calculate them when viewed; do not store them.

## 14. Private Distribution Plan

The initial version is distributed as a WeChat Mini Program experience build.

- Add fixed friends as experience members in the Mini Program backend.
- Upload a version from WeChat Developer Tools.
- Select that version as the experience build.
- Share the experience QR code with approved friends.
- Do not submit for public release in the MVP stage.
- Experience membership is the MVP access gate (see Section 5.6).
- Declare nickname collection in the Mini Program privacy guide before release, because the Welcome screen offers the WeChat nickname.
- Confirm that the account's experience member limit covers the group plus regular guests.

The product must work for a small, fixed group. Public discovery, public registration, and broad distribution are outside MVP scope.

## 15. Acceptance Criteria

### Identity

- [ ] A first-time user enters their name and reaches Home immediately; no login page and no administrator approval.
- [ ] Entering a name already used by an active player asks for a different name.
- [ ] A user cannot choose, claim, or switch to another player.
- [ ] A returning user automatically sees their own matches after opening the app.
- [ ] A user cannot view another player's history or any session they do not play in.
- [ ] Merging a duplicate into a hand-added player gives the app user all matches from both players.
- [ ] Merging is refused when both players use the app or appear in the same session.
- [ ] An administrator can promote an app user and remove administrator rights; the last administrator cannot be removed.

### Player Management

- [ ] An administrator can add, rename, deactivate, and select players.
- [ ] Duplicate active player names are rejected.
- [ ] Players who have never used the app can be selected for sessions.
- [ ] An administrator can add a new player from the New Session screen.

### Five-Player Schedule

- [ ] Selecting exactly five players generates exactly five matches.
- [ ] Each player appears exactly four times.
- [ ] Every pair is teammates exactly once.

### Six-Player Schedule

- [ ] Selecting exactly six players generates exactly nine matches.
- [ ] Each player appears exactly six times.
- [ ] Every pair is teammates at least once, and no pair more than twice.
- [ ] No player sits out two matches in a row or plays more than three in a row.
- [ ] Repeated teammate pairs do not play back to back.

### Session Flow

- [ ] The administrator can review all generated matches before starting.
- [ ] The administrator can regenerate only before schedule confirmation.
- [ ] The app shows the current match and match number.
- [ ] The app does not display resting players.
- [ ] The next match is selected from the pre-generated schedule, not dynamically generated.
- [ ] Nothing is saved before `Confirm and Start`.
- [ ] Matches are scored strictly in schedule order.
- [ ] An administrator can end a session early; unplayed matches are removed and finished matches still count.
- [ ] An active session with no finished matches can be deleted.
- [ ] While a session is active, Home shows the current match to administrators and the next match to its players.

### Scores

- [ ] Only administrators can save or edit final scores.
- [ ] Scores are saved once after a match ends.
- [ ] Equal scores and invalid values are rejected.
- [ ] A saved score determines the match winner.
- [ ] A stale concurrent save is rejected rather than silently overwriting data.
- [ ] Score fields are labeled with player names; `Team A` and `Team B` never appear in the UI.
- [ ] Saving a result and advancing the session succeed or fail together.

### History

- [ ] `My History` lists only the player's own finished matches.
- [ ] `My Matches` lists only upcoming and current matches.
- [ ] A player can see total matches, wins, losses, and win rate covering all finished matches, not only the loaded page.
- [ ] Win rate is rounded to one decimal place and shows `—` with no matches.
- [ ] History is ordered newest first and paginated.

### Standings

- [ ] Session Detail shows standings with wins, losses, and point difference for each player.
- [ ] Standings update after every saved or corrected score.
- [ ] Players are ranked by wins, then point difference; equal players share a rank.
- [ ] Players in the session can view the standings; players outside it cannot.

## 16. Future Enhancements (Out of Scope)

- Seven or more players
- Multiple courts
- Dynamic rotation after late arrivals, early departures, or injuries
- Player skill levels and balanced teams
- Live scoring
- Team/partner win-rate analytics
- All-time leaderboards and rankings
- Session sharing by QR code
- Fee splitting
- Public App Store / public Mini Program release, including a redesign of identity and access
