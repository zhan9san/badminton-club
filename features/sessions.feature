Feature: Session flow
  An administrator creates a session, reviews the schedule, starts it,
  and scores matches in order. A match whose players aren't ready can be
  played later. A session still open 12 hours after it started ends by itself.

  Background:
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Amy, Kevin, Tony, Wang, Zhe"
    And I am logged in as "Jack"

  Scenario: The admin reviews, regenerates or goes back, and nothing is saved before confirming
    When I start a new session "Week 1" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And I click "Generate Full Schedule"
    Then the schedule has 9 matches
    When I click "Regenerate Schedule"
    Then the schedule has 9 matches
    When I click "Back"
    Then I see "Generate Full Schedule"
    And club "Wed" has 0 sessions
    When I click "Generate Full Schedule"
    And I click "Confirm and Start"
    Then I see "Current: Match 1/9"
    And club "Wed" has 1 session

  Scenario: New Session suggests a name from the date and the day's session number
    Given a session "abc" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When I open the new session page of club "Wed"
    Then the session name is today's date and "02"
    When I fill "Date" with "2026-12-01"
    Then the session name is "2026-12-01 01"
    When I fill "Session name" with "Friday fun"
    And I fill "Date" with "2026-12-02"
    Then the session name is "Friday fun"

  Scenario: Clone Session opens a review, and leaving it creates nothing
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And all matches of session "Week 1" are scored
    When I open the session "Week 1"
    And I click "Clone Session"
    Then I see "Nothing is saved until you confirm."
    And the players "Jack, Amy, Kevin, Tony, Wang, Zhe" are ticked for the clone
    And the schedule has 9 matches
    And I do not see a "Start After" button
    When I open the session "Week 1"
    Then club "Wed" has 1 session

  Scenario: Changing the players of a clone remakes its matches
    Given the club "Wed" has players "Lucy"
    And a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And all matches of session "Week 1" are scored
    When I open the session "Week 1"
    And I click "Clone Session"
    And I untick the player "Tony"
    Then the schedule has 5 matches
    When I untick the player "Zhe"
    Then the schedule has 0 matches
    And I see "Select 5 to 8 players."
    And the "Start Now" button is disabled
    When I click "+ Add players"
    And I click "Lucy"
    Then the schedule has 5 matches
    When I fill "New player name" with "Ben"
    And I click "Add"
    Then the players "Jack, Amy, Kevin, Wang, Lucy, Ben" are ticked for the clone
    And the schedule has 9 matches
    When I click "Generate Again"
    Then the schedule has 9 matches
    When I click "Edit name and date"
    And I fill "Session name" with "Late game"
    And I click "Start Now"
    Then I see "Current: Match 1/9"
    And I see "Late game"
    And club "Wed" has 2 sessions

  Scenario: A clone started now is played at the same time as the session it was cloned from
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And the first 3 matches of session "Week 1" are scored
    When I open the session "Week 1"
    And I click "Clone Session"
    Then I see "Week 1 is still being played (3/9 matches played)."
    And I see "Also in Week 1: Jack, Amy, Kevin, Tony, Wang, Zhe."
    When I untick the player "Tony"
    Then I see "Also in Week 1: Jack, Amy, Kevin, Wang, Zhe."
    When I click "Start Now"
    Then I see "Current: Match 1/5"
    When I save the score 21 to 15 for the current match
    Then I see "Current: Match 2/5"
    When I open the session "Week 1"
    Then I see "Current: Match 4/9"
    When I save the score 21 to 15 for the current match
    Then I see "Current: Match 5/9"
    When I open the home page of club "Wed"
    Then Home shows the matches "Match 2/5, Match 5/9" being played

  Scenario: A clone put up next starts when the last match of the one ahead is saved
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And the first 8 matches of session "Week 1" are scored
    When I open the session "Week 1"
    And I click "Clone Session"
    And I click "Start After"
    Then I see "is up next."
    And I see "Current: Match 9/9"
    And club "Wed" has 2 sessions
    When I click "Open"
    Then I see "Up next: starts when Week 1 ends."
    And the session shows 9 matches
    And I do not see "End Session"
    When I open the session "Week 1"
    And I save the score 21 to 15 for the current match
    Then I see "Week 1 is completed."
    And I see "Current: Match 1/9"

  Scenario: A clone whose earlier session ends during the review starts when confirmed
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When I open the session "Week 1"
    And I click "Clone Session"
    Then I see "Start After"
    Given all matches of session "Week 1" are scored
    When I click "Start After"
    Then I see "Current: Match 1/9"

  Scenario: A session up next can be started now while the one ahead goes on
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When I open the session "Week 1"
    And I click "Clone Session"
    And I click "Start After"
    And I click "Open"
    And I click "Start Now"
    Then I see "Current: Match 1/9"
    And I do not see "Up next: starts when"
    When I open the session "Week 1"
    Then I see "Current: Match 1/9"

  Scenario: A session up next can change players, get a new schedule or be deleted until it starts
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When I open the session "Week 1"
    And I click "Clone Session"
    And I click "Start After"
    And I click "Open"
    And I click "Generate Again"
    Then I see "A new schedule is ready."
    When I click "Change Players"
    Then only the players "Jack, Amy, Kevin, Tony, Wang, Zhe" are ticked
    When I untick the player "Zhe"
    And I click "Generate Full Schedule"
    And I click "Save Changes"
    Then I see "Up next: starts when Week 1 ends."
    And the session shows 5 matches
    When I click "Delete Session"
    And I confirm
    Then club "Wed" has 1 session

  Scenario: A clone keeps its draft when the connection drops
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And all matches of session "Week 1" are scored
    When I open the session "Week 1"
    And I click "Clone Session"
    And I untick the player "Tony"
    And the connection drops
    And I click "Start Now"
    Then I see the error "That did not go through. Check your connection and tap again."
    And the schedule has 5 matches
    When the connection comes back
    And I click "Start Now"
    Then I see "Current: Match 1/5"
    And club "Wed" has 2 sessions

  Scenario: Members do not see the clone and change buttons
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And I am logged in as "Amy"
    When I open the session "Week 1"
    Then I do not see "Clone Session"

  Scenario: Confirming without a connection keeps the draft for another try
    When I start a new session "Week 1" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And I click "Generate Full Schedule"
    And the connection drops
    And I click "Confirm and Start"
    Then I see the error "That did not go through. Check your connection and tap again."
    And the schedule has 9 matches
    And club "Wed" has 0 sessions
    When the connection comes back
    And I click "Confirm and Start"
    Then I see "Current: Match 1/9"
    And club "Wed" has 1 session

  Scenario: Leaving the review screen discards the draft
    When I start a new session "Week 1" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And I click "Generate Full Schedule"
    And I open the sessions page of club "Wed"
    Then I see "No sessions yet."

  Scenario: An admin adds a new player from the New Session screen
    When I open the new session page of club "Wed"
    And I click "+ Add new player"
    And I fill "New player name" with "Lucy"
    And I click "Add"
    Then I see "Selected players: 1 (5 to 8)"
    And club "Wed" has 1 player named "Lucy"

  Scenario: Matches are scored in schedule order
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When I open the session "Week 1"
    Then only the current match has score wheels
    And I see "Current: Match 1/9"
    When I save the score 21 to 15 for the current match
    Then I see "Current: Match 2/9"
    And match 1 shows "21 : 15"
    And only the current match has score wheels

  Scenario: An admin plays the current match later, and it is played right after the next one
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When I open the session "Week 1"
    And I click "Play Later"
    Then I see "Match 1 moved to later. It will be played after match 2."
    And I see "Current: Match 2/9"
    And match 1 shows "Moved to later"
    When I save the score 21 to 15 for the current match
    Then I see "Current: Match 1/9"
    When I save the score 21 to 17 for the current match
    Then I see "Current: Match 3/9"
    And match 1 shows "21 : 17"

  Scenario: The last match left to play cannot be played later
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang"
    And the first 4 matches of session "Week 1" are scored
    When I open the session "Week 1"
    Then I do not see a "Play Later" button

  Scenario: Home tells a player whose match was moved to later that they are up next
    Given "Amy" is a member of club "Wed"
    And a five-player session "Week 1" in club "Wed" with this schedule:
      | pair 1     | pair 2     |
      | Amy+Wang   | Kevin+Tony |
      | Kevin+Jack | Tony+Wang  |
      | Tony+Amy   | Wang+Jack  |
      | Wang+Kevin | Jack+Amy   |
      | Jack+Tony  | Amy+Kevin  |
    When I open the session "Week 1"
    And I click "Play Later"
    And I am logged in as "Amy"
    And I open the home page of club "Wed"
    Then I see "You're up next · Match 1/5"

  Scenario: Saving the last match completes the session
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang"
    And the first 4 matches of session "Week 1" are scored
    When I open the session "Week 1"
    And I save the score 21 to 19 for the current match
    Then I see "This session is completed."
    And session "Week 1" is completed

  Scenario: Ending a session early removes unplayed matches and keeps finished ones
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And the first 2 matches of session "Week 1" are scored
    When I open the session "Week 1"
    And I click "End Session"
    Then I see "End this session? 7 unplayed matches will be removed. Finished matches still count."
    When I confirm
    Then I see "This session is completed."
    And the "Matches" tab is open
    And the session shows 2 matches
    When I open the "Standings" tab
    Then I see "Final standings"

  Scenario: A session with no finished matches can be deleted instead of ended
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When I open the session "Week 1"
    Then I do not see a "End Session" button
    When I click "Delete Session"
    And I confirm
    Then I see "No sessions yet."

  Scenario: An admin edits a session's name and date
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang"
    When I open the session "Week 1"
    And I click "Edit name and date"
    And I fill "Session name" with "Week One"
    And I fill "Date" with "2026-12-01"
    And I click "Save"
    Then I see "Week One"
    And I see "2026-12-01"

  Scenario: Home shows the current match to admins and other members, and the next match to its players
    Given "Amy" is a member of club "Wed"
    And "Lily" is a member of club "Wed"
    And a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When I open the home page of club "Wed"
    Then the Home card tells "Jack" when they play next in session "Week 1"
    And the Home card shows the pairs of the current match of session "Week 1"
    And the Home card says "Enter score"
    When I am logged in as "Amy"
    And I open the home page of club "Wed"
    Then the Home card tells "Amy" when they play next in session "Week 1"
    When I am logged in as "Lily"
    And I open the home page of club "Wed"
    Then the Home card says "Now playing"
    And the Home card says "Match 1/9"
    And the Home card shows the pairs of the current match of session "Week 1"
    And the Home card says "Open session"

  Scenario: An active session says when it ends by itself
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When I open the session "Week 1"
    Then the page says session "Week 1" ends automatically 12 hours after it started

  Scenario: A session still open 12 hours after it started ends by itself, and finished matches still count
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And the first 3 matches of session "Week 1" are scored
    When 11 hours pass
    And I open the session "Week 1"
    Then I see "Current: Match 4/9"
    When 1 hour passes
    And I open the session "Week 1"
    Then I see "This session ended automatically 12 hours after it started."
    And the "Standings" tab is open
    When I open the "Matches" tab
    Then the session shows 3 matches
    And session "Week 1" is completed
    And I do not see "Ends automatically"

  Scenario: A session with no scores is deleted 12 hours after it started
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    When 12 hours pass
    And I open the sessions page of club "Wed"
    Then I see "No sessions yet."
    And club "Wed" has 0 sessions
