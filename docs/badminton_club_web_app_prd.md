# Badminton Club Web App — Product Requirements Document

## 1. Product Summary

A mobile-first web application for badminton clubs. Many independent clubs
share one site. Club administrators approve members, add players, open
sign-ups, create sessions, generate the full doubles schedule before play
starts, and enter only the final score after each match. Members sign up to
play and see every session of their club, their own upcoming matches, their
personal history, and session standings.

This web app replaces the WeChat Mini Program described in
`badminton_rotation_mini_program_prd.md`. Match formats, schedule rules, score
rules and standings rules are unchanged. Identity, access and multi-club
support are new.

The product is text-only and is designed to run on one existing server and
free service tiers. It runs at `https://bm.xiti.fyi` (see Section 19) and
locally for development (see Section 21). It does not include photos, chat,
payments, live point-by-point scoring, or emails other than login codes.

## 2. Goals

- Remove manual work when organizing a small badminton session.
- Let members sign up to play themselves, so administrators no longer
  collect names by hand in the group chat.
- Generate a complete, fair doubles schedule before the session starts.
- Let club administrators record and correct final scores.
- Let members see their club's sessions, their own matches and history, and
  session standings.
- Let several clubs use the same site, each seeing only its own data.
- Work well on a phone at the court, in English and Chinese.
- Let the platform owner see whether and how the site is used.
- Cost nothing to run.

## 3. Non-Goals

The first version must **not** include:

- A public club directory or club search
- Payments, fees, venue bookings or cost splitting
- Reminders about sign-ups, by email or any other way
- Photos, avatars, file uploads, chat or comments
- Point-by-point scoring, live scoreboards or real-time updates
- All-time or cross-club rankings, charts, advanced statistics or exports
  (standings of a session, and of a sign-up across its sessions, are in
  scope; see Sections 13.1 and 13.2; so are the platform owner's usage
  numbers, without charts or exports; see Section 16)
- Singles, mixed doubles, sessions on more than one court, knockouts, leagues
  or tournaments
- Player counts other than 5 to 8
- Re-generating remaining matches after a session has started
- Emails other than login codes and email-change codes
- Login with Google, WeChat or any other third-party account
- Native iOS or Android apps
- Deleting accounts or clubs from within the app
- Migrating data from the WeChat Mini Program

## 4. Roles

Member and administrator are roles within one club. A person can be an
administrator in one club and a plain member in another.

### 4.1 Visitor

Someone who is not logged in. A visitor can only log in. The first login with
a new email creates an account (see Section 5).

### 4.2 Account Holder

Anyone who is logged in. An account holder can:

- Create a club and become its administrator
- Request to join a club through its join link or a sign-up's shared link
- Manage their own account: email, password and language

An account holder sees nothing of a club except its name, and the outline of a
sign-up whose link they have (Section 8), until they become a member.

### 4.3 Member

An account holder who belongs to a club. Within that club, a member can:

- View all sessions, matches, scores and standings
- View their own upcoming matches and their own history
- Sign up to play, or join the waiting list, and cancel
- Rename their own player
- Leave the club

A member cannot create, score or delete sessions, open sign-ups, sign up
other players, manage players, handle join requests or change club settings.

### 4.4 Club Administrator

A member with administrator rights in that club. An administrator can do
everything a member can, plus:

- Approve or decline join requests
- Add players, with or without an email address
- Rename, deactivate and reactivate players
- Merge duplicate players
- Remove a member's access to the club
- Give and remove administrator rights
- Open, change and delete sign-ups, and add or remove anyone on a sign-up's
  list
- Create and clone sessions, generate and confirm schedules, and change,
  start or delete sessions that are up next
- Record and correct final scores
- End a session early or delete a session that has no finished matches
- Rename the club, change its time zone and reset its join link

### 4.5 Platform Owner

The platform owner is set once during deployment by email address, outside the
app. This is not a club role. The platform owner can:

- Create a club and name its first administrator
- See the list of all clubs with their administrators and member counts
- See everyone who has registered, with their clubs (Section 11.19)
- See how the site is used: usage numbers and which screens each account
  opened, and when (Section 16)

The platform owner cannot see a club's sessions, players or scores unless they
are also a member of that club. `Users` shows the names account holders use in
their clubs, and `Usage` only who opened which screen, and when.

## 5. Accounts and Login

There is no separate registration form. A person logs in with their email
address, using either a code sent by email or a password.

### 5.1 Identity

- An account is identified by its email address, ignoring letter case and
  surrounding spaces.
- The first successful code login with a new email creates the account.
- One account can belong to several clubs and has one player in each.

### 5.2 Login with an Emailed Code

1. The user enters their email and taps `Send code`.
2. A human check runs before the code is sent. It is usually invisible.
3. A 6-digit code is emailed in the user's language.
4. The user enters the code and is logged in.

When the human check gets stuck, on the login page or above `Resend code`:

- If the check fails, cannot load, or has not passed after 10 seconds, a
  notice appears below its box: `The robot check is taking too long. Try
  again, or switch between Wi-Fi and mobile data.` (`人机验证加载太慢。请重试，或切换
  Wi-Fi／移动数据后再试。`), with the button `Try again` (`重试`).
- The box stays, so a slow check can still pass. The notice goes away once the
  check passes.
- `Try again` starts a fresh check and keeps the email that was entered.
- The notice does not appear while the check waits for the user to tick its
  box.
- The server logs each stuck or refused check with the reason, and for a stuck
  one the country and browser, but never the email or network address.

Code rules:

- A code is valid for 10 minutes and can be used once.
- Requesting a new code makes the previous code invalid.
- After 5 wrong entries the code stops working, and the user must request a
  new one.
- A new code can be requested 60 seconds after the previous one.
- At most 10 codes are sent to one email address per day. Requests from one
  device or network are also limited.
- If the site has reached its daily email limit, the app shows:
  `We can't send codes right now. Log in with your password or try again
  later.`

### 5.3 Login with a Password

- A password is optional. A user sets one in `Account` after logging in.
- A password has at least 8 characters.
- A wrong email or password shows `Email or password is incorrect.` The
  message never reveals whether an email has an account.
- After 5 wrong passwords for one email within 15 minutes, password login for
  that email is blocked for 15 minutes. Code login still works.
- There is no separate password reset. A user who forgot their password logs
  in with a code and sets a new password in `Account`.

### 5.4 Staying Logged In

- A login lasts 30 days on that browser and is extended each time the app is
  used, so weekly players rarely need to log in again.
- `Sign out` ends the login on the current browser.
- Changing the password or email signs the account out on every other
  browser.

### 5.5 Changing Email

1. In `Account`, the user enters a new email address.
2. A code is sent to the new address.
3. After the user enters the code, the account's email changes.

- The new email must not belong to another account.
- Club administrators cannot change an account's email, because the account
  may belong to other clubs.

## 6. Clubs and Membership

### 6.1 Creating a Club

An account holder taps `Create a club` and enters:

- The club name
- The name the club knows them by
- The club's time zone, defaulting to the device's time zone

The app creates the club, creates the creator's player in it, and makes the
creator its administrator.

- Each account can create at most 5 clubs. The platform owner has no limit.
- Club names do not need to be unique across the site.

The platform owner can also create a club from `Platform` by entering the club
name, time zone, and the first administrator's name and email. This adds an
administrator player with that email (see Section 6.5). The person becomes the
club's administrator the next time they log in with that email.

### 6.2 Join Link

- Each club has one join link, for example `https://bm.xiti.fyi/j/K7P2QX`.
- Administrators copy the link from `Club Settings` and share it, for example
  in the group chat.
- An administrator can reset the link. The old link stops working
  immediately. Requests already sent are not affected.
- There is no public directory. People request to join through the join link or
  through a sign-up's shared link (Section 10.10). Resetting the join link does
  not affect sign-up links.

### 6.3 Requesting to Join

1. The person opens the join link and logs in if needed.
2. The page shows the club name and asks:
   `What name does the club know you by?` The name they used most recently in
   another club is offered as a suggestion.
3. If the name belongs to an active player who already has an account, the app
   asks for another name.
4. If the name belongs to an active player without an account, the request is
   allowed. The administrator will see the match and can link the person to
   that player (see Section 6.4).
5. The person taps `Request to join`. The request is now pending, and the app
   shows `Waiting for an admin of Wednesday Badminton to approve.`
6. The person can cancel a pending request.

- An account can have at most one pending request per club.
- If the request is declined, the person sees
  `Your request to join Wednesday Badminton was declined.` and may request
  again.
- If an administrator has already added a player with the person's email, the
  person becomes a member as soon as they log in. No request is needed.
- A request sent from a sign-up's shared link also asks to be put on that
  sign-up. If the person already has a pending request for the club without a
  sign-up, they can add the sign-up to it with `Sign me up too`.

### 6.4 Handling Join Requests

Administrators see the number of pending requests on Home and the requests
themselves in `Members`. Each request shows the requested name, the email
address and when it was sent. The administrator chooses one of:

- `Approve as new player`: creates a player with the requested name. The
  duplicate-name rule applies; if the name is taken, the administrator edits it
  first.
- `Approve as <player>`: links the account to an existing player who has no
  account. The player keeps its name and all of its matches. When the
  requested name matches such a player, this option is shown first.
- `Decline`.

A request sent from a sign-up's shared link also shows
`Wants to sign up: Wed 2026-12-23 19:00–21:00`. Approving it, either way, puts
the person on that sign-up's list, or on its waiting list when the list is
full. If its deadline has passed by then, or it was deleted, they only join
the club. A player who is already on the sign-up keeps their place.

No email is sent. The person sees the result the next time they open the app.

### 6.5 Adding Players Directly

An administrator adds a player by name, with an optional email address.

- Without an email, the player has no account. This covers guests and friends
  who do not use the app. These players are scheduled and scored like any
  other player.
- With an email, the player is shown as `Invited`. When an account with that
  email logs in, it is linked to that player and becomes a member without a
  request. If the email already has an account, it is linked at once: the
  person does not have to log in again. A request they had pending counts as
  approved.
- An email can be invited to only one player per club.
- An administrator can add, change or clear the email of a player who has no
  account yet. Once an account is linked, the email belongs to the account and
  the administrator can no longer change it.

### 6.6 Leaving and Removing

- A member can leave a club from `Club Settings` or `Account`.
- An administrator can remove a member's access from `Members`.
- In both cases the account is unlinked from its player. The player keeps its
  name and history and becomes a player without an account. The account can no
  longer see the club, but may request to join again and be linked back.
