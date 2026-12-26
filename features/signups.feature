Feature: Sign-ups
  Members put their names down for a time the club plays, instead of in the group chat.

  Background:
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Wang, Zhe, Tony, Li"
    And "Amy" is a member of club "Wed"

  Scenario: An admin opens a sign-up; the deadline follows the start time until it is set by hand
    Given I am logged in as "Jack"
    When I open the sign-ups page of club "Wed"
    And I click "New Sign-up"
    Then the "Date" field is the date in 0 days
    And the "Start time" field is "19:00"
    And the "End time" field is "21:00"
    And the "Spots" field is "8"
    When I fill "Date" with the date in 1 days
    And I fill "Start time" with "12:00"
    And I fill "End time" with "14:00"
    And I fill "Venue (optional)" with "City Hall"
    Then the "Sign-up deadline" field is the date in 1 days at "10:00"
    When I click "Save"
    Then I see "City Hall"
    And I see "Sign-up closes"
    And the sign-up list shows 8 open spots
    When I open the sign-ups page of club "Wed"
    And I click "New Sign-up"
    Then the "Start time" field is "12:00"
    And the "Venue (optional)" field is "City Hall"

  Scenario: A deadline set by hand stays when the start time changes
    Given I am logged in as "Jack"
    When I open the sign-ups page of club "Wed"
    And I click "New Sign-up"
    And I fill "Date" with the date in 2 days
    And I fill "Sign-up deadline" with "2000-01-01T00:00"
    And I fill "Sign-up deadline" with "2099-01-01T08:00"
    And I fill "Start time" with "18:00"
    Then the "Sign-up deadline" field is "2099-01-01T08:00"

  Scenario: A sign-up cannot start in the past
    Given I am logged in as "Jack"
    When I open the sign-ups page of club "Wed"
    And I click "New Sign-up"
    And I fill "Date" with "2020-01-01"
    And I click "Save"
    Then I see the error "Choose today or a later date."

  Scenario: Members sign up from Home; past the spots they join the waiting list, and a cancellation moves it up
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 at "City Hall" with 5 spots
    And the players "Jack, Wang, Zhe, Tony" signed up for "Thu"
    And I am logged in as "Amy"
    When I open the home page of club "Wed"
    Then I see "City Hall"
    And I see "Signed up 4/5"
    And I see "Sign-up closes 17:00"
    When I click "Sign Up"
    Then I see "You're signed up"
    Given the players "Li" signed up for "Thu"
    When I open the sign-up "Thu"
    Then the sign-up list is "Jack, Wang, Zhe, Tony, Amy"
    And the waiting list is "Li"
    When I click "Cancel My Sign-Up"
    Then the sign-up list is "Jack, Wang, Zhe, Tony, Li"
    And there is no waiting list
    When I click "Join Waiting List"
    Then I see "You're #1 on the waiting list"
    And the waiting list is "Amy"

  Scenario: After the deadline members cannot sign up
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And I am logged in as "Amy"
    And the time is "17:00" on the day of sign-up "Thu"
    When I open the sign-up "Thu"
    Then I see "Sign-up closed"
    And I do not see a "Sign Up" button
    And I do not see a "Join Waiting List" button

  Scenario: After the deadline a member can still cancel until the start, and the next player moves up
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony, Li" signed up for "Thu"
    And I am logged in as "Amy"
    And the time is "18:30" on the day of sign-up "Thu"
    When I open the sign-up "Thu"
    And I click "Cancel My Sign-Up"
    Then the sign-up list is "Jack, Wang, Zhe, Tony, Li"

  Scenario: Once a sign-up starts, members can no longer change the list
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Amy" signed up for "Thu"
    And I am logged in as "Amy"
    And the time is "19:00" on the day of sign-up "Thu"
    When I open the sign-up "Thu"
    Then I see "You're signed up"
    And I do not see a "Cancel My Sign-Up" button

  Scenario: An admin adds a player without an account and removes one, after the deadline too
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Amy" signed up for "Thu"
    And I am logged in as "Jack"
    And the time is "18:00" on the day of sign-up "Thu"
    When I open the sign-up "Thu"
    And I choose "Wang" in "Add a player"
    And I click "Add"
    Then the sign-up list is "Amy, Wang"
    When I click "Remove Amy"
    Then the sign-up list is "Wang"

  Scenario: Members only see their own Sign Up and Cancel, not the admin's tools
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Wang" signed up for "Thu"
    And I am logged in as "Amy"
    When I open the sign-up "Thu"
    Then I do not see a "Remove Wang" button
    And I do not see a "Delete Sign-up" button
    And I do not see a "Copy to Next Week" button

  Scenario: Fewer spots move the latest sign-ups to the waiting list
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 6 spots
    And the players "Jack, Amy, Wang, Zhe, Tony, Li" signed up for "Thu"
    And I am logged in as "Jack"
    When I open the sign-up "Thu"
    And I click "Edit"
    And I choose "5" in "Spots"
    And I click "Save"
    Then the sign-up list is "Jack, Amy, Wang, Zhe, Tony"
    And the waiting list is "Li"

  Scenario: A player who is deactivated comes off sign-ups that have not started
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Amy, Wang" signed up for "Thu"
    And the player "Wang" of club "Wed" is deactivated
    And I am logged in as "Jack"
    When I open the sign-up "Thu"
    Then the sign-up list is "Amy"

  Scenario: Copy for WeChat copies the sign-up with its list and link
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Jack, Wang" signed up for "Thu"
    And I am logged in as "Amy"
    And the browser may use the clipboard
    When I open the sign-up "Thu"
    And I click "Copy for WeChat"
    Then I see "Copied"
    And the copied text lists "Jack, Wang" and links to sign-up "Thu"

  Scenario: Copy to Next Week makes the same sign-up 7 days later with an empty list
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Amy" signed up for "Thu"
    And I am logged in as "Jack"
    When I open the sign-up "Thu"
    And I click "Copy to Next Week"
    Then I see the date in 8 days
    And the sign-up list shows 5 open spots

  Scenario: The list goes on with a row for each spot still open
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Amy, Wang" signed up for "Thu"
    And I am logged in as "Jack"
    When I open the sign-up "Thu"
    Then the sign-up list is "Amy, Wang"
    And the sign-up list shows 3 open spots
    Given the players "Zhe, Tony, Li" signed up for "Thu"
    When I open the sign-up "Thu"
    Then the sign-up list shows 0 open spots

  Scenario: An admin deletes a sign-up after confirming
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Amy" signed up for "Thu"
    And I am logged in as "Jack"
    When I open the sign-up "Thu"
    And I click "Delete Sign-up"
    Then I see "Its list of 1 players is deleted too."
    When I confirm
    Then I see "No sign-ups yet."

  Scenario: On the day, Start Session opens New Session with the players on the list, not those waiting
    Given club "Wed" has a sign-up "Today" today from 19:00 to 21:00 with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony, Li" signed up for "Today"
    And I am logged in as "Jack"
    And the time is "18:00" on the day of sign-up "Today"
    When I open the home page of club "Wed"
    And I click "Start Session"
    Then only the players "Jack, Amy, Wang, Zhe, Tony" are ticked
    And the "Date" field is the date of sign-up "Today"

  Scenario: A session started from a sign-up is part of it, and Start Session becomes Open Session
    Given club "Wed" has a sign-up "Today" today from 19:00 to 21:00 at "City Hall" with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony" signed up for "Today"
    And I am logged in as "Jack"
    And the time is "19:00" on the day of sign-up "Today"
    When I open the sign-up "Today"
    And I click "Start Session"
    And I fill "Session name" with "First"
    And I click "Generate Full Schedule"
    And I click "Confirm and Start"
    Then I see "Current: Match 1/5"
    And I see "City Hall"
    When I follow the link to the session's sign-up
    Then the sign-up lists the sessions "First (Active)"
    When I open the home page of club "Wed"
    And I click "Open Session"
    Then I see "Current: Match 1/5"

  Scenario: Members follow the sign-up's shared link to its session
    Given club "Wed" has a sign-up "Today" today from 19:00 to 21:00 with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony" signed up for "Today"
    And I am logged in as "Amy"
    And the time is "19:00" on the day of sign-up "Today"
    And a session "First" was started from sign-up "Today"
    And the first 2 matches of session "First" are scored
    When I open the shared link of sign-up "Today"
    Then the sign-up lists the sessions "First (Active)"
    And I see "2/5 matches played"
    And I do not see "Open Session"
    When I open the session "First" from the sign-up
    Then I see "Current: Match 3/5"

  Scenario: Clone Session on the day lines up the next session of the same sign-up
    Given club "Wed" has a sign-up "Today" today from 19:00 to 21:00 with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony" signed up for "Today"
    And I am logged in as "Jack"
    And the time is "19:00" on the day of sign-up "Today"
    And a session "First" was started from sign-up "Today"
    When I open the session "First"
    And I click "Clone Session"
    And I click "Start After"
    Then I see "is up next."
    When I follow the link to the session's sign-up
    Then the "Sessions" tab is open
    And the sign-up lists the sessions "02 (Up next), First (Active)"
    And I see "Starts after First"
    Given all matches of session "First" are scored
    When I open the sign-up "Today"
    Then the sign-up lists the sessions "02 (Active), First (Completed)"
    When I open the "Standings" tab
    Then I see "Sessions: 2 · Matches played: 5"

  Scenario: Two sessions of a sign-up can be played at the same time
    Given club "Wed" has a sign-up "Today" today from 19:00 to 21:00 with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony" signed up for "Today"
    And I am logged in as "Jack"
    And the time is "19:00" on the day of sign-up "Today"
    And a session "First" was started from sign-up "Today"
    When I open the session "First"
    And I click "Clone Session"
    And I click "Start Now"
    Then I see "Current: Match 1/5"
    When I follow the link to the session's sign-up
    Then the "Sessions" tab is open
    And the sign-up lists the sessions "02 (Active), First (Active)"

  Scenario: Start Session while a session of the sign-up is played lines up the new one
    Given club "Wed" has a sign-up "Today" today from 19:00 to 21:00 with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony" signed up for "Today"
    And I am logged in as "Jack"
    And the time is "19:00" on the day of sign-up "Today"
    And a session "First" was started from sign-up "Today"
    When I open the sign-up "Today"
    And I click "Start Session"
    And I fill "Session name" with "Second"
    And I click "Generate Full Schedule"
    And I click "Confirm and Start"
    Then I see "Up next: starts when First ends."
    When I follow the link to the session's sign-up
    Then the sign-up lists the sessions "Second (Up next), First (Active)"

  Scenario: Deleting a sign-up keeps its sessions and their scores
    Given club "Wed" has a sign-up "Today" today from 19:00 to 21:00 with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony" signed up for "Today"
    And I am logged in as "Jack"
    And the time is "19:00" on the day of sign-up "Today"
    And a session "First" was started from sign-up "Today"
    And all matches of session "First" are scored
    When I open the sign-up "Today"
    And I open the "List" tab
    And I click "Delete Sign-up"
    Then I see "Its sessions and their scores are kept."
    When I confirm
    Then I see "No sign-ups yet."
    When I open the session "First"
    Then I see "This session is completed."
    And I do not see "From sign-up"

  Scenario: Once a session starts, the sign-up has tabs and opens on what is happening
    Given club "Wed" has a sign-up "Today" today from 19:00 to 21:00 with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony" signed up for "Today"
    And I am logged in as "Amy"
    And the time is "19:00" on the day of sign-up "Today"
    When I open the sign-up "Today"
    Then there are no tabs
    And the sign-up list is "Jack, Amy, Wang, Zhe, Tony"
    Given a session "First" was started from sign-up "Today"
    And the first 2 matches of session "First" are scored
    When I open the sign-up "Today"
    Then the "Sessions" tab is open
    And I see "Current: Match 3/5 · "
    And I do not see "Copy for WeChat"
    When I open the "List" tab
    Then the sign-up list is "Jack, Amy, Wang, Zhe, Tony"
    And I see "Copy for WeChat"
    When I open the "Standings" tab
    Then I see "Sessions: 1 · Matches played: 2"
    And the sign-up standings list "Jack, Amy (you), Wang, Zhe, Tony"
    Given all matches of session "First" are scored
    When I open the sign-up "Today"
    Then the "Standings" tab is open
    And I see "Winner"
    When I open the "Sessions" tab
    And I open the session "First" from the sign-up
    Then the "Standings" tab is open
    And I see "Final standings"

  Scenario: The sign-up's standings add up its sessions and mark who missed one
    Given club "Wed" has a sign-up "Today" today from 19:00 to 21:00 with 5 spots
    And the players "Jack, Amy, Wang, Zhe, Tony" signed up for "Today"
    And I am logged in as "Jack"
    And the time is "19:00" on the day of sign-up "Today"
    And a session "First" was started from sign-up "Today"
    And all matches of session "First" are scored
    When I open the sign-up "Today"
    And I open the "Sessions" tab
    Then I see "Top: "
    And I see "Start Session"
    Given a session "Second" was started from sign-up "Today" with players "Jack, Amy, Wang, Zhe, Li"
    And the first 1 matches of session "Second" are scored
    When I open the sign-up "Today"
    Then the "Sessions" tab is open
    And the sign-up lists the sessions "Second (Active), First (Completed)"
    When I open the "Standings" tab
    Then I see "Sessions: 2 · Matches played: 6"
    And I see "* Did not play every session."
    And the sign-up standings list "Jack (you), Amy, Wang, Zhe, Tony *, Li *"

  Scenario: Start Session is offered only on the sign-up's date
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And I am logged in as "Jack"
    When I open the sign-up "Thu"
    Then I do not see a "Start Session" button

  Scenario: The shared link opens the sign-up for a member
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And I am logged in as "Amy"
    When I open the shared link of sign-up "Thu"
    Then I see "Signed up 0/5"

  Scenario: The shared link asks someone who is not logged in to log in first
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    When I open the shared link of sign-up "Thu"
    Then I see the login page

  Scenario: A newcomer asks to join from the shared link and is signed up once approved
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And an account "Lily"
    And I am logged in as "Lily"
    When I open the shared link of sign-up "Thu"
    Then I see "Wed"
    And I see "Signed up 0/5"
    When I fill "What name does the club know you by?" with "Lily"
    And I click "Request to join and sign up"
    Then I see "Waiting for an admin of Wed to approve."
    When I am logged in as "Jack"
    And I open the members page of club "Wed"
    Then I see "Wants to sign up:"
    When I click "Approve as new player"
    Then I see "No pending requests."
    When I am logged in as "Lily"
    And I open the shared link of sign-up "Thu"
    Then I see "You're signed up"
    And the sign-up list is "Lily"

  Scenario: A newcomer sees no names, also when the page's own address was shared
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And the players "Wang" signed up for "Thu"
    When I open the sign-up "Thu"
    Then I see the login page
    When I log in as "Lily" with an emailed code from here
    Then I see "Signed up 1/5"
    And I do not see "Wang"
    And I do not see "Page not found"
    And I see "To sign up, join Wed first."

  Scenario: A member who logs in from the page's own address comes back to the sign-up
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    When I open the sign-up "Thu"
    And I log in as "Amy" with an emailed code from here
    Then I see "Signed up 0/5"

  Scenario: After the deadline the shared link still lets a newcomer ask to join the club
    Given club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 with 5 spots
    And an account "Lily"
    And I am logged in as "Lily"
    And the time is "18:00" on the day of sign-up "Thu"
    When I open the shared link of sign-up "Thu"
    Then I see "Sign-up is closed, but you can still ask to join Wed."
    And I do not see a "Request to join and sign up" button
    When I fill "What name does the club know you by?" with "Lily"
    And I click "Request to join"
    Then I see "Waiting for an admin of Wed to approve."
