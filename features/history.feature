Feature: My Matches and My History
  Each member sees their own upcoming matches and their own finished matches.

  Background:
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Kevin, Tony, Wang, Zhe"
    And "Amy" is a member of club "Wed"
    And I am logged in as "Amy"

  Scenario: My Matches lists only my upcoming and current matches
    Given a session "Week 1" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And the first 3 matches of session "Week 1" are scored
    When I open My Matches of club "Wed"
    Then My Matches lists the unfinished matches of "Amy" in session "Week 1"
    And every listed match includes "Amy"

  Scenario: My History lists my finished matches newest first, with totals
    Given a session "Old" on "2026-01-07" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And all matches of session "Old" are scored
    And a session "New" on "2026-01-14" in club "Wed" with players "Jack, Amy, Kevin, Tony, Wang"
    And the first 2 matches of session "New" are scored
    When I open My History of club "Wed"
    Then the history totals match the finished matches of "Amy" in club "Wed"
    And the first match in my history is from "2026-01-14"
    And every listed match includes "Amy"

  Scenario: History shows 20 matches at a time
    Given "Amy" has played 4 complete six-player sessions in club "Wed"
    When I open My History of club "Wed"
    Then I see 20 matches in my history
    And my history totals show 24 matches
    When I click "Load More"
    Then I see 24 matches in my history
    And I do not see a "Load More" button

  Scenario: Win rate shows a dash when there are no finished matches
    When I open My History of club "Wed"
    Then my history totals show 0 matches
    And the win rate shows "—"
    And I see "No finished matches yet."