- The last administrator of a club cannot leave, cannot be removed, and cannot
  lose administrator rights.

### 6.7 Merging Duplicate Players

One person can end up with two players in a club, for example when an
administrator approves a request as a new player instead of linking it to the
existing player.

- An administrator can merge one player into another. The target player keeps
  its name, gains the other player's account if it has one, and contains all
  matches from both players. The merged player is removed.
- Merging is allowed only when at most one of the two players has an account
  and the two players never appear in the same session.
- Before merging, the app shows both names, their match counts and whether
  each has an account, and asks for confirmation. Merging cannot be undone.

## 7. Players

- A player belongs to one club. Sessions and matches always reference players,
  never accounts.
- An account has at most one player in each club. A player has at most one
  account.
- A name has 1 to 20 characters after trimming surrounding spaces, in any
  language.
- Names must be unique among a club's active players, ignoring letter case.
  The same name may be used in different clubs.
- An administrator can rename any player. A member can rename their own
  player. The same name rules apply.
- Past matches keep their player references. They show the player's current
  name.
- A deactivated player cannot be selected for new sessions. Their history is
  kept, and if they have an account, they keep access to the club.
- An administrator can reactivate a player if the name is still unique among
  active players.
- `Members` shows each player's status: `Account`, `Invited` or `No account`,
  plus `Admin` and `Inactive` where they apply.

## 8. Visibility and Authorization

- A member can see all sessions of their club, including every match, score
  and standings table, and every sign-up with its list.
- `My Matches` and `My History` show only the user's own player in the current
  club.
- Members see player names only. Email addresses are visible only to the
  club's administrators, and administrators' emails to the platform owner.
  The platform owner also sees the emails of accounts in `Users` and in
  `Usage`'s page log (Section 16.4).
- An account holder who is not a member of a club, including one with a
  pending or declined request, sees only that club's name. With a sign-up's
  link, they also see its date, time, venue, deadline and how many have signed
  up, but no player names.
- Only administrators may create, edit, delete or score sessions; open,
  change or delete sign-ups and add or remove other players on them; add,
  rename, deactivate, merge or remove players; handle join requests; manage
  administrators; and change club settings. A member may rename only their own
  player, and sign up or cancel only for themselves.
- Data from one club is never shown in another club.
- The server checks every read and write against the logged-in account and its
  membership and role in the club. The browser is never trusted to say which
  account, club, player or role it is.

## 9. Supported Match Formats

Exactly one court and doubles only. Two sessions can still be played at the
same time, for example on two courts (Section 10.13).

### 9.1 Five Players

- One court
- Doubles
- Five matches per full schedule
- Each player plays four matches
- Each player has one match off
- Every pair of players is teammates exactly once

### 9.2 Six Players

- One court
- Doubles
- Nine matches per full schedule
- Each player plays six matches
- Each player does not play three matches
- Every player partners with every other player at least once
- Three teammate pairings repeat because nine matches contain eighteen
  teammate slots while six players have only fifteen unique pairs

The administrator chooses how the six players take turns resting:

- `Steady rhythm` (`节奏固定`), chosen by default: everyone always plays two
  matches and rests one. The same two players rest together every time, so
  they face each other four times and everyone else twice.
- `Mixed opponents` (`对手多样`): a player rests with someone different each
  time, and faces everyone two or three times. A player may play three
  matches in a row.

One schedule cannot do both: when everyone plays two and rests one, two
players who rest together once do so every time. Other numbers of players have
no fixed resting pairs, so they have no such choice.

### 9.3 Seven Players

- One court
- Doubles
- Seven matches per full schedule
- Each player plays four matches
- Each player does not play three matches
- No two players are teammates more than once, so each player has four
  different teammates

### 9.4 Eight Players

- One court
- Doubles
- Eight matches per full schedule, about what a club plays in one go
- Each player plays four matches
- Each player does not play four matches
- No two players are teammates more than once, so each player has four
  different teammates

The app must not display or store a `resting players` field. The scheduler may
work out non-playing players internally, but the schedule shown to users only
contains the two pairs of each match.

## 10. Session Flows

### 10.1 Create a Session

1. An administrator taps `New Session`.
2. The administrator checks the session name and date. The date defaults to
   today in the club's time zone. The name is filled in as the date and the
   session's number that day, such as `2026-12-16 01`, and can be changed:
   - The number is one more than the club's sessions already on that date,
     even if they were renamed, so the second session of a day is `02`. A
     name already in use that day is skipped, so two sessions never share
     one.
   - Until the administrator types a name, the name follows the date when the
     date is changed. A typed name is kept.
3. The administrator selects 5 to 8 active players of the club. If a player
   is missing, the administrator may add a new player from this screen without
   leaving it. The duplicate-name rule applies, and the new player stays in the
   club for future sessions. When the session is started from a sign-up
   (Section 10.11), the players who signed up are already selected.
4. The app selects the matching format automatically. While exactly six
   players are selected, the administrator also chooses the rotation
   (Section 9.2); `Steady rhythm` is already chosen.
5. The administrator taps `Generate Full Schedule`.
6. The app generates every match of the session before play starts.
7. The administrator reviews the complete schedule.
8. Before confirming, the administrator may regenerate the whole schedule or go
   back to change players or the rotation. Nothing is saved until confirmation;
   leaving the screen discards the draft.
9. The administrator taps `Confirm and Start`. The session and all of its
   matches are saved, the session becomes `active`, and match 1 becomes
   `current`. A session of a sign-up whose earlier session is still being
   played waits as `Up next` instead (Section 10.13).
10. The schedule is now fixed. Remaining matches are never regenerated.

### 10.2 Record a Final Score

1. An administrator opens the current match. Matches are scored in schedule
   order, except for matches played later (Section 10.3).
2. The administrator picks the final score for each pair on a scroll wheel,
   like a phone's alarm-clock picker, with no keyboard. Each wheel is labeled
   with the pair's player names and runs from 0 to 30. Both wheels start at 21,
   so a usual result needs only the losing pair's wheel moved. Tapping a number
   on a wheel also picks it.
3. The app checks that both values are non-negative whole numbers and are not
   equal. Saving both wheels unchanged (21 : 21) is therefore refused.
4. The administrator taps `Save Result and Open Next Match`.
5. The result is saved, the match becomes `finished`, and the earliest pending
   match becomes `current`. This is the next match in the schedule, or a match
   that was played later.
6. If no pending match remains, the session becomes `completed`.
7. Steps 5 and 6 succeed or fail together; if any part fails, nothing changes.
8. The administrator sees that the score was saved without looking for it: it
   appears in the match's own line, where it was entered, marked `Saved`, and
   the highlight and the wheels move to the next match (Section 11.10).

### 10.3 Play a Match Later

Sometimes a player in the current match is not ready, for example because
they are on a phone call. The administrator can start the next match first.

1. An administrator taps `Play Later` on the current match.
2. The match goes back to `pending` and shows `Moved to later` in the match
   list. It keeps its number and its players.
3. The next pending match in the schedule becomes `current`. If no pending
   match comes after it, the earliest pending match becomes `current`.
4. As soon as the new current match is scored, the match played later becomes
   `current` again. If several matches were played later, they are played in
   schedule order.
5. `Play Later` is not shown when the current match is the only match left to
   play.
6. Only administrators can play a match later. Members' pages, Home and
   My Matches show the new order.

Playing a match later changes the order of the schedule, so the rest rules in
Section 12 may not hold for the rest of that session. For example, a player
may rest twice in a row.

### 10.4 Correct a Score

1. An administrator opens a finished match.
2. The administrator taps `Edit Result`.
3. The administrator picks the corrected final scores on the same wheels,
   which start at the saved scores.
4. The app shows a confirmation with the saved scores and the new scores.
5. After confirmation, the score and the winner are updated.

### 10.5 End a Session

1. An administrator opens an active session and taps `End Session`.
2. The app asks for confirmation and shows how many matches are unplayed.
3. After confirmation, unplayed matches are removed and the session becomes
   `completed`.
4. Finished matches still count toward standings and personal history.
5. An active session with no finished matches can instead be deleted after
   confirmation.
6. Court time often runs out before the last match, and nobody remembers to
   end the session. A session that is still active 12 hours after
   `Confirm and Start` ends automatically, in the same way: unplayed matches
   are removed and finished matches still count. Session Detail then says it
   ended automatically. A session with no finished matches is deleted
   instead, because nothing was played.
7. While a session is active, Session Detail shows when it will end
   automatically, in the club's time zone. The time cannot be changed;
   administrators who finish earlier use `End Session`.
8. Clubs often play another round with the same people. Administrators can
   clone any session, at any time (Section 10.12).
9. When the session ends, the first session up next behind it starts, unless
   another one ahead of it is still being played (Section 10.13).
10. Starting another session never ends this one.

### 10.6 Edit a Session's Name and Date

An administrator can change a session's name and date at any time from
`Session Detail`. The schedule, players and scores do not change. History
shows the new name and date.

### 10.7 View My Matches

1. A member opens `My Matches`.
2. The app finds the user's player in the current club.
3. The app lists only upcoming and current matches with that player. Finished
   matches appear in `My History`. Matches of a session up next (Section
   10.13) are listed as upcoming, after those of the session being played.
4. Matches are grouped under their session's name and date. Each match shows
   its match number, the user's pair and the opposing pair.

### 10.8 View My History

1. A member opens `My History`.
2. The app loads only finished matches of the user's player in the current
   club, newest first.
3. The header shows total matches, wins, losses and win rate across all of
   the player's finished matches in that club, not only the loaded ones.
4. Win rate is rounded to one decimal place and shows `—` when the player has
   no finished matches.
5. The app shows the latest 20 matches by default.
6. `Load More` loads the next 20. History is never loaded all at once.

### 10.9 Open a Sign-up

A sign-up announces a time the club plays, on any day and at any time of day,
so members can put their names down. It replaces collecting names by hand in
the group chat.

1. An administrator taps `New Sign-up` in `Sign-ups`.
2. The administrator enters:
   - The date, today or later, in the club's time zone
   - The start and end time, such as `19:00` to `21:00`
   - The venue, optional, up to 40 characters
   - The number of spots, from 5 to 8, because a session has 5 to 8 players
   - The deadline. It is filled in as 2 hours before the start and can be
     changed to any time up to the start. Until it is changed by hand, it
     follows the start time.

   The times, venue and spots are filled in from the club's most recent
   sign-up, or as `19:00` to `21:00` with 8 spots for the club's first one.
3. The administrator taps `Save`. Members now see the sign-up on Home.

