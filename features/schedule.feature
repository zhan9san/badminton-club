Feature: Schedule generation
  The full doubles schedule is generated before play starts.

  Background:
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Amy, Kevin, Tony, Wang, Zhe, Li, Ming, Hui"
    And I am logged in as "Jack"

  Scenario: Five players get five matches; each plays four; every pair is teammates exactly once
    When I start a new session "Five" with players "Jack, Amy, Kevin, Tony, Wang"
    And I click "Generate Full Schedule"
    Then the schedule has 5 matches
    And each player plays 4 matches in the schedule
    And every pair of players are teammates exactly once in the schedule

  Scenario: Six players get nine matches with fair rotation
    When I start a new session "Six" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And I click "Generate Full Schedule"
    Then the schedule has 9 matches
    And each player plays 6 matches in the schedule
    And every pair of players are teammates at least once and at most twice in the schedule
    And exactly 3 teammate pairs repeat in the schedule
    And no player sits out two matches in a row or plays more than three in a row
    And repeated teammate pairs do not play back to back

  Scenario: Six players rest in a steady rhythm unless the admin chooses mixed opponents
    When I start a new session "Six" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    Then the rotation "Steady rhythm" is chosen
    When I click "Generate Full Schedule"
    Then I see "Rotation: Steady rhythm"
    And the same pairs sit out together in the schedule
    When I click "Back"
    And I choose the rotation "Mixed opponents"
    And I click "Generate Full Schedule"
    Then I see "Rotation: Mixed opponents"
    And no two players sit out together twice in the schedule
    And each player plays 6 matches in the schedule
    And no player sits out two matches in a row or plays more than three in a row
    When I click "Regenerate Schedule"
    Then no two players sit out together twice in the schedule

  Scenario: A clone keeps the rotation, which can be changed
    When I start a new session "Six" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And I choose the rotation "Mixed opponents"
    And I click "Generate Full Schedule"
    And I click "Confirm and Start"
    And I click "Clone Session"
    Then the rotation "Mixed opponents" is chosen
    And no two players sit out together twice in the schedule
    When I choose the rotation "Steady rhythm"
    Then the same pairs sit out together in the schedule

  Scenario Outline: Only six players have a choice of rotation
    When I start a new session "Other" with players "<players>"
    Then there is no choice of rotation

    Examples:
      | players                                     |
      | Jack, Amy, Kevin, Tony                      |
      | Jack, Amy, Kevin, Tony, Wang                |
      | Jack, Amy, Kevin, Tony, Wang, Zhe, Li       |
      | Jack, Amy, Kevin, Tony, Wang, Zhe, Li, Ming |

  Scenario: Seven players get seven matches; each plays four; nobody has the same teammate twice
    When I start a new session "Seven" with players "Jack, Amy, Kevin, Tony, Wang, Zhe, Li"
    And I click "Generate Full Schedule"
    Then the schedule has 7 matches
    And each player plays 4 matches in the schedule
    And no two players are teammates more than once in the schedule
    And no player sits out more than two matches in a row or plays more than three in a row

  Scenario: Eight players get eight matches; each plays four; nobody has the same teammate twice
    When I start a new session "Eight" with players "Jack, Amy, Kevin, Tony, Wang, Zhe, Li, Ming"
    And I click "Generate Full Schedule"
    Then the schedule has 8 matches
    And each player plays 4 matches in the schedule
    And no two players are teammates more than once in the schedule
    And no player sits out more than two matches in a row or plays more than three in a row

  Scenario: An eight-player session starts and shows its format
    When I start a new session "Eight" with players "Jack, Amy, Kevin, Tony, Wang, Zhe, Li, Ming"
    And I click "Generate Full Schedule"
    And I click "Confirm and Start"
    Then I see "8 players · 1 court · doubles · 8 matches"
    And I see "Current: Match 1/8"

  Scenario Outline: Only 5 to 8 players can be scheduled
    When I start a new session "Odd" with players "<players>"
    Then the "Generate Full Schedule" button is disabled

    Examples:
      | players                                          |
      | Jack, Amy, Kevin, Tony                           |
      | Jack, Amy, Kevin, Tony, Wang, Zhe, Li, Ming, Hui |

  Scenario: The schedule never shows resting players
    When I start a new session "Six" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And I click "Generate Full Schedule"
    Then every match in the schedule lists exactly 4 players
    And I do not see "rest"
