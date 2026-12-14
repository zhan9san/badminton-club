Feature: Accounts and login
  People log in with their email, using a code sent by email or a password.
  There is no separate sign-up form: the first code login creates the account.

  Scenario: A new email receives a code and entering it creates the account
    When I request a login code for "Nora"
    Then "Nora" receives a login code by email
    When I enter the code sent to "Nora"
    Then I am logged in
    And I see "You're not in a club yet."

  Scenario: A wrong code is rejected and shows how many tries are left
    When I request a login code for "Nora"
    And I enter a wrong code
    Then I see the error "Wrong code. 4 tries left."

  Scenario: A code stops working after 5 wrong entries
    When I request a login code for "Nora"
    And I enter a wrong code 5 times
    Then I see the error "Too many wrong entries. Request a new code."
    When I enter the code sent to "Nora"
    Then I see the error "This code has expired or is no longer valid."

  Scenario: A code expires after 10 minutes
    When I request a login code for "Nora"
    And 11 minutes pass
    And I enter the code sent to "Nora"
    Then I see the error "This code has expired or is no longer valid."

  Scenario: Requesting a new code makes the previous code invalid
    When I request a login code for "Nora"
    And I remember the code sent to "Nora"
    And 61 seconds pass
    And I request a login code for "Nora"
    And I enter the remembered code
    Then I see the error "Wrong code. 4 tries left."

  Scenario: A new code cannot be requested within 60 seconds
    When I request a login code for "Nora"
    And I request a login code for "Nora"
    Then I see the error "Please wait"
    When 61 seconds pass
    And I request a login code for "Nora"
    Then I see "We sent a 6-digit code to"

  Scenario: No email receives more than 10 codes a day
    Given 10 login codes were sent to "Nora" today
    When I request a login code for "Nora"
    Then I see the error "Too many codes were sent to this email today."

  Scenario: Logging in with a password
    Given an account "Amy" with the password "badminton123"
    When I log in as "Amy" with the password "badminton123"
    Then I am logged in

  Scenario: A wrong password never reveals whether the email has an account
    Given an account "Amy" with the password "badminton123"
    When I log in as "Amy" with the password "wrong-password"
    Then I see the error "Email or password is incorrect."
    When I log in as "Nobody" with the password "wrong-password"
    Then I see the error "Email or password is incorrect."

  Scenario: Password login is blocked for 15 minutes after 5 wrong tries, while code login still works
    Given an account "Amy" with the password "badminton123"
    When I log in as "Amy" with the password "wrong-password" 5 times
    And I log in as "Amy" with the password "badminton123"
    Then I see the error "Too many wrong passwords."
    When I log in as "Amy" with an emailed code
    Then I am logged in

  Scenario: Password login works again after the block ends
    Given an account "Amy" with the password "badminton123"
    When I log in as "Amy" with the password "wrong-password" 5 times
    And 16 minutes pass
    And I log in as "Amy" with the password "badminton123"
    Then I am logged in

  Scenario: Setting a password in Account
    Given I am logged in as "Amy"
    When I open my account page
    And I fill "New password (at least 8 characters)" with "short"
    And I click "Set password"
    Then I see the error "The password must have at least 8 characters."
    When I fill "New password (at least 8 characters)" with "badminton123"
    And I click "Set password"
    Then I see "Password saved. Other browsers have been signed out."
    When I sign out
    And I log in as "Amy" with the password "badminton123"
    Then I am logged in

  Scenario: Setting a password signs out other browsers
    Given "Amy" is also logged in on another browser
    And I am logged in as "Amy"
    When I set my password to "badminton123"
    Then the other browser of "Amy" is signed out

  Scenario: A login lasts 30 days from last use
    Given I am logged in as "Amy"
    When 29 days pass
    And I open the home page
    Then I am logged in
    When 29 days pass
    And I open the home page
    Then I am logged in
    When 31 days pass
    And I open the home page
    Then I see the login page

  Scenario: Signing out ends the login on this browser
    Given I am logged in as "Amy"
    When I sign out
    Then I see the login page
    When I open the home page
    Then I see the login page

  Scenario: Changing email needs a code sent to the new address and signs out other browsers
    Given "Amy" is also logged in on another browser
    And I am logged in as "Amy"
    When I open my account page
    And I click "Change"
    And I fill "New email" with the email of "Amy New"
    And I click "Send code"
    Then "Amy New" receives an email change code
    When I fill "6-digit code" with the code sent to "Amy New"
    And I click "Confirm new email"
    Then I see "Your email is now"
    And the other browser of "Amy" is signed out

  Scenario: The new email must not belong to another account
    Given an account "Bob"
    And I am logged in as "Amy"
    When I open my account page
    And I click "Change"
    And I fill "New email" with the email of "Bob"
    And I click "Send code"
    Then I see the error "This email belongs to another account."