- A club can have several sign-ups planned, including two on one day.
- An administrator can change any detail of a sign-up at any time. A new
  date must be today or later. If the spots are reduced below the number
  signed up, the players who signed up last move to the front of the waiting
  list. If spots are added, the waiting list moves up.
- `Copy to Next Week` creates the same sign-up 7 days later, with an empty
  list. There is no automatic weekly repeat.
- An administrator can delete a sign-up after confirmation. Its list is
  deleted with it. Sessions already started from it are kept, with their
  scores, and become independent sessions.

### 10.10 Sign Up and Cancel

1. A member opens the sign-up from Home, or from its link shared in the
   group chat. Someone who is not logged in logs in first and then sees the
   sign-up. Someone who is not a member can ask to join and sign up in one
   step, as described below.
2. The member taps `Sign Up`. If a spot is free, their player is added to the
   list. If the list is full, the button is `Join Waiting List` instead, and
   their player is added to the end of the waiting list.
3. Until the start time, the member can tap `Cancel My Sign-Up` to leave the
   list or the waiting list. This includes after the deadline, so a spot is
   not wasted when plans change.
4. When a player leaves the list for any reason, the first player on the
   waiting list moves up at once. Nobody is notified: members see the change
   the next time they open the app, and anyone can share the new list in the
   group chat with `Copy for WeChat`.

Someone who is not a member, such as a new person in the group chat:

1. They open the link and log in. The page shows the sign-up without player
   names (Section 8) and asks what name the club knows them by.
2. They tap `Request to join and sign up`. The page now says they are waiting
   for an administrator, and offers `Cancel request`.
3. When an administrator approves (Section 6.4), they are a member and on the
   sign-up. The link then opens the sign-up itself.

After the deadline the button is `Request to join`, for the club only. The
sign-up page's own address, copied from the browser or shared with WeChat's
menu, works the same way as the short link.

Rules:

- Members sign up and cancel only for themselves. The list shows the name the
  club knows them by.
- After the deadline, members can no longer sign up or join the waiting list.
  The sign-up shows `Sign-up closed`.
- After the start time, members can no longer change the list.
- Administrators can add any active player, including players without an
  account, and remove anyone, at any time. A player added while the list is
  full goes to the end of the waiting list.
- The list and the waiting list are in the order players signed up. They are
  up to date when the page is opened or refreshed; they do not update live.
- A player who leaves the club, is removed or is deactivated is taken off
  every sign-up whose start time has not passed, and the waiting list moves
  up.
- When two players are merged and both are on the same sign-up, the earlier
  entry is kept.
- `Copy for WeChat` copies the sign-up as text in the user's language, ready
  to paste into the group chat: the club name, the date with the day of the
  week, the time, the venue, the deadline, the numbered list, the waiting list
  and the sign-up's link. A row of six 🏸 above and below the list and the
  waiting list sets the names apart. Every member can use it.

### 10.11 Start a Session from a Sign-up

1. On the sign-up's date, administrators see `Start Session` on the sign-up
   and on its Home card.
2. It opens `New Session` with the sign-up's date and the players on the list
   already selected. Players on the waiting list are not selected. The name is
   filled in as usual (Section 10.1).
3. The administrator removes anyone who did not come and adds anyone who came
   without signing up, then generates and reviews the schedule as usual.
4. `Confirm and Start` starts the session as part of the sign-up. The
   sign-up's page then has tabs and lists it under `Sessions` (Section
   11.16), and the session's page links back to the sign-up, so the
   sign-up's shared link leads members to the live session and later to the
   results.
5. While a session of the sign-up is active, `Start Session` on its Home
   card becomes `Open Session`, which opens that session, or the newest one
   when several are active.
6. For the next sessions of the evening, the administrator clones a session
   (Section 10.12), usually the first one: the clones belong to the sign-up,
   and each starts at once or waits its turn. `Start Session` stays available
   on the sign-up's `Sessions` tab on its date, for a session built from the
   list again; while another session of the sign-up is being played, it is `Up
   next` too.

A sign-up can have several sessions, played one after another or at the same
time; a session belongs to at most one sign-up. Sessions created with `New
Session` stay independent and cannot be added to a sign-up later. The players
of a session are fixed when it starts: the sign-up's list is not changed by
who actually played, and later changes to the list do not change the session.

### 10.12 Clone a Session

Clubs usually play several sessions in an evening, mostly with the same
people. An administrator clones a session, changes the players when someone
has left or arrived, and chooses whether the clone starts now or waits.

1. On every session, whether active, up next or completed, administrators see
   `Clone Session`.
2. It opens a review screen (Section 11.9) with the players and the matches of
   the new session together. Nothing is created until the administrator
   confirms, and leaving the screen creates nothing.
   - The same players are ticked, except any who have left the club or been
     deactivated.
   - The date and sign-up are the same. A session from an earlier day is
     cloned to today, and the clone belongs to no sign-up.
   - The name is filled in as usual (Section 10.1), such as `2026-12-18 02`.
     `Edit name and date` changes either.
   - The matches are already generated, as in Section 10.1, so the pairs
     differ from the original's. Scores are never copied.
   - The rotation of six players (Section 9.2) is that of the cloned session.
     Sessions from before the choice existed have a `Steady rhythm`.
3. Ticking or unticking a player, or changing the rotation, generates new
   matches at once. `+ Add players` offers the club's other players and adds a
   new one by name. `Generate Again` gives different matches, as often as
   wanted.
4. With fewer than 5 or more than 8 players ticked there are no matches, the
   buttons to confirm are disabled, and the screen says why. A session with
   fewer than 5 active players left opens the same screen, to add more.
5. The administrator then chooses:
   - `Start Now`: the clone starts, and the administrator goes to its first
     match. A session being played goes on, and both can be scored.
   - `Start After`: the clone is `Up next` (Section 10.13). The administrator
     goes back to the session it was cloned from, which says, for example,
     `2026-12-18 02 is up next.` with a link to it. This is offered only while
     a session ahead of the clone is being played or waiting. If those end
     during the review, the clone starts when confirmed.
6. While a related session is being played, a note above the buttons names it,
   how far it is, and which ticked players are also in it. The note only
   warns: someone who is in both can still be chosen.

### 10.13 Sessions Up Next

Related sessions form an order: the sessions of one sign-up, or a session that
belongs to no sign-up and the sessions cloned from it, as they were created.

- A clone put behind with `Start After` waits as `Up next`, and so does a
  session started from the sign-up's list while an earlier one in the same
  order is active or up next.
- `New Session` from `Sessions` always starts a new, separate order, so it
  starts at once.
- Sessions of the same order can also be played at the same time, for example
  when some players go on in the first session while others begin the next:
  an administrator starts the clone, or a session up next, with `Start Now`.
  Each is scored and ended on its own.

While a session is up next:

1. Everyone can see its players and whole schedule. No match is current, and
   nothing can be scored.
2. Administrators can start it now; change its players (5 to 8), which
   generates a new schedule; generate its schedule again; change its name and
   date; or delete it after confirmation. Its players and schedule are fixed
   only once it starts.
3. It does not count anywhere yet: not in standings, history or a sign-up's
   standings.

Starting:

1. A session up next starts by itself when no session ahead of it is still
   being played: it becomes `active` and its match 1 becomes `current`. With
   01 and 02 both being played, 03 starts when both have ended. Only the first
   one waiting starts; the others keep their turn. A session ends with its
   last score, `End Session`, automatically after 12 hours, or by being
   deleted with no finished matches.
2. `Start Now` starts it without waiting. The sessions being played go on,
   and the others up next keep their turn.
3. The administrator whose last score or `End Session` started a session goes
   straight to its `Matches`, ready to score its first match, with the note
   `2026-12-18 01 is completed.` Other open pages show the change when they
   are refreshed.
4. Its 12-hour automatic end (Section 10.5) counts from when it starts.
5. When a session ends automatically after 12 hours and no other in its order
   is being played, the evening is over: the sessions up next behind it are
   deleted, since nobody is left to play them. A session up next is also
   deleted if it has not started 12 hours after it was created.

## 11. Screens

Every screen is designed for a phone first, from 360 pixels wide, and also
works in a desktop browser. Scores are picked on scroll wheels, so entering a
score never opens the keyboard; on a computer the arrow keys also move them.

The top bar shows the app's logo, a shuttlecock, and the current club, which
the user taps to switch clubs. The app remembers the last club used.

Inside a club, a tab bar at the bottom of every screen leads to the main
screens:

| Tab | Chinese | Opens |
| --- | --- | --- |
| `Home` | `首页` | Club Home (Section 11.4) |
| `Matches` | `比赛` | My Matches (Section 11.5) |
| `Sign-ups` | `报名` | Sign-ups (Section 11.15) |
| `Sessions` | `活动` | Sessions (Section 11.7) |
| `Me` | `我的` | Me (Section 11.18) |

The tab of the screen being shown is highlighted. A screen inside a section
keeps its tab, wherever it was opened from: a session keeps `Sessions`, also
when opened from Home or a sign-up; a sign-up keeps `Sign-ups`; and My History,
Members, Club Settings, Account and Platform keep `Me`. Before
the user is in any club there is no tab bar; the top bar shows `Me` at the
right instead, which opens Me without the club's items.

Every screen follows the same look:

- **Icons**: each tab, button and list row that leads somewhere has a simple
  line icon next to its words. Icons are part of the site and text uses the
  phone's own font: nothing is loaded from another server, since other
  servers are often slow or blocked in mainland China (Section 20).
- **Players**: wherever a player is listed in a sign-up or a match, the name
  has a coloured circle with its first letter. A name always gets the same
  colour.
- **The user**: in match lists the user's own name is green.
- **Matches**: a match shown on its own is two pairs facing each other with
  `VS` between them. The match being played is outlined or tinted green and
  marked `Current`; Home's card for a session being played is marked `Live`.
- **Results**: in a list of matches, the winning pair and its score are bold
  and the losing pair is grey.
- **Pairs**: in a list of matches, and above the score wheels, the two players
  of a pair are on two lines with no `+` between them. In a list, both pairs
  sit next to the score, and a long name wraps inside its own column.
  Sentences, such as the current match on a sign-up, keep the pair on one
  line: `Jack + Amy`.
- **States**: states such as `Open`, `Active`, `Current` and `Upcoming` are
  small coloured labels.
