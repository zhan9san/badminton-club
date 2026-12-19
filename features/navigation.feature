Feature: Navigation
  Once the user is in a club, a tab bar at the bottom opens Home, Matches,
  Sign-ups, Sessions and Me, and marks the one the screen belongs to. Me holds
  the club's other screens, the account, the language and signing out. The club
  name at the top opens the list of clubs, which closes when the user taps
  anywhere else.

  Background:
    Given a club "Wed" with admin "Jack"
    And a club "Sun" with admin "Amy"
    And "Jack" is a member of club "Sun"

  Scenario: The tab bar opens each main screen and marks it
    Given I am logged in as "Jack"
    When I open the home page of club "Wed"
    Then "Home" is marked in the tab bar
    When I tap "Matches" in the tab bar
    Then I see "My Matches"
    And "Matches" is marked in the tab bar
    When I tap "Sign-ups" in the tab bar
    Then I see "New Sign-up"
    And "Sign-ups" is marked in the tab bar
    When I tap "Sessions" in the tab bar
    Then I see "New Session"
    And "Sessions" is marked in the tab bar
    When I tap "Home" in the tab bar
    Then I am on the home page of "Wed"

  Scenario: A screen inside a section keeps its tab marked
    Given the club "Wed" has players "Kevin, Tony, Wang, Zhe"
    And a session "Week 1" in club "Wed" with players "Jack, Kevin, Tony, Wang, Zhe"
    And I am logged in as "Jack"
    When I open the session "Week 1"
    Then "Sessions" is marked in the tab bar
    When I tap "Me" in the tab bar
    And I click "My History"
    Then "Me" is marked in the tab bar
    When I open my account page
    Then "Me" is marked in the tab bar

  Scenario: Me shows an admin the club's screens, the account and signing out
    Given I am logged in as "Jack"
    When I open the home page of club "Wed"
    And I tap "Me" in the tab bar
    Then I see "Administrator · Wed"
    And I see "My History"
    And I see "Members"
    And I see "Club Settings"
    And I see "Account"
    And I see "Sign out"
    And I do not see "Platform"

  Scenario: A member's Me has no Members
    Given I am logged in as "Jack"
    When I open the home page of club "Sun"
    And I tap "Me" in the tab bar
    Then I see "Member · Sun"
    And I see "My History"
    And I do not see "Members"

  Scenario: Before joining any club there is no tab bar and Me sits at the top
    Given I am logged in as "Nora"
    When I open the home page
    Then there is no tab bar
    When I click "Me"
    Then I see "Account"
    And I see "Sign out"
    And I do not see "My History"
    When I click "Sign out"
    Then I see the login page

  Scenario: The club list closes when tapping elsewhere
    Given I am logged in as "Jack"
    When I open the home page of club "Wed"
    And I open the club list
    Then the club list is open
    When I tap outside the club list
    Then the club list is closed

  Scenario: Escape closes the club list
    Given I am logged in as "Jack"
    When I open the home page of club "Wed"
    And I open the club list
    And I press Escape
    Then the club list is closed

  Scenario: The club list switches club
    Given I am logged in as "Jack"
    When I open the home page of club "Wed"
    And I open the club list
    And I click "Sun"
    Then I am on the home page of "Sun"
    And "Home" is marked in the tab bar
