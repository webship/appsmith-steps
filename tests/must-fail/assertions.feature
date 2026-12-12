@must-fail
Feature: Assertions that must fail
  Each scenario asserts something that is not true on the test site; tests/check-must-fail.js runs them and checks
  that each fails at its last step with the message of its description and a hint.

  Background:
    Given I am a logged in user with the "viewer" user

  Scenario: A wrong role
    Fails with: The card of the app "Webship Orders" offers no "Edit".
    Then I should be able to edit the app "Webship Orders" in the workspace "Webship"

  Scenario: A missing app
    Fails with: The workspace "Webship" lists no app "Sales"; it lists "Webship Orders".
    Then the workspace "Webship" should list the app "Sales"

  Scenario: A wrong session
    Fails with: The session is "viewer@example.com", not the "developer" user's (developer@example.com).
    Then I should be logged in as "developer"

  Scenario: A field the app does not have
    Fails with: The app has no field "Email"; its fields are "Customer name".
    Given I am using the app "Webship Orders" of the workspace "Webship"
    When I fill in the app field "Email" with "a@example.com"

  Scenario: A wrong number of rows
    Fails with: The app's table shows 5 rows, not 4:
    Given I am using the app "Webship Orders" of the workspace "Webship"
    Then the app table should show 4 rows

  Scenario: A message the app did not show
    Fails with: The app showed no message "Goodbye"; it showed none.
    Given I am using the app "Webship Orders" of the workspace "Webship"
    Then the app should show the message "Goodbye"

  Scenario: A wrong sort order
    Fails with: The app table column "total" reads "120, 80, 45, 300, 150", not "45, 80, 120, 150, 300".
    Given I am using the app "Webship Orders" of the workspace "Webship"
    Then the app table column "total" should read "45, 80, 120, 150, 300"

  Scenario: An option the select does not offer
    Fails with: The app select "Status" offers no "Cancelled"; it offers "Open", "Shipped", "Closed".
    Given I am using the app "Webship Orders" of the workspace "Webship"
    When I choose "Cancelled" in the app select "Status"

  Scenario: The admin settings for an account that may not open them
    Fails with: The admin settings are not open
    When I open the admin settings
    Then the admin settings should offer "General"
