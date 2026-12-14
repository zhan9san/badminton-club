Feature: Players and administrators
  Administrators manage the club's players. Members can rename only themselves.

  Background:
    Given a club "Wed" with admin "Jack"
    And I am logged in as "Jack"

  Scenario: An admin adds, renames, deactivates and reactivates a player
    When I add the player "Kevin" to club "Wed"
    Then the players list shows "Kevin" as "No account"
    When I open the player "Kevin" of club "Wed"
    And I fill "Name" with "Kev"
    And I click "Rename"
    Then I see "Saved."
    When I click "Deactivate"
    Then the player tags show "Inactive"
    When I click "Reactivate"
    Then the player tags do not show "Inactive"

  Scenario: Duplicate active names are rejected, ignoring letter case
    Given the club "Wed" has players "Kevin"
    When I open the members page of club "Wed"
    And I fill "Name" with "KEVIN"
    And I click "Add player"
    Then I see the error "\"KEVIN\" is already used by an active player in this club."

  Scenario: A deactivated player's name can be reused, and the old player cannot be reactivated while it is
    Given the club "Wed" has players "Kevin"
    And the player "Kevin" of club "Wed" is deactivated
    When I add the player "Kevin" to club "Wed"
    And I open the inactive player "Kevin" of club "Wed"
    And I click "Reactivate"
    Then I see the error "\"Kevin\" is already used by an active player in this club."

  Scenario: Players without accounts can be selected for sessions
    Given the club "Wed" has players "Amy, Kevin, Tony, Wang"
    When I start a new session "Week 1" with players "Jack, Amy, Kevin, Tony, Wang"
    Then I see "Selected players: 5 (exactly 5 or 6)"

  Scenario: A member can rename their own player and no other
    Given "Amy" is a member of club "Wed"
    And I am logged in as "Amy"
    When I open the settings page of club "Wed"
    And I fill "My name in this club" with "Amy L"
    And I click "Save"
    Then I see "Saved."
    And club "Wed" has 1 player named "Amy L"
    When I open the members page of club "Wed"
    Then I see "Page not found"

  Scenario: An admin gives and removes admin rights
    Given "Amy" is a member of club "Wed"
    When I open the player "Amy" of club "Wed"
    And I click "Make admin"
    Then the player tags show "Admin"
    When I click "Remove admin"
    Then the player tags do not show "Admin"

  Scenario: The last admin cannot lose admin rights or leave
    When I open the player "Jack" of club "Wed"
    And I click "Remove admin"
    Then I see the error "The last admin of a club cannot leave, be removed, or lose admin rights."
    When I open the settings page of club "Wed"
    And I click "Leave club"
    And I confirm
    Then I see the error "The last admin of a club cannot leave, be removed, or lose admin rights."

  Scenario: Merging a duplicate player into a hand-added player
    Given the club "Wed" has players "Kevin, Tony, Wang, Zhe"
    And a session "Week 1" in club "Wed" with players "Jack, Kevin, Tony, Wang, Zhe"
    And all matches of session "Week 1" are scored
    And "Kevin W" is a member of club "Wed"
    When I open the player "Kevin W" of club "Wed"
    And I choose to merge into "Kevin"
    Then I see "Merge \"Kevin W\" into \"Kevin\"?"
    And I see "Kevin W: 0 matches · has an account"
    And I see "Kevin: 4 matches · no account"
    And I see "After merging, Kevin has the account and 4 matches."
    When I click "Merge"
    Then the player tags show "Account"
    And club "Wed" has 0 players named "Kevin W"
    When I am logged in as "Kevin W"
    And I open My History of club "Wed"
    Then my history totals show 4 matches

  Scenario: Merging is refused when both players have accounts
    Given "Amy" is a member of club "Wed"
    And "Bob" is a member of club "Wed"
    When I open the player "Bob" of club "Wed"
    And I choose to merge into "Amy"
    Then I see the error "Both players have accounts, so they cannot be merged."
    And I do not see a "Merge" button

  Scenario: Merging is refused when the players appear in the same session
    Given the club "Wed" has players "Kevin, Tony, Wang, Zhe"
    And a session "Week 1" in club "Wed" with players "Jack, Kevin, Tony, Wang, Zhe"
    When I open the player "Tony" of club "Wed"
    And I choose to merge into "Kevin"
    Then I see the error "These players played in the same session, so they cannot be merged."
