@human-check
Feature: Human check before a login code is sent
  With the bot check (Cloudflare Turnstile) on, a login code is sent only after
  the check passes. These scenarios run against a second test server that uses
  Cloudflare's test keys, which always pass, so they need internet access.

  Scenario: A login code is sent once the human check passes
    When I open the login page
    Then the human check passes
    When I send a login code to "Nora"
    Then "Nora" has received 1 login code by email

  Scenario: The human check comes back after switching to password login and back
    When I open the login page
    And I switch to password login and back
    Then the human check passes
    When I send a login code to "Nora"
    Then "Nora" has received 1 login code by email

  Scenario: Resending a code shows a new human check
    When I open the login page
    And I send a login code to "Nora"
    And the resend countdown ends
    Then the human check passes
    When I resend the code
    Then "Nora" has received 2 login codes by email

  Scenario: After a refused request, a code can be asked for again without reloading the page
    When I open the login page
    And I send a login code to "Nora"
    And I open the login page
    And I send a login code to "Nora"
    Then I see the error "Please wait"
    When 61 seconds pass
    And I send a login code to "Nora"
    Then "Nora" has received 2 login codes by email

  Scenario: A human check that cannot load offers another try
    Given Cloudflare cannot be reached
    When I open the login page
    And I enter the email of "Nora"
    Then I am offered to try the human check again
    When Cloudflare can be reached again
    And I try the human check again
    Then the human check passes
    And the offer to try again is gone
    And the email of "Nora" is still entered

  Scenario: A human check that takes too long offers another try
    Given Cloudflare does not answer
    When I open the login page
    Then I am not yet offered to try the human check again
    And I am offered to try the human check again
    When Cloudflare can be reached again
    And I try the human check again
    Then the human check passes
    And the offer to try again is gone
