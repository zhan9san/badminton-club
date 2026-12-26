Feature: Clubs and membership
  Anyone logged in can create a club. People join a club through its join link,
  and an administrator approves each request.

  Scenario: Anyone logged in can create a club and becomes its admin
    Given I am logged in as "Jack"
    When I open the home page
    And I click "Create a club"
    And I fill "Club name" with "Wednesday Badminton"
    And I fill "The name the club knows you by" with "Jack"
    And I click "Create club"
    Then I am on the home page of "Wednesday Badminton"
    When I tap "Me" in the tab bar
    Then I see "Administrator · Wednesday Badminton"
    And I see "Members"

  Scenario: An account can create at most 5 clubs
    Given "Jack" has created 5 clubs
    And I am logged in as "Jack"
    When I open the create club page
    And I fill "Club name" with "Sixth"
    And I fill "The name the club knows you by" with "Jack"
    And I click "Create club"
    Then I see the error "You can create at most 5 clubs."

  Scenario: The platform owner creates a club and names its first admin by email
    Given I am logged in as the platform owner
    When I open the platform page
    And I open the "Clubs" tab
    And I click "Create club"
    And I fill "Club name" with "Owner Club"
    And I fill "First admin's name" with "Lily"
    And I fill "First admin's email" with the email of "Lily"
    And I click "Create club"
    Then I see "Club created."
    And the "Clubs" tab is open
    And I see "Waiting for Lily"
    When I log in as "Lily" with an emailed code
    Then I am on the home page of "Owner Club"
    When I tap "Me" in the tab bar
    Then I see "Members"

  Scenario: A person requests to join and an admin approves them as a new player
    Given a club "Wed" with admin "Jack"
    And I am logged in as "Nora"
    When I open the join link of club "Wed"
    And I fill "What name does the club know you by?" with "Nora"
    And I click "Request to join"
    Then I see "Waiting for an admin of Wed to approve."
    When I am logged in as "Jack"
    And I open the home page of club "Wed"
    Then I see "1 join request"
    When I open the members page of club "Wed"
    And I click "Approve as new player"
    Then the players list shows "Nora" as "Account"
    When I am logged in as "Nora"
    And I open the home page
    Then I am on the home page of "Wed"

  Scenario: An admin approves a request as an existing player without an account
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Kevin, Tony, Wang, Zhe"
    And a session "Week 1" in club "Wed" with players "Jack, Kevin, Tony, Wang, Zhe"
    And all matches of session "Week 1" are scored
    And "Kevin" has requested to join club "Wed" as "Kevin"
    And I am logged in as "Jack"
    When I open the members page of club "Wed"
    Then I see "matches \"Kevin\""
    When I click "Approve as Kevin"
    Then the players list shows "Kevin" as "Account"
    And club "Wed" has 1 player named "Kevin"
    When I am logged in as "Kevin"
    And I open My History of club "Wed"
    Then my history totals show 4 matches

  Scenario: A declined person sees the result and may request again
    Given a club "Wed" with admin "Jack"
    And "Nora" has requested to join club "Wed" as "Nora"
    And I am logged in as "Jack"
    When I open the members page of club "Wed"
    And I click "Decline"
    And I am logged in as "Nora"
    And I open the home page
    Then I see "Your request to join Wed was declined."
    When I open the join link of club "Wed"
    And I click "Request to join"
    Then I see "Waiting for an admin of Wed to approve."

  Scenario: A pending request can be cancelled
    Given a club "Wed" with admin "Jack"
    And "Nora" has requested to join club "Wed" as "Nora"
    And I am logged in as "Nora"
    When I open the home page
    And I click "Cancel request"
    Then I do not see "Waiting for approval:"

  Scenario: The name of a member who has an account cannot be requested
    Given a club "Wed" with admin "Jack"
    And I am logged in as "Nora"
    When I open the join link of club "Wed"
    And I fill "What name does the club know you by?" with "jack"
    And I click "Request to join"
    Then I see the error "\"jack\" is already a member of this club. Enter another name"

  Scenario: Resetting the join link makes the old link stop working
    Given a club "Wed" with admin "Jack"
    And I remember the join link of club "Wed"
    And I am logged in as "Jack"
    When I open the settings page of club "Wed"
    And I click "Reset link"
    And I confirm
    And I am logged in as "Nora"
    And I open the remembered join link
    Then I see "This join link is not valid."
    When I open the join link of club "Wed"
    Then I see "What name does the club know you by?"

  Scenario: A player added with an email becomes a member as soon as that email logs in
    Given a club "Wed" with admin "Jack"
    And I am logged in as "Jack"
    When I open the members page of club "Wed"
    And I fill "Name" with "Tina"
    And I fill "Email (optional)" with the email of "Tina"
    And I click "Add player"
    Then the players list shows "Tina" as "Invited"
    When I log in as "Tina" with an emailed code
    Then I am on the home page of "Wed"

  Scenario: A member leaves the club and their player and history remain
    Given a club "Wed" with admin "Jack"
    And "Amy" is a member of club "Wed"
    And I am logged in as "Amy"
    When I open the settings page of club "Wed"
    And I click "Leave club"
    And I confirm
    Then I see "You're not in a club yet."
    And club "Wed" has the player "Amy" without an account

  Scenario: An admin removes a member's access
    Given a club "Wed" with admin "Jack"
    And "Amy" is a member of club "Wed"
    And I am logged in as "Jack"
    When I open the player "Amy" of club "Wed"
    And I click "Remove from club"
    And I confirm
    Then the player tags show "No account"
    When I am logged in as "Amy"
    And I open the home page of club "Wed"
    Then I see "Page not found"

  Scenario: One account belongs to several clubs and switches between them
    Given a club "Wed" with admin "Jack"
    And a club "Sun" with admin "Amy"
    And "Jack" is a member of club "Sun"
    And I am logged in as "Jack"
    When I open the home page of club "Wed"
    And I switch to the club "Sun"
    Then I am on the home page of "Sun"
    When I open the home page
    Then I am on the home page of "Sun"
