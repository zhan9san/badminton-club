Feature: Schedule generation
  The full doubles schedule is generated before play starts.

  Background:
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Amy, Kevin, Tony, Wang, Zhe, Li"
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

  Scenario Outline: Only 5 or 6 players can be scheduled
    When I start a new session "Odd" with players "<players>"
    Then the "Generate Full Schedule" button is disabled

    Examples:
      | players                                   |
      | Jack, Amy, Kevin, Tony                    |
      | Jack, Amy, Kevin, Tony, Wang, Zhe, Li     |

  Scenario: The schedule never shows resting players
    When I start a new session "Six" with players "Jack, Amy, Kevin, Tony, Wang, Zhe"
    And I click "Generate Full Schedule"
    Then every match in the schedule lists exactly 4 players
    And I do not see "rest"
