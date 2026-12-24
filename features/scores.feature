Feature: Scores and standings
  Only administrators save and correct final scores. Standings are calculated
  from the finished matches of one session.

  Background:
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Amy, Kevin, Tony, Wang"
    And a five-player session "Week 1" in club "Wed" with this schedule:
      | pair 1       | pair 2       |
      | Jack + Amy   | Kevin + Tony |
      | Jack + Kevin | Amy + Wang   |
      | Jack + Tony  | Kevin + Wang |
      | Jack + Wang  | Amy + Tony   |
      | Amy + Kevin  | Tony + Wang  |
    And I am logged in as "Jack"

  Scenario: Score wheels are labeled with the players' names, never Team A or Team B
    When I open the session "Week 1"
    Then I see a score wheel labeled "Jack + Amy"
    And I see a score wheel labeled "Kevin + Tony"
    And every pair in the match list shows one player per line
    And I do not see "Team A"
    And I do not see "Team B"

  Scenario: An admin scrolls the losing pair's wheel and saves, with no keyboard
    When I open the session "Week 1"
    Then the score wheels show 21 and 21
    When I scroll the score wheel of "Kevin + Tony" 6 numbers lower
    Then the score wheels show 21 and 15
    When I click "Save Result and Open Next Match"
    Then match 1 shows "21 : 15"

  Scenario: A saved score shows in its own line and the highlight moves to the next match
    When I open the session "Week 1"
    Then match 1 is highlighted as the current match
    When I save the score 21 to 15 for the current match
    Then match 1 shows "21 : 15"
    And match 1 shows "Saved"
    And match 2 is highlighted as the current match
    And the score wheels show 21 and 21

  Scenario: Older results fold away while the session is played, and unfold when it ends
    Given the first 2 matches of session "Week 1" are scored
    When I open the session "Week 1"
    And I save the score 21 to 15 for the current match
    Then match 3 shows "21 : 15"
    And match 1 is folded away
    And match 2 is folded away
    When I click "2 earlier results Show"
    Then match 1 shows "21 : 11"
    When I click "2 earlier results Hide"
    Then match 1 is folded away
    When I save the score 21 to 15 for the current match
    And I save the score 21 to 15 for the current match
    Then I see "This session is completed."
    And match 5 shows "Saved"
    And the session shows 5 matches

  Scenario: Tapping a number and saving straight away saves that number
    When I open the session "Week 1"
    And I tap 19 on the score wheel of "Kevin + Tony"
    And I click "Save Result and Open Next Match"
    Then match 1 of session "Week 1" is saved as 21:19

  Scenario: Saving without a connection keeps the picked score for another tap
    When I open the session "Week 1"
    And I tap 15 on the score wheel of "Kevin + Tony"
    And the connection drops
    And I click "Save Result and Open Next Match"
    Then I see the error "That did not go through. Check your connection and tap again."
    And the score wheels show 21 and 15
    When the connection comes back
    And I click "Save Result and Open Next Match"
    Then match 1 of session "Week 1" is saved as 21:15

  Scenario: Saving on a page left open after the session ended by itself changes nothing and says why
    Given match 1 of session "Week 1" ended 21:15
    When I open the session "Week 1"
    And 12 hours pass
    And I tap 15 on the score wheel of "Amy + Wang"
    And I click "Save Result and Open Next Match"
    Then I see the error "This session has ended, so nothing was changed."
    And I see "This session ended automatically 12 hours after it started."
    And session "Week 1" is completed
    And the session shows 1 matches

  Scenario: Saving the wheels unchanged is refused, because equal scores are not allowed
    When I open the session "Week 1"
    And I click "Save Result and Open Next Match"
    Then I see the error "Scores cannot be equal."
    And I see "Current: Match 1/5"

  Scenario: The wheels also work with the arrow keys
    When I open the session "Week 1"
    And I press "ArrowDown" on the score wheel of "Jack + Amy"
    And I press "PageUp" on the score wheel of "Kevin + Tony"
    Then the score wheels show 22 and 16

  Scenario: A saved score decides the winner and the standings rank by wins, then point difference
    When I open the session "Week 1"
    Then the "Matches" tab is open
    When I save the score 21 to 10 for the current match
    And I open the "Standings" tab
    Then I see "Standings after Match 1/5"
    And the standings are:
      | rank | player     | W | L | +/- |
      | 1    | Jack (you) | 1 | 0 | +11 |
      | 1    | Amy        | 1 | 0 | +11 |
      | 3    | Wang       | 0 | 0 | 0   |
      | 4    | Kevin      | 0 | 1 | -11 |
      | 4    | Tony       | 0 | 1 | -11 |
    When I open the "Matches" tab
    And I save the score 21 to 19 for the current match
    And I open the "Standings" tab
    Then the standings are:
      | rank | player     | W | L | +/- |
      | 1    | Jack (you) | 2 | 0 | +13 |
      | 2    | Amy        | 1 | 1 | +9  |
      | 3    | Kevin  | 1 | 1 | -9  |
      | 4    | Wang   | 0 | 1 | -2  |
      | 5    | Tony   | 0 | 1 | -11 |

  Scenario: Correcting a score shows the old and new scores and updates the standings
    Given match 1 of session "Week 1" ended 21:10
    When I open the session "Week 1"
    And I correct match 1 to 10 and 21
    Then I see "Replace the saved score Jack + Amy 21 : 10 Kevin + Tony with Jack + Amy 10 : 21 Kevin + Tony?"
    When I confirm
    Then match 1 shows "10 : 21"
    When I open the "Standings" tab
    Then the standings are:
      | rank | player     | W | L | +/- |
      | 1    | Kevin      | 1 | 0 | +11 |
      | 1    | Tony       | 1 | 0 | +11 |
      | 3    | Wang       | 0 | 0 | 0   |
      | 4    | Jack (you) | 0 | 1 | -11 |
      | 4    | Amy        | 0 | 1 | -11 |

  Scenario: Members cannot save or edit scores
    Given match 1 of session "Week 1" ended 21:10
    And "Lily" is a member of club "Wed"
    And I am logged in as "Lily"
    When I open the session "Week 1"
    Then I do not see a "Save Result and Open Next Match" button
    And I do not see "Edit Result"
    When I open the "Standings" tab
    Then I see "Standings after Match 1/5"

  Scenario: A stale save from a second admin is rejected instead of overwriting
    Given "Amy" is an admin of club "Wed"
    And "Amy" has the session "Week 1" open on another browser
    When I open the session "Week 1"
    And I save the score 21 to 15 for the current match
    And on the other browser "Amy" saves the score 10 to 21 for the current match
    Then the other browser shows "Someone else saved this match first."
    And match 1 of session "Week 1" is saved as 21:15

  Scenario: A second admin's page cannot score a match that was moved to later
    Given "Amy" is an admin of club "Wed"
    And "Amy" has the session "Week 1" open on another browser
    When I open the session "Week 1"
    And I click "Play Later"
    And on the other browser "Amy" saves the score 10 to 21 for the current match
    Then the other browser shows "This is no longer the current match."
    And the other browser shows "Current: Match 2/5"
    And match 1 of session "Week 1" has no score
