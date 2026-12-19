Feature: Visibility
  Members see everything in their own club and nothing from other clubs.

  Background:
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Kevin, Tony, Wang, Zhe"
    And "Amy" is a member of club "Wed"
    And a session "Week 1" in club "Wed" with players "Jack, Kevin, Tony, Wang, Zhe"
    And the first 1 matches of session "Week 1" are scored

  Scenario: A member sees every session, score and standings of their club, read-only
    Given I am logged in as "Amy"
    When I open the sessions page of club "Wed"
    Then I see "Week 1"
    When I open the session "Week 1"
    Then I see "Current: Match 2/5"
    And I do not see a "Save Result and Open Next Match" button
    And I do not see a "End Session" button
    And I do not see "Edit Result"
    When I open the "Standings" tab
    Then I see "Standings after Match 1/5"

  Scenario: My Matches shows only my own matches
    Given I am logged in as "Amy"
    When I open My Matches of club "Wed"
    Then I see "No matches yet."
    And I see "An admin will add you to a session."

  Scenario: Someone who is not a member sees nothing of the club
    Given I am logged in as "Nora"
    When I open the home page of club "Wed"
    Then I see "Page not found"
    When I open the session "Week 1"
    Then I see "Page not found"

  Scenario: A person with a pending request sees only the club's name
    Given "Nora" has requested to join club "Wed" as "Nora"
    And I am logged in as "Nora"
    When I open the sessions page of club "Wed"
    Then I see "Page not found"
    When I open the join link of club "Wed"
    Then I see "Waiting for an admin of Wed to approve."

  Scenario: Data from one club never appears in another club
    Given a club "Sun" with admin "Amy"
    And I am logged in as "Amy"
    When I open the sessions page of club "Sun"
    Then I see "No sessions yet."
    And I do not see "Week 1"
    When I open the session "Week 1" through club "Sun"
    Then I see "Page not found"

  Scenario: Only administrators see email addresses
    Given I am logged in as "Amy"
    When I open the session "Week 1"
    Then the page shows no email addresses
    When I open the members page of club "Wed"
    Then I see "Page not found"
    When I am logged in as "Jack"
    And I open the members page of club "Wed"
    Then I see the email of "Amy"
