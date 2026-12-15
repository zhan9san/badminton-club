Feature: Top bar menus
  The club list on the left and the menu on the right close when the user taps
  anywhere else, and only one of them is open at a time.

  Background:
    Given a club "Wed" with admin "Jack"
    And a club "Sun" with admin "Amy"
    And "Jack" is a member of club "Sun"
    And I am logged in as "Jack"
    And I open the home page of club "Wed"

  Scenario: The menu closes when tapping elsewhere
    When I open the menu
    Then the menu is open
    When I tap outside the menus
    Then the menu is closed

  Scenario: The club list closes when tapping elsewhere
    When I open the club list
    Then the club list is open
    When I tap outside the menus
    Then the club list is closed

  Scenario: Opening one list closes the other
    When I open the club list
    And I open the menu
    Then the menu is open
    And the club list is closed
    When I open the club list
    Then the club list is open
    And the menu is closed

  Scenario: Escape closes the menu
    When I open the menu
    And I press Escape
    Then the menu is closed
