Feature: Usage statistics
  The platform owner sees whether and how the site is used: which screens each
  account opened and when, and each club's numbers for the last 30 days.
  Nobody else can see them, and everyone is told that the screens they open are
  recorded.

  Background:
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Kevin, Tony, Wang, Zhe"
    And "Amy" is a member of club "Wed"
    And a session "Week 1" in club "Wed" with players "Jack, Kevin, Tony, Wang, Zhe"

  Scenario: The platform owner sees which screens a member opened, and when
    Given I am logged in as "Amy"
    When I open the home page of club "Wed"
    And I open My History of club "Wed"
    And I open the session "Week 1"
    And I open the "Standings" tab
    And I open my account page
    And I am logged in as the platform owner
    And I open the usage page of club "Wed"
    Then the page log shows:
      | account | page                                   |
      | Amy     | Wed · Amy · Session Detail · Standings |
      | Amy     | Wed · Amy · Session Detail · Matches   |
      | Amy     | Wed · Amy · My History                 |
      | Amy     | Wed · Amy · Club Home                  |
    When I show only the page views of "Amy"
    Then the page log shows:
      | account | page                                   |
      | Amy     | Account                                |
      | Amy     | Wed · Amy · Session Detail · Standings |
      | Amy     | Wed · Amy · Session Detail · Matches   |
      | Amy     | Wed · Amy · My History                 |
      | Amy     | Wed · Amy · Club Home                  |
    And the page fits 360 pixels wide without sideways scrolling

  Scenario: Opening the same screen again within a minute is recorded once
    Given I am logged in as "Amy"
    When I open the home page of club "Wed"
    And I open the home page of club "Wed"
    And 2 minutes pass
    And I open the home page of club "Wed"
    And I am logged in as the platform owner
    And I open the usage page of club "Wed"
    Then the page log shows:
      | account | page                  |
      | Amy     | Wed · Amy · Club Home |
      | Amy     | Wed · Amy · Club Home |

  Scenario: Saving on a screen is not recorded as opening it again
    Given the first 1 matches of session "Week 1" are scored
    And I am logged in as "Jack"
    When I open the session "Week 1"
    And I click "End Session"
    And I confirm
    Then I see "This session is completed."
    When I am logged in as the platform owner
    And I open the usage page of club "Wed"
    Then the page log shows:
      | account | page                                  |
      | Jack    | Wed · Jack · Session Detail · Matches |

  Scenario: The platform owner sees each club's numbers from the Platform page
    Given all matches of session "Week 1" are scored
    And I am logged in as "Amy"
    When I open the home page of club "Wed"
    And I am logged in as the platform owner
    And I open the platform page
    And I click "Usage"
    Then I see "Active accounts per week"
    And the club "Wed" shows "Active members 1 of 2 · Sign-ups 0"
    And the club "Wed" shows "Sessions 1 · Scores 5"

  Scenario: The platform owner's own screens are not recorded
    Given "the platform owner" is a member of club "Wed"
    And I am logged in as the platform owner
    When I open the home page of club "Wed"
    And I open the usage page of club "Wed"
    Then I see "No page views yet."

  Scenario: Only the platform owner can open Usage
    Given I am logged in as "Jack"
    When I open the usage page
    Then I see "Page not found"

  Scenario: The login page and Account say that opened screens are recorded
    When I open the login page
    Then I see "We record which pages you open to see how the site is used."
    Given I am logged in as "Amy"
    When I open my account page
    Then I see "We record which pages you open to see how the site is used."