- **Empty pages**: a list with nothing in it shows a large icon, a title and
  one line of help:
  - My Matches: `No matches yet.`, then
    `An admin will add you to a session.`
  - My History: `No finished matches yet.`, then
    `Your results appear here after each match.`
  - Sessions: `No sessions yet.`, then for administrators
    `Start one when players arrive at the court.` and for members
    `Sessions appear here once an admin starts one.`
  - Sign-ups: `No sign-ups yet.`, then for administrators
    `Open one so members can sign up.` and for members
    `Sign-ups appear here once an admin opens one.`

Pictures of each club screen's design are kept in
[issue #21], not in the repository. They show the look; where a picture
and the text differ, the text decides.

### 11.1 Login

```text
Badminton Club
Email  [                    ]
[ Send code ]
Use password instead
English | 中文
We record which pages you open to see how the site is used. ...
```

Code entry:

```text
We sent a 6-digit code to amy@example.com
[ _ _ _ _ _ _ ]
Resend code (0:42)
```

### 11.2 No Club Yet

Shown when the account belongs to no club.

```text
You're not in a club yet.
Open the sign-up link shared in your group chat, or ask a club admin
for the club's join link.
[ Create a club ]

Waiting for approval:
Wednesday Badminton      [ Cancel request ]
```

### 11.3 Join

```text
Join "Wednesday Badminton"
What name does the club know you by?
[ Kevin ]
[ Request to join ]
```

Name used by a member who has an account:

```text
"Kevin" is already a member of this club.
Enter another name, e.g. "Kevin W".
```

### 11.4 Club Home

Pictures: Home for a member and an administrator, in [issue #21].

Home greets the user and shows what is being played now and the sign-ups
coming up. The other screens are reached from the tab bar.

```text
Sat 2026-12-19
Hi, Amy

● Live                            Wednesday Badminton
You're playing now
Match 4/9
(K) Kevin                                Jack (J)
(A) Amy                VS                Tony (T)
▬▬▬▬▬▬▬▬▬▬▬▬▬▬────────────────────────────────────
3/9 matches played                   Open session ›

Sign-ups
[ Wed ]  19:00–21:00                         Open
[ 23  ]  City Sports Hall
[ Dec ]  Sign-up closes 17:00
(J)(A)(K)(T)(W)(Z)                  Signed up 6/8
■■■■■■□□
You're signed up              [ Cancel My Sign-Up ]
```

While a session is active, Home shows its card at the top, in the app's green.
When several are active, each has its own card, newest first:

- `Live`, the session's name, the match being played in large type
  (`Match 4/9`) with its two pairs, and a bar with how many matches have been
  played.
- Above the match number: `You're playing now` for the players in that match,
  and `Now playing` for everyone else.
- Players in the session who are not in that match also see their own place
  under the pairs, highlighted: `You're up next · Match 5/9`,
  `You play in 2 matches · Match 7/9` or
  `No more matches for you in this session`.
- Administrators see `Enter score`, which opens that session's score entry.
  For members the whole card opens the session read-only, with `Open session`
  at its foot.
- Players in the session up next with no match left in those being played
  see a smaller card below them: `You're in the next session · Match 2/9`,
  their first match in it.

Home shows a card for each sign-up that has not ended, up to 3, nearest
first, under `Sign-ups`. Each card has a date tile (Section 14), the time, the
venue, when sign-up closes and the sign-up's state, then the circles of the
players signed up, `Signed up 6/8` and a bar with one segment for each spot,
filled for each player signed up. A sign-up with a waiting list adds
`Waiting: 2`.

The last line is `[ Sign Up ]`, `[ Join Waiting List ]`,
`You're #2 on the waiting list [ Cancel My Sign-Up ]` or `Sign-up closed`,
depending on the member and the sign-up. On the sign-up's date, administrators
also see `Start Session`, or `Open Session` while its session is active.

Administrators also see `2 join requests` (`1 join request` for one) when
requests are pending, in an amber row that opens Members.

### 11.5 My Matches

Picture: My Matches, in [issue #21].

```text
Wednesday Badminton · 2026-10-08

Match 3/9                                ● Current
(J) Jack                VS              Kevin (K)
(A) Amy                                  Tony (T)

Match 5/9                                 Upcoming
(J) Jack                VS               Wang (W)
(A) Amy                                   Zhe (Z)
```

Matches are grouped under their session's name and date. The user's pair is
on the left. The current match is outlined in green.

### 11.6 My History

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
 Jack            Kevin
 Amy   21 : 18   Tony
Result: Win
```

### 11.7 Sessions

Picture: no sessions yet, in [issue #21].

- Active, up next and completed sessions of the club, newest first, 20 per
  page
- Open a session
- Administrators only: `New Session`, end an active session early (see
  Section 10.5), and delete an active session with no finished matches after
  confirmation

### 11.8 New Session

```text
Session name: 2026-12-16 01
Date: 2026-12-16
Selected players: 5 to 8
[ + Add new player ]
Rotation
(o) Steady rhythm
    Always play 2, rest 1. The same two players rest together.
( ) Mixed opponents
    Rest with someone different each time. You may play 3 in a row.
[ Generate Full Schedule ]
```

`Rotation` (`轮换方式`) is shown only while exactly six players are selected.

Picture: New Session, in [issue #31].

### 11.9 Schedule Review

```text
2026-12-16 · 6 players · 1 court · doubles · 9 matches
Rotation: Steady rhythm
      Jack        Kevin
(1)    Amy   vs   Tony
(2)   ...
...
[ Regenerate Schedule ]
[ Back ]
[ Confirm and Start ]
```

The rotation is named only for six players.

Picture: Schedule Review, in [issue #31].

`Clone Session` (Section 10.12) has the players and the matches on one screen,
with `Rotation` between them while exactly six players are ticked.
Here Tony has left while the first session is still being played:

```text
Clone Session
2026-12-27 02
Edit name and date

Players                  Selected players: 5 (5 to 8)
[x] Jack        [x] Amy
[x] Kevin       [ ] Tony
[x] Wang        [x] Zhe
+ Add players

Matches · 5                        [ Generate Again ]
        Amy          Wang
(1)   Kevin    vs    Zhe
(2)   ...

2026-12-27 01 is still being played (3/9 matches played).
If you start now, both sessions are played at the same time.
Also in 01: Jack, Amy, Kevin, Wang, Zhe.

[ Start Now ]
[ Start After ]
Nothing is saved until you confirm.
```

With no related session being played, the note and `Start After` are not
shown.

### 11.10 Session Detail

The page has two tabs, `Matches` and `Standings`, shown as a two-part switch
with an icon on each. The header above them stays on both:

```text
● Active
Wednesday Badminton
[ 2026-12-23 ] [ 6 players ] [ 1 court · doubles ] [ 9 matches ]
Ends automatically at 2026-12-24 07:15.
From sign-up: Wed 2026-12-23 · 19:00–21:00 · City Sports Hall
Edit name and date
[ Clone Session ]

[ Matches 3/9  |  Standings ]
```

The label above the name is the session's state, as on Sessions: `Active`,
`Up next` or `Completed`. The session's facts are small rounded labels.

`Matches`, as an administrator sees it:

```text
Current: Match 4/9
2 earlier results                             Show
        Amy    18 : 21    Wang
(3)    Tony    ✓ Saved    Jack                Edit
+------------------------------------------------+
| (4)  Current                                   |
|         Kevin                   Amy            |
|          Wang                   Jack           |
|           19                     13            |
|           20                     14            |
|         [ 21 ]        :        [ 15 ]          |
|           22                     16            |
|           23                     17            |
| [ Save Result and Open Next Match ]            |
| [ Play Later ]                                 |
+------------------------------------------------+
       Jack               Wang
(5)    Tony      vs       Amy
...

[ End Session ]
```

Members see the same list, with the current match as a line like the others,
tinted green and without wheels or buttons:

```text
      Kevin               Amy
(4)    Wang    Current    Jack
```

Each match number is in a small circle, filled green for the current match,
whose line is tinted green. A finished match shows the winning pair and its
score in bold and the losing pair in grey. The viewer's own name is green in
every line without wheels.

When the administrator saves a score:

1. The button says `Saving…` (`正在保存…`) until the save is done.
2. The wheels close. The match's line shows its score, marked `Saved`
   (`已保存`) until the next save or until the page is opened again, and
   flashes green once.
3. The next match is highlighted and its wheels open at 21 : 21.
4. The match saved before it folds away with the older ones, so the wheels
   and the button stay at about the same height on the screen.

If the save fails, the message shows by the wheels.

While the session is active, finished matches fold into one line,
`2 earlier results` (`之前 2 场的比分`), except the one saved last. `Show`
(`展开`) unfolds them and `Hide` (`收起`) folds them again. A single older match is
not folded, since that would save no room. Members' lists fold the same way.
Once the session is completed, every match shows.

`Standings`:

```text
Standings after Match 3/9
#  Player      W  L  +/-
1  Amy (you)   3  0  +14
2  Jack        2  1   +5
2  Kevin       2  1   +5
4  Tony        1  2   -3
...
```

- The page opens on `Matches` while the session is active and on
  `Standings` once it is completed. Each tab has its own link, so going back
  to the page or sharing its link keeps the tab. The tab does not change by
  itself while the page is open: an administrator who saves the last score
  or ends the session stays on `Matches`.
- `Matches` shows one line per match in schedule order: its number, the two
  pairs, and the score, `Current`, `Moved to later` or `vs` for a match not
  played yet. The title above the list is the current match's number, or
  `All matches` when no match is being played.
- A match played later keeps its place in the list, so the highlight can move
  back up to it.
- `End Session`, or `Delete Session` before the first score, is below the
  list, away from the save button.
- Administrators see `Edit` on each finished match, which opens the wheels
  under it (Section 10.4).
- Once the session is completed, the header says
  `This session is completed.` (or that it ended automatically).
  `Standings` is then titled `Final standings`.
- Administrators see `Clone Session` above the tabs on every session
  (Section 10.12).
- The viewer's own row in the standings is highlighted and marked `(you)`.

A session up next (Section 10.13) opens on `Matches`, which shows its
schedule with no current match:

```text
2026-12-23 02
2026-12-23 · 6 players · 1 court · doubles · 9 matches
From sign-up: Wed 2026-12-23 · 19:00–21:00 · City Sports Hall
Up next: starts when 2026-12-23 01 ends.
[ Start Now ]
[ Change Players ]  [ Generate Again ]
[ Clone Session ]
[ Delete Session ]

  Matches 0/9  |  Standings

All matches
       Jack               Kevin
(1)     Amy      vs       Tony
       Wang               Jack
(2)   Kevin      vs       Tony
...
```

`Start Now`, `Change Players`, `Generate Again` and `Delete Session` are for
administrators, and only until the session starts. A session that waits for
several names them all.

Administrators also see `Edit name and date` (see Section 10.6). Members see
the same screen read-only, without score entry, `Edit name and date`,
`Edit Result` or `End Session`. They open it from `Sessions`, `My Matches`,
`My History` or the sign-up it belongs to. `From sign-up` appears only on a
session started from a sign-up, and opens that sign-up.

### 11.11 Members (Administrator)

```text
Join requests
Kevin · kevin@example.com
Wants to sign up: Wed 2026-12-23 19:00–21:00
matches "Kevin"
[ Approve as Kevin ] [ Approve as new player ]
[ Decline ]

Players
Jack      Account · Admin
Amy       Account
Kevin     No account
Kevin W   Account          [ Merge into… ]
Tony      Invited
Wang      No account · Inactive
[ + Add player ]
```

Tapping a player opens its details: rename, email (players without an account
only), `Make admin` or `Remove admin`, `Deactivate` or `Reactivate`,
`Merge into…` and `Remove from club`.

Merge confirmation:

```text
Merge "Kevin W" into "Kevin"?
Kevin W: 0 matches · has an account
Kevin: 12 matches · no account
After merging, Kevin has the account and 12 matches.
This cannot be undone.
[ Cancel ]  [ Merge ]
```

### 11.12 Club Settings

- All members: `Leave club`
- Administrators also: club name, time zone, join link with `Copy` and
  `Reset link`

### 11.13 Account

```text
Email: amy@example.com      [ Change ]
Password: not set           [ Set password ]
Language: English | 中文
My clubs:
Wednesday Badminton         [ Open ] [ Leave ]
Sunday Smash                [ Open ] [ Leave ]
[ Create a club ]
[ Sign out ]
We record which pages you open to see how the site is used. ...
```

### 11.14 Platform (Platform Owner)

Three tabs under one title, the same tabs as on a sign-up or a session:
`Users` (Section 11.19), `Clubs` and `Usage` (Section 11.17). It opens on
`Users`. Each tab has its own link.

```text
Platform                        [ (+) Create club ]
[ Users 8 | Clubs 2 | Usage ]

Wednesday Badminton                              ›
Members 7 · Admins 2
Last used 2026-12-26
Sunday Smash                                     ›
Members 0 · Admins 0
Waiting for Amy · amy@example.com to log in
Last used 2026-12-18
```

- `Clubs` lists the most recently used club first. Tapping a club shows its
  people in `Users`.
- A first administrator who has not logged in yet is named with their email.
- `Create club` is on the `Clubs` tab only. It opens a page of its own, and
  creating the club leads back to the list with a confirmation.

### 11.15 Sign-ups

- Sign-ups that have not ended, nearest first, then past sign-ups, newest
  first, 20 per page
- Open a sign-up
- Administrators only: `New Sign-up`

### 11.16 Sign-up

Picture: a sign-up with open spots, in [issue #21].

Before a session has started from the sign-up, the page has no tabs:

```text
[ Wed ]  Wed 2026-12-23                      Open
[ 23  ]  19:00–21:00
[ Dec ]  City Sports Hall
Sign-up closes 2026-12-23 17:00
[ Sign Up ]
[ Copy for WeChat ]

Signed up 5/8                            ■■■■■□□□
 1  (J) Jack
 2  (A) Amy
 3  (K) Kevin
 4  (T) Tony
 5  (W) Wang
 6  ( ) Open spot
 7  ( ) Open spot
 8  ( ) Open spot
```

When the list is full there are no `Open spot` rows, the button is
`[ Join Waiting List ]`, and the waiting list follows:

```text
Signed up 8/8                            ■■■■■■■■
 1  (J) Jack
...
 8  (Z) Zhe
Waiting list
 1  (L) Li
```

Each player on the list and the waiting list has a row of their own. The
place is in a narrow grey column, so names line up past 9, then the player's
circle and name. Rows have the same height and the same light dividing line
as the app's other lists, so each player stands apart without shading or
heavy lines. While spots are free, the list ends with an `Open spot` row for
each, with an empty dashed circle, so free places show at a glance; a list
nobody has signed up for is all open spots. `Copy for WeChat` still writes
the list as `1. Jack` and leaves out open spots.

Once a session has started from it (Section 10.11), the page has three tabs,
`List`, `Sessions` and `Standings`, under a header that stays on all of
them:

```text
[ Wed ]  Wed 2026-12-23               In progress
[ 23  ]  19:00–21:00
[ Dec ]  City Sports Hall
Sign-up closes 2026-12-23 17:00
You're signed up

[ List 8/8  |  Sessions 2  |  Standings ]
```

`List` has `Copy for WeChat`, the list and the waiting list.

`Sessions`, newest first; tapping one opens its page (Section 11.10):

```text
2026-12-23 03                         Up next
Starts after 2026-12-23 02 · 8 players

2026-12-23 02                          Active
3/8 matches played · 8 players
Current: Match 4/8 · Jack + Ben vs Zhe + Li

2026-12-23 01                       Completed
8/8 matches played · 8 players
Top: Jack 3–1 · Tony 3–1 · Amy 3–1
```

`Standings` (Section 13.2):

```text
Sessions: 2 · Matches played: 16
#  Player     P  W  L  +/-
1  Jack       8  6  2  +37
2  Amy (you)  8  5  3   +9
3  Tony       8  4  4   +5
...
6  Ben *      4  3  1  +11
...
P = matches played. * Did not play every session.

By session
2026-12-23 02 · Winner: Jack 3–1
2026-12-23 01 · Winner: Jack 3–1
```

- Several sessions can be `Active` at the same time; each shows its own
  current match.
- The page opens on `Sessions` while one of its sessions is active, and on
  `Standings` otherwise. Each tab has its own link, so going back to the page
  or sharing its link keeps the tab; the tab does not change by itself while
  the page is open.
- `Standings` is shown even with one session, where it matches that
  session's standings.
- A session that is being played shows its current match; a completed one
  shows its top three; one up next shows the sessions it starts after. In
  `By session`, each session opens on its own standings; sessions up next
  are not listed there.

Administrators also see `Add a player`, `Remove` next to each name, `Edit`,
`Copy to Next Week` and `Delete Sign-up`, which are on `List` once the page
has tabs. On the sign-up's date they see `Start Session`: under the header
until its first session starts, then on `Sessions` (Section 10.11). Each
session's page offers `Clone Session` (Section 10.12). The link is a short
one, such as `https://bm.xiti.fyi/s/…`, which opens the sign-up after logging
in.

`Copy for WeChat` text:

```text
Wednesday Badminton · Wed 2026-12-23 19:00–21:00
City Sports Hall
Sign-up closes 2026-12-23 17:00
🏸🏸🏸🏸🏸🏸
Signed up 8/8:
1. Jack
2. Amy
...
Waiting list:
1. Tony
🏸🏸🏸🏸🏸🏸
Sign up: https://bm.xiti.fyi/…
```

What someone who is not a member sees from the link:

```text
Wednesday Badminton
[ Wed ]  19:00–21:00                         Open
[ 23  ]  City Sports Hall
[ Dec ]  Sign-up closes 2026-12-23 17:00
Signed up 5/8                            ■■■■■□□□

To sign up, join Wednesday Badminton first.
An admin checks your request.
What name does the club know you by?
[ Kevin ]
[ Request to join and sign up ]
```

After sending the request:

```text
Waiting for an admin of Wednesday Badminton to approve.
You will be signed up as soon as they approve, if sign-up is
still open.
[ Cancel request ]
```

- When the list is full, the text adds that they would go on the waiting list.
- After a declined request, the page says so and a new one can be sent.
- A link to a deleted sign-up says `This sign-up no longer exists.`

### 11.17 Usage (Platform Owner)

A tab of `Platform`. The rules are in Section 16.

```text
                           Times: Asia/Shanghai
Active accounts   7 days: 12   30 days: 18
New accounts      30 days: 3
Active clubs      30 days: 2 of 3

Active accounts per week
2026-12-14  12  (so far)
2026-12-07  10
2026-11-30  11
...

Clubs, last 30 days
Wednesday Badminton       Last used 2026-12-18
  Active members 9 of 12 · Sign-ups 4
  Sessions 6 · Scores 58
Sunday Smash              Last used 2026-10-02
  Active members 0 of 6 · Sign-ups 0
  Sessions 0 · Scores 0

Page log                  Showing: everyone
2026-12-18 21:04  amy@example.com
  Wednesday Badminton · Amy · Session Detail
2026-12-18 20:58  kevin@example.com
  Account
[ Older ]
```

- The summary counts active accounts in the last 7 and 30 days, accounts
  created in the last 30 days, and active clubs in the last 30 days out of all
  clubs.
- `Active accounts per week` lists the last 12 weeks, newest first. The
  current week is marked `(so far)`.
- `Clubs` lists every club, most recently used first. For the last 30 days it
  shows active members out of members with an account, sign-ups created,
  sessions started and scores recorded. `Last used` is the latest day anyone
  opened one of the club's screens or saved anything in it.
- The page log is newest first, 50 per page, with `Older` for the next page.
  Tapping an email shows only that account's views; tapping a club shows only
  that club's. `Show all` clears the filter.

### 11.18 Me

Picture: Me, in [issue #21].

Opened from the `Me` tab. It holds what used to be in the top bar's menu and
in Home's list of links.

```text
(A)  Amy
     Member · Wednesday Badminton

Wednesday Badminton
  My History                               ›
  Members                                  ›
  Club Settings                            ›

Account
  Account                                  ›
  Language                    中文 | English
  Platform                                 ›

  Sign out
```

- The header shows the user's circle, their player name in the current club,
  and `Member` or `Administrator` of that club.
- `Members` is for administrators and `Platform` for the platform owner.
- `Language` switches at once and is saved to the account, as on Account.
- Each row has an icon in a small tinted square. `Sign out` is red, in a
  group of its own.
- Before the user is in any club, Me shows only the email address, `Account`,
  `Language`, `Platform` for the platform owner, and `Sign out`.

### 11.19 Users (Platform Owner)

The first tab of `Platform`. It shows who has registered and which clubs they are
in, so the owner notices people who got stuck before joining one.

```text
[ Search name or email                    ] [ 🔍 ]
[ All 8 ] [ Not in a club 1 ] [ Waiting 1 ]

(N)  new@example.com
     [Not in a club]
     Opened a shared sign-up of Wednesday Badminton
     Joined 2026-12-21 · Last seen 2026-12-26
(K)  Kevin
     kevin@example.com
     [Waiting]
     Asked to join Wednesday Badminton, 2026-12-26
     Joined 2026-12-26 · Last seen 2026-12-26
(A)  Amy
     amy@example.com
     Wednesday Badminton (admin) · Sunday Smash
     Joined 2026-12-15 · Last seen 2026-12-26
```

- `Not in a club`: in no club, with no request waiting. It also says which
  club's shared sign-up they opened last, or that their last request was
  declined.
- `Waiting`: has asked to join a club and no administrator has decided yet,
  also when they are already in another club.
- People not in a club come first, then those waiting, then everyone else;
  within each, whoever used the app last is first. 50 per page.
- The name is the one their clubs know them by, or the one they last asked to
  join with. An account has no name of its own, so without either only the
  email shows.
- Search finds part of a name or email, within the chosen filter.
- Opened from a club, it lists only that club's members and those waiting to
  join it, with the club's name in place of the filters. Tapping the name
  shows everyone again.
- Tapping a person opens the page log in `Usage` for that account.
- The page only shows people. Members are managed by each club's
  administrators, who do not see this page. Dates are in the platform time
  zone.

## 12. Schedule Requirements

The schedule is generated before it is confirmed.

### 12.1 General Requirements

- Generate all matches before the session starts.
- Every match has exactly two pairs of two different players.
- A player cannot appear twice in the same match.
- Player appearances are balanced according to the format.
- Avoid repeated teammate pairs whenever possible.
- Six-player format: no player sits out two matches in a row, no player
  plays more than three matches in a row, and repeated teammate pairs do not
  play back to back.
- Seven- and eight-player formats: no player sits out more than two matches
  in a row, and no player plays more than three matches in a row.
- Do not show non-playing players in the schedule.

The five-player format needs no ordering rule: each player sits out exactly
one match, so the players sitting out the first and last matches always play
four in a row.

### 12.2 Five-Player Acceptance Rule

For five selected players, the five-match schedule must satisfy:

- Every player appears in exactly four matches.
- Every unordered pair of players appears as teammates exactly once.

### 12.3 Six-Player Acceptance Rule

For six selected players, the nine-match schedule must satisfy:

- Every player appears in exactly six matches.
- Every unordered player pair appears as teammates at least once.
- Exactly three teammate-pair occurrences are repeats across the full
  schedule.
- No teammate pair appears more than twice.

With `Mixed opponents` it must also satisfy:

- No two players sit out together more than once.
- Every two players face each other two or three times.

### 12.4 Seven-Player Acceptance Rule

For seven selected players, the seven-match schedule must satisfy:

- Every player appears in exactly four matches.
- No unordered player pair appears as teammates more than once.

### 12.5 Eight-Player Acceptance Rule

For eight selected players, the eight-match schedule must satisfy:

- Every player appears in exactly four matches.
- No unordered player pair appears as teammates more than once.

## 13. Score Rules

- Scores are entered only after a match ends.
- Individual points are not recorded.
- Official badminton scoring rules such as win-by-two or a score cap are not
  enforced.
- Both scores must be non-negative whole numbers.
- Scores cannot be equal.
- The pair with the higher score wins.
- An administrator may correct a saved score after confirmation.
- The interface always labels scores with the pair's player names, never with
  `Team A` or `Team B`.

### 13.1 Session Standings

Each session shows a ranking of its players, updated after every saved or
corrected score.

- Only finished matches in that session count.
- For each player: wins, losses, and point difference (their pair's score
  minus the opposing pair's score, summed over their finished matches).
- Players are ranked by most wins, then by higher point difference.
- Players with the same wins and point difference share the same rank.
- Standings are visible to every member of the club.
- Standings cover one session only; there is no all-time ranking. A
  sign-up's standings (Section 13.2) combine its sessions.

### 13.2 Sign-up Standings

A sign-up with sessions also ranks everyone who played in them, on its
`Standings` tab (Section 11.16).

- Every finished match of every session started from the sign-up counts,
  including the sessions being played. Sessions up next do not count until
  they start, and sessions created with `New Session` never count.
- The ranking rules are those of Section 13.1: most wins, then higher point
  difference, and equal players share a rank. A player who played fewer
  matches is not adjusted for it; the table shows each player's matches
  played, and marks with `*` those who were not in every session that has
  started.
- `By session` names each completed session's winner, the player ranked
  first in that session, with their wins and losses; players sharing first
  place are all named.
- Deleting the sign-up removes its standings; each session keeps its own.

## 14. Language

- Every screen, message and email is available in English and Simplified
  Chinese.
- Simplified Chinese is the default. Every first visit shows Chinese,
  whatever the browser's language.
- The user can switch language at any time from the login screen, Me or
  Account. The choice is saved to the account and used for that account's
  emails.
- Player names, club names and session titles are shown exactly as entered and
  are never translated.
- Dates are shown as `YYYY-MM-DD` in both languages. Sign-ups also show the
  day of the week, such as `Wed 2026-12-23` or `周三 2026-12-23`.
- A sign-up's card and page also show a date tile: the day of the week, the
  day of the month in large type, and the month, such as `Wed` `23` `Dec` or
  `周三` `23` `12月`.
- Counts use the right singular or plural in English, such as
  `1 join request` and `2 join requests`.

## 15. Time

- Each club has a time zone, set when the club is created and changeable by an
  administrator.
- A session date is a calendar date in the club's time zone. `New Session`
  defaults to today in that time zone.
- A sign-up's date, times and deadline are in the club's time zone. It has
  started at its start time and ended at its end time.

## 16. Usage Statistics

The platform owner needs to know whether the site is used, by whom and for
what. The app records which pages logged-in people open and shows it, with
usage numbers, on `Usage` (Section 11.17), which only the platform owner can
open.

### 16.1 What Is Recorded

- **Page views**: each time an account holder opens a screen, the app records
  the account, the screen (such as `Club Home` or `Session Detail`, plus the
  tab when the screen has tabs, such as `Sign-up · Standings`), the club when
  the screen belongs to one, and the time. A screen opened through a club's
  join link belongs to that club. Someone who is not a member opening a
  sign-up's link is recorded as `Shared Sign-up Link`, so the owner can see
  who has not joined yet.
- Opening the same screen and tab of the same club again within one minute is
  recorded once, so reloads do not count twice.
- Only which screen was opened is recorded, not what it showed, such as which
  session or sign-up.
- **Daily activity**: for each day an account opens at least one screen, the
  app records the account and the date.
- Not recorded:
  - Visitors who are not logged in. Overall traffic, including visitors, is
    read in Cloudflare's analytics for `bm.xiti.fyi`, not in the app.
  - The platform owner's own page views and activity.
  - Error pages and what people save or change. Saved changes are already
    stored with who made them and when, such as who signed up, created a
    session or recorded a score.

### 16.2 How Long It Is Kept

- Page views are kept for 90 days and daily activity for 13 months. Older
  records are removed automatically every day.
- Usage data appears only on `Usage`, and on `Users` as the day someone was
  last seen and the shared sign-up they opened. It cannot be exported or downloaded.
- Nightly backups contain usage data like all other data (Section 19.1).

### 16.3 Telling Users

The login screen and `Account` show one line in the user's language:

```text
We record which pages you open to see how the site is used. Only the site
owner can see it, and it is kept for 90 days.
```

### 16.4 Who Can See It

- Only the platform owner can open `Usage` and `Users`, from `Platform`. Anyone
  else who opens their address gets the not-found page.
- Club administrators and members cannot see usage data, not even their own
  or their club's.
- `Usage` shows the email of each account in the page log, and its player
  name in the club of the page viewed. It never shows what a page contained.

### 16.5 Numbers Shown

- **Active account**: an account that opened at least one screen in the
  period.
- **Active member** of a club: a member whose account opened at least one of
  the club's screens in the period.
- **Active club**: a club where, in the period, at least one member opened one
  of its screens, or a sign-up was created, a session started or a score
  recorded.
- "Last 7 days" and "last 30 days" include today.
- Weeks start on Monday.
- All dates and times on `Usage` are in the platform time zone, which is set
  once during deployment, like the platform owner's email. It defaults to UTC.
- Numbers are calculated when `Usage` is opened and never stored.

## 17. Data Model

These are logical records; exact names may differ in implementation.

- **Account**: email, optional password (stored only in a secure, one-way
  form), language, created and updated times.
- **Club**: name, time zone, join link code, the account that created it,
  created and updated times.
- **Player**: club, display name, active flag, linked account (optional),
  invited email (only while no account is linked), role (`member` or `admin`,
  only when an account is linked), created and updated times.
- **Join request**: club, account, the sign-up it was sent from (optional),
  requested name, status (`pending`, `approved`, `declined` or `cancelled`),
  the administrator who decided, and when.
- **Session**: club, title, date, player list, format, status (`waiting` for
  up next, `active` or `completed`), current match number, the sign-up it
  belongs to (optional), the order of related sessions it is in
  (Section 10.13), the account that created it, created, started and
  updated times.
- **Match**: club, session, session title and date (copied to make history
  lists cheaper), match number, the two pairs, all four players, both scores,
  winner, status (`pending`, `current` or `finished`), version, the account
  that recorded the score, recorded, created and updated times.
- **Sign-up**: club, date, start and end time, venue, spots, deadline, the
  account that created it, created and updated times.
- **Entry**: sign-up, player, when they signed up, and the account that added
  them (the player's own or an administrator's). The first entries up to the
  number of spots are the list; the rest are the waiting list.
- **Login code**: email, purpose (`login` or `change email`), the code (stored
  only in a one-way form), expiry time and wrong-entry count.
- **Login**: account, browser description, last used time and expiry time.
- **Page view**: account, club (optional), screen and tab, time. Kept for 90
  days.
- **Daily activity**: account and date in the platform time zone. Kept for 13
  months.

Sessions are saved only when the schedule is confirmed; drafts in
`New Session` and `Clone Session` exist only on the administrator's screen.

## 18. Concurrency and Data Integrity

Several administrators may have the same session open.

### 18.1 Save Result

A save-result request includes the match, both scores and the match version
the administrator saw. The server must:

1. Check that the caller is an administrator of the match's club.
2. Check the score values.
3. Check that the version still matches the saved match.
4. Save the result, winner, recorder, time and new version together with the
   earliest pending match becoming `current` or the session becoming
   `completed`. If any part fails, nothing changes.
5. If the version is out of date, reject the save and return the latest saved
   match.
6. If the match was played later and is no longer `current`, reject the save
   and show the current match.

### 18.2 Score Correction

Score correction uses the same version check. The confirmation shows the
currently saved score before it is replaced.

### 18.3 Other Rules

- If two administrators handle the same join request, the second one sees that
  it has already been handled.
- Name uniqueness is enforced on the server, including when two players are
  added at the same moment.
- Merging, linking an account to a player, and removing a member each succeed
  or fail as a whole.
- When two members sign up for the last spot at the same moment, one gets it
  and the other joins the waiting list, and each screen says which.
- A player can be on a sign-up's list or waiting list only once, even if they
  tap `Sign Up` twice.
- When two administrators start a session from the same sign-up at the same
  moment, one session starts and the other is up next behind it (Section
  10.13).
- When a session ends, at most one session up next starts, even if two
  administrators save its last score or end it at the same moment.
- Changing, starting or deleting a session up next is refused once it has
  started; the administrator is told it has started.

### 18.4 Lost Connection and Updates

- If a tap cannot reach the server, because the phone lost its connection or
  the app is restarting for an update, nothing is saved. The screen says so in
  the user's language and keeps what was entered, such as the picked score or
  the draft schedule, so tapping again sends it.
- Pages that were open before a new version is deployed keep working after
  it.
- Saving a score or `Play Later` on a page left open after its session ended
  changes nothing, and the page says the session has ended.
- Any other unexpected failure shows a page in the user's language with a
  button to reload, instead of a technical error page.

## 19. Platform, Hosting and Cost

### 19.1 Hosting

- Web address: `https://bm.xiti.fyi`. The `xiti.fyi` domain is managed in
  Cloudflare.
- The app and its data run on the existing server `vmiss`, as a background
  service that restarts with the server. It uses Node.js 24 and at most 300 MB
  of memory, because the server has 1 GB and runs other services.
- The server is reached only through a Cloudflare Tunnel. No inbound ports are
  opened on the server, and Cloudflare provides HTTPS.
- The database is backed up every night on the server, and backups are kept
  for 14 days.
- The Cloudflare and Resend setup (tunnel route, Turnstile bot check, sending
  domain and its DNS records) is described in `deploy/infra.yaml` and applied
  by a script.
- New versions are built on a laptop and copied to the server by a script,
  and the previous version is kept for a rollback. Only a version that passed
  the tests on the main branch is deployed.

### 19.2 Email

- Login and email-change codes are sent through Resend's free plan. At the
  time of writing it allows 100 emails per day and 3,000 per month.
- Sender: `Badminton Club <noreply@bm.xiti.fyi>`. The `bm.xiti.fyi` sending
  domain is verified in Resend by adding the DNS records Resend provides in
  Cloudflare. It is send-only and has no mailbox.

### 19.3 Cost Rules

- Use only free tiers. No paid services.
- A free Cloudflare Turnstile check protects code requests from bots, which
  also protects the daily email limit.
- Do not use file storage, real-time connections or long-lived listeners.
- Create all match records once when a session is confirmed.
- Save one final-score update per completed match. Do not record per-point
  events.
- Paginate history and session lists; default to 20 records.
- Calculate standings and history totals when viewed; do not store them.
- Record at most one page view per account, screen and club per minute, and
  one daily activity per account per day. Remove expired usage records daily
  (Section 16.2).

## 20. Risks

- **Access from mainland China**: users there reach the site through
  Cloudflare's global network, which can be slow or unstable at times. The site
  has no ICP filing, so hosting inside mainland China is not an option. Test
  from China early.
- **Email delivery to Chinese mailboxes**: login codes sent to QQ, 163 and
  similar mailboxes may be delayed or marked as spam. Test early; password
  login is the fallback.
- **Daily email limit**: all clubs share 100 emails per day. Logins that last
  30 days and optional passwords keep usage low. If the limit is reached, code
  login pauses until the next day.
- **Personal data in the page log**: the log shows which screens each person
  opened and when. Only the platform owner can see it, users are told about
  it, it is kept for 90 days, and it is never exported or copied off the
  server except in the nightly backups.
- **Single server**: if `vmiss` is lost, backups stored on it are lost too.
  Copying backups off the server is recommended but not part of the first
  version.

## 21. Local Development

The app runs on a developer's computer with no accounts, keys or Docker. It
needs Node.js 24 or later.

```sh
npm install
npm run seed -- --reset
npm run dev
```

- Open `http://localhost:3000`. A phone on the same network can open the
  address that `npm run dev` prints.
- Codes are not emailed. They are printed in the terminal running
  `npm run dev` and shown at `http://localhost:3000/dev/mail`. This page exists
  only in local development.
- No human check runs locally.
- `npm run seed -- --reset` deletes all local data and creates demo data. It
  also works while `npm run dev` is running. Without `--reset` it only fills an
  empty database.
- Demo accounts, all with the password `password123`:
  - `owner@example.com`: the platform owner, with no club yet.
  - `admin@example.com`: Jack, administrator of `周三羽毛球` and member of
    `Sunday Smash`.
  - `amy@example.com`: Amy, member of `周三羽毛球` and administrator of
    `Sunday Smash`. She uses English.
  - `kevin@example.com`: Kevin, waiting for approval to join `周三羽毛球`.
- `周三羽毛球` has two completed sessions, a session in progress at match 4,
  an invited player, an inactive player, and Kevin's join request, which
  matches a player without an account.
- Local data is stored in `data/dev.db`, which is not committed.

## 22. Testing

`npm test` runs every test. Neither suite needs network access.

### 22.1 Behavior Tests

- Written as Given/When/Then scenarios in `features/`, one file per area.
  Together they cover every acceptance criterion in Section 23.
- Each scenario runs against the real app in a phone-size browser (360 pixels
  wide), with a fresh database. Codes are read from the local inbox, as in
  local development.
- Scenarios that depend on time, such as code expiry, password lock and the
  30-day login, move the app's clock forward for that scenario only.
- The human check scenarios run against a second copy of the app with the
  bot check on. It uses Cloudflare's published test keys, which always pass,
  so these scenarios need internet access. The other scenarios run with the
  check off.
- `npm run test:behavior` runs them. `npm run test:behavior:ui` opens them in
  a window to watch them step by step.

### 22.2 Unit Tests

- Schedule generation: hundreds of generated schedules for 5 to 8 players
  are checked against every rule in Section 12, and tampered schedules are
  rejected.
- Score validation, standings, win rate, names, emails and dates.
- Rules that are hard to reach from a browser: the human check, the site-wide
  email limit, the per-network limit, codes and passwords stored only in a
  one-way form, saving a result and opening the next match as one step, the
  version check, match order and playing a match later, administrator-only
  actions, merging and the last administrator, and the waiting list moving
  up.
- Every English message exists in Chinese with the same placeholders.
- `npm run test:unit` runs them.

### 22.3 Continuous Integration

A GitHub Actions workflow runs the type check and `npm test` on Node.js 24 and
26 once for every pull request, on the pull request merged with the main
branch, and again for every push to the main branch. The main branch run
catches pull requests that pass alone but break together.

## 23. Acceptance Criteria

### 23.1 Login and Accounts

- [ ] A new email receives a code, and entering it creates the account; there
  is no separate registration form.
- [ ] Codes expire after 10 minutes, work once, and stop working after 5 wrong
  entries.
- [ ] A new code cannot be requested within 60 seconds, and no email receives
  more than 10 codes per day.
- [ ] Code requests require the human check.
- [ ] A human check that fails, cannot load or takes more than 10 seconds shows
  a notice with `Try again` below its box; a fresh check then passes without
  reloading the page, and the email stays entered.
- [ ] A user can set a password and log in with it; a wrong password never
  reveals whether the email has an account.
- [ ] Password login is blocked for 15 minutes after 5 wrong tries, while code
  login still works.
- [ ] A login lasts 30 days from last use; `Sign out` ends it.
- [ ] Changing email requires a code sent to the new address; changing
  password or email signs out other browsers.

### 23.2 Clubs and Membership

- [ ] Any account holder can create a club and becomes its administrator,
  with at most 5 clubs per account.
- [ ] The platform owner can create a club and name its first administrator
  by email.
- [ ] Opening a join link or a sign-up's link lets a logged-in user request to
  join; there is no other way to request.
- [ ] Resetting a join link makes the old link stop working.
- [ ] A join request asking for the name of a member who has an account is
  refused.
- [ ] An administrator can approve a request as a new player, approve it as an
  existing player without an account, or decline it.
- [ ] A player added with an email becomes linked as soon as that email logs
  in, without a request, or at once if the email already has an account.
- [ ] A member can leave, and an administrator can remove a member; the player
  and its history remain.
- [ ] One account can belong to several clubs and switch between them.

### 23.3 Players and Administrators

- [ ] An administrator can add, rename, deactivate, reactivate and select
  players.
- [ ] A member can rename their own player and no other.
- [ ] Duplicate active player names within a club are rejected, ignoring case.
- [ ] Players without accounts can be selected for sessions.
- [ ] An administrator can add a new player from the New Session screen.
- [ ] Merging gives the target player all matches of both players and the
  account, if any.
- [ ] Merging is refused when both players have accounts or appear in the same
  session.
- [ ] An administrator can give and remove administrator rights; the last
  administrator cannot be removed, demoted or leave.

### 23.4 Visibility

- [ ] A member can see every session, match, score and standings table of
  their club.
- [ ] An account holder cannot see anything of a club they are not a member
  of, except its name and, with a sign-up's link, that sign-up's details
  without player names.
- [ ] No data from one club appears in another club.
- [ ] Only administrators see email addresses.
- [ ] `My Matches` and `My History` show only the user's own player.

### 23.5 Five-Player Schedule

- [ ] Selecting exactly five players generates exactly five matches.
- [ ] Each player appears exactly four times.
- [ ] Every pair is teammates exactly once.

### 23.6 Six-Player Schedule

- [ ] Selecting exactly six players generates exactly nine matches.
- [ ] Each player appears exactly six times.
- [ ] Every pair is teammates at least once, and no pair more than twice.
- [ ] No player sits out two matches in a row or plays more than three in a
  row.
- [ ] Repeated teammate pairs do not play back to back.
- [ ] The choice of rotation is shown only while exactly six players are
  selected, with `Steady rhythm` chosen.
- [ ] With `Steady rhythm`, nobody plays more than two in a row.
- [ ] With `Mixed opponents`, no two players sit out together twice, and every
  two players face each other two or three times.
- [ ] A clone, `Change Players` and a new schedule for a session up next keep
  the session's rotation.

### 23.7 Seven- and Eight-Player Schedules

- [ ] Selecting exactly seven players generates exactly seven matches, and
  each player appears exactly four times.
- [ ] Selecting exactly eight players generates exactly eight matches, and
  each player appears exactly four times.
- [ ] No pair is teammates more than once.
- [ ] No player sits out more than two matches in a row or plays more than
  three in a row.

### 23.8 Session Flow

- [ ] The administrator can review all generated matches before starting.
- [ ] The administrator can regenerate only before confirming the schedule.
- [ ] Nothing is saved before `Confirm and Start`.
- [ ] `New Session` fills in the name as the date and that day's session
  number, such as `2026-12-16 02` for the second session; the administrator
  can change it.
- [ ] `Clone Session` on any session opens a review with the same players, the
  next name and new matches; leaving it creates nothing.
- [ ] Unticking or adding a player in the review generates new matches; outside
  5 to 8 players the clone cannot be confirmed and the screen says why.
- [ ] `Start Now` starts the clone while the earlier session goes on, and both
  can be scored; `Start After` puts it up next and is offered only while a
  session ahead of it is being played or waiting.
- [ ] The review says which related session is still being played and which
  ticked players are also in it.
- [ ] A session up next starts by itself when every session ahead of it has
  ended; the administrator goes straight to its first match.
- [ ] Until it starts, a session up next can be started now, have its players
  changed, its schedule generated again, or be deleted; it does not count in
  any standings or history.
- [ ] Sessions up next are deleted when a session ends automatically and no
  other in their order is being played, and so is one that has not started 12
  hours after it was created.
- [ ] If `Confirm and Start` cannot reach the server, the draft stays on
  screen and tapping again starts the session.
- [ ] The app shows the current match and match number.
- [ ] The app does not display resting players.
- [ ] Matches are scored in order from the pre-generated schedule.
- [ ] An administrator can play the current match later; the next match
  starts, and the match played later comes back right after it.
- [ ] `Play Later` is not shown for the only match left to play.
- [ ] An administrator can end a session early; unplayed matches are removed
  and finished matches still count.
- [ ] An active session with no finished matches can be deleted.
- [ ] A session still active 12 hours after `Confirm and Start` ends
  automatically: unplayed matches are removed, finished matches still count,
  and Session Detail says it ended automatically.
- [ ] A session with no finished matches is deleted 12 hours after
  `Confirm and Start`.
- [ ] An active session shows when it will end automatically, in the club's
  time zone.
- [ ] While sessions are active, Home shows a card for each, newest first,
  with the current match, its two pairs and how many matches have been
  played; players in the session also see their own next match.

### 23.9 Sign-ups

- [ ] An administrator can open a sign-up with a date, start and end time,
  venue, 5 to 8 spots, and a deadline that is filled in as 2 hours before the
  start.
- [ ] A member can sign up from Home or the sign-up's page; when the list is
  full, they join the waiting list instead.
- [ ] After the deadline, members cannot sign up or join the waiting list.
- [ ] A member can cancel until the start time, and the first player on the
  waiting list then moves up.
- [ ] Members sign up and cancel only for themselves.
- [ ] An administrator can add any active player, including one without an
  account, and remove anyone, at any time.
- [ ] Reducing the spots moves the players who signed up last to the
  waiting list; adding spots moves the waiting list up.
- [ ] A player who leaves, is removed or is deactivated is taken off
  sign-ups whose start time has not passed.
- [ ] Someone who is not a member can ask to join and sign up in one step from
  the sign-up's link or its page's own address, and never sees
  `Page not found` there.
- [ ] Approving that request puts them on the list, or on the waiting list when
  it is full; after the deadline they only join the club.
- [ ] Someone who logs in from either address comes back to that sign-up.
- [ ] Two members signing up for the last spot at once: one gets it and the
  other is on the waiting list.
- [ ] `Copy for WeChat` copies the sign-up, its list, its waiting list and its
  link as text in the user's language.
- [ ] `Copy to Next Week` creates the same sign-up 7 days later with an empty
  list.
- [ ] `Start Session` opens `New Session` with the sign-up's date and the
  players on the list selected, not the waiting list.
- [ ] A session started from a sign-up is listed on the sign-up's page with
  its state, and its page links back to the sign-up.
- [ ] While that session is active, `Start Session` on Home becomes
  `Open Session`; another `Start Session` on the sign-up waits as
  `Up next`.
- [ ] Two sessions of a sign-up can be played at the same time, and the sign-up
  lists both as `Active`.
- [ ] Once a session has started from a sign-up, its page has the tabs
  `List`, `Sessions` and `Standings`; before that, it has no tabs.
- [ ] The sign-up opens on `Sessions` while one of its sessions is active,
  and on `Standings` otherwise; a session opens on `Matches` while it is
  active, and on `Standings` once it is completed.
- [ ] `Sessions` lists the sign-up's sessions newest first, with the current
  match of those being played, the top three of completed ones, and the
  sessions each one up next starts after.
- [ ] `Clone Session` on the sign-up's date adds the clone to the same
  sign-up; a session from an earlier day is cloned to today as an
  independent session.
- [ ] Sessions started with `New Session` are independent.
- [ ] Deleting a sign-up keeps its sessions and their scores.

### 23.10 Scores

- [ ] Only administrators of the club can save or edit final scores.
- [ ] Equal scores and invalid values are rejected.
- [ ] A saved score determines the winner.
- [ ] A stale concurrent save is rejected instead of silently overwriting
  data.
- [ ] Scores are picked on scroll wheels from 0 to 30 that start at 21, with
  no keyboard.
- [ ] The wheels are in the current match's own line in the match list. After
  a save that line shows the score, marked `Saved`, and the highlight and the
  wheels move to the next match.
- [ ] While a session is active, older finished matches fold into one line
  that `Show` unfolds; the match saved last always shows.
- [ ] Score wheels are labeled with player names; `Team A` and `Team B` never
  appear.
- [ ] Saving a result and advancing the session succeed or fail together.
- [ ] If a save cannot reach the server, the wheels keep the picked score and
  tapping again saves it.
- [ ] A session page opened before a new version is deployed still saves
  scores after it.

### 23.11 History and Standings

- [ ] `My History` lists only the player's finished matches in the current
  club, newest first, 20 at a time.
- [ ] History totals cover all finished matches in the club, not only the
  loaded page.
- [ ] Win rate is rounded to one decimal place and shows `—` with no matches.
- [ ] Session Detail shows wins, losses and point difference for each player,
  updated after every saved or corrected score.
- [ ] Players are ranked by wins, then point difference; equal players share
  a rank.
- [ ] A sign-up's `Standings` ranks every player of its sessions over all
  their finished matches, shows matches played, and marks players who were
  not in every session.
- [ ] The viewer's own row is highlighted in both standings.

### 23.12 Language and Device

- [ ] Every screen, message and email is available in English and Chinese.
- [ ] An unexpected failure shows an error page in the user's language with
  a button to reload.
- [ ] The first visit shows Simplified Chinese, and the chosen language is
  saved to the account.
- [ ] Every screen works on a phone 360 pixels wide without sideways
  scrolling.

### 23.13 Usage Statistics

- [ ] Each screen an account holder opens is recorded with the account, the
  screen and tab, the club when there is one, and the time; opening the same
  screen and tab of the same club again within one minute is recorded once.
- [ ] Visitors who are not logged in and the platform owner are not recorded.
- [ ] Each day an account opens a screen is recorded once as daily activity.
- [ ] Only the platform owner can open `Usage`, from `Platform`; anyone else
  gets the not-found page.
- [ ] `Usage` shows active accounts in the last 7 and 30 days, accounts
  created in the last 30 days, and active clubs in the last 30 days.
- [ ] `Usage` shows active accounts for each of the last 12 weeks, weeks
  starting on Monday in the platform time zone.
- [ ] Each club shows its active members, sign-ups, sessions started and
  scores recorded in the last 30 days, and the day it was last used.
- [ ] The page log is newest first, 50 per page, and can be filtered by
  account or club; it never shows what a page contained.
- [ ] `Platform` has the tabs `Users`, `Clubs` and `Usage`; tapping a club shows
  its members and those waiting to join it.
- [ ] `Users` lists every account with its clubs and roles, people in no club
  first, then those waiting for approval; it can be searched and filtered, and
  only the platform owner can open it.
- [ ] Page views older than 90 days and daily activity older than 13 months
  are removed.
- [ ] The login screen and `Account` tell users which pages they open is
  recorded, in English and Chinese.

### 23.14 Look and Navigation

- [ ] Inside a club, every screen has a tab bar with `Home`, `Matches`,
  `Sign-ups`, `Sessions` and `Me`, and the tab of the screen being shown is
  highlighted.
- [ ] The top bar shows the logo and the current club, which switches clubs;
  it has no menu.
- [ ] Me has My History, Club Settings, Account, Language and Sign out;
  administrators also see Members, and the platform owner Platform.
- [ ] Before the user is in any club there is no tab bar, and Me is opened
  from the top bar.
- [ ] Every player in a sign-up list or a match card has a circle with the
  first letter of their name, in the same colour for the same name on every
  screen.
- [ ] A sign-up's list shows an `Open spot` row for each free place;
  `Copy for WeChat` leaves them out.
- [ ] In match lists the winning pair is bold, the losing pair grey, and the
  viewer's own name green.
- [ ] The match list, My History, the schedule review and the score wheels
  show a pair as two lines, one player on each, without `+`.
- [ ] My Matches groups matches under their session, with the user's pair on
  the left.
- [ ] Empty My Matches, My History, Sessions and Sign-ups show an icon, a
  title and one line of help.
- [ ] Tabs, buttons and list rows that lead somewhere have icons, and the
  browser loads no icon, font or picture from another server.

## 24. Future Enhancements (Out of Scope)

- Nine or more players
- Repeating sign-ups every week automatically
- Multiple courts within one session
- Avoiding teammate pairs that already played together in an earlier session
  of the same evening
- Dynamic rotation after late arrivals, early departures or injuries
- Player skill levels and balanced teams
- Live scoring
- Partner win-rate analytics
- All-time leaderboards and rankings
- Notification emails, such as an approved join request or a new session
- Adding the app to the phone's home screen
- Dark mode
- A public club directory
- Deleting accounts and clubs within the app
- Copying backups off the server
- Fee splitting
- Club administrators seeing their own club's usage
- Exporting usage data

[issue #21]: https://github.com/zhan9san/badminton-club/issues/21
[issue #31]: https://github.com/zhan9san/badminton-club/issues/31
