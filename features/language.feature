Feature: Language and phone screens
  The app is in Simplified Chinese by default and can switch to English.
  Every screen works on a phone 360 pixels wide.

  @first-visit
  Scenario: The first visit is in Simplified Chinese, whatever the browser language
    When I open the login page
    Then I see "登录"
    And I see "发送验证码"

  @first-visit
  Scenario: Switching to English is remembered and saved to the new account
    When I open the login page
    And I click "English"
    Then I see "Send code"
    When I log in as "Nora" with an emailed code
    Then "Nora" has the language "en"
    And the latest email to "Nora" contains "Your Badminton Club code"

  @first-visit
  Scenario: Login emails use the account's language
    Given an account "Wei" with the language "zh"
    When I open the login page
    And I click "English"
    And I request a login code for "Wei"
    Then the latest email to "Wei" contains "羽毛球俱乐部验证码"

  @first-visit
  Scenario: A page that fails shows an error page in the reader's language, with a reload
    When I open the login page
    And the connection drops
    And I click "English"
    Then I see "出了点问题"
    And I do not see "This page couldn't load"
    When the connection comes back
    And I click "刷新页面"
    Then I see the login page
    And I see "发送验证码"

  Scenario: Switching language from the account page changes the account's language
    Given I am logged in as "Amy"
    When I open my account page
    And I click "中文"
    Then I see "我的俱乐部"
    And "Amy" has the language "zh"

  Scenario: Switching language from Me changes the account's language
    Given a club "Wed" with admin "Jack"
    And I am logged in as "Jack"
    When I open the home page of club "Wed"
    And I tap "Me" in the tab bar
    And I click "中文"
    Then I see "语言"
    And I see "退出登录"
    And "Jack" has the language "zh"

  Scenario: Every screen fits a phone 360 pixels wide
    Given a club "Wed" with admin "Jack"
    And the club "Wed" has players "Amy Long Name, Kevin, Tony, Wang, Zhe"
    And a session "A rather long session name here" in club "Wed" with players "Jack, Amy Long Name, Kevin, Tony, Wang, Zhe"
    And the first 3 matches of session "A rather long session name here" are scored
    And club "Wed" has a sign-up "Thu" in 1 days from 19:00 to 21:00 at "A long venue name for the hall" with 5 spots
    And the players "Jack, Amy Long Name, Kevin, Tony, Wang, Zhe" signed up for "Thu"
    And I am logged in as "Jack"
    Then these pages fit 360 pixels wide without sideways scrolling:
      | page             |
      | home             |
      | my matches       |
      | my history       |
      | sessions         |
      | session          |
      | new session      |
      | sign-ups         |
      | sign-up          |
      | new sign-up      |
      | members          |
      | settings         |
      | me               |
      | account          |
