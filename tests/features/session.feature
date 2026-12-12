@session
Feature: Signing in and out
  As a member of a workspace
  I want to sign in and out again
  So that the site knows whose work it is, and what each account may do

  Scenario: A developer signs in through the form and out again
    Given I am not logged in
    When I log in with the "developer" user
    Then I should be logged in as "developer"
    When I sign out
    Then I should not be logged in
    And I should see the sign-in form

  Scenario: An unknown account is refused by the sign-in form
    Given I am not logged in
    When I log in as an unknown account with the password "not-the-right-one"
    Then the login should be refused with "It looks like you may have entered incorrect/invalid credentials."
    And I should not be logged in

  Scenario: The sign-in form waits for an address and a password
    Given I am not logged in
    When I go to "/user/login"
    Then I should see the sign-in form
    And the sign-in button should be disabled

  Scenario: Each account of the registry logs in
    Given I am a logged in user with the "administrator" user
    Then I should be logged in as "administrator"
    Given I am a logged in user with the "developer" user
    Then I should be logged in as "developer"
    Given I am a logged in user with the "viewer" user
    Then I should be logged in as "viewer"

  Scenario: The sign-up form refuses an address that has an account
    When I sign up as "developer@example.com" with the password "another-one-1"
    Then the sign-up should be refused with "There is already an account registered with this email"
    And I should not be logged in

  Scenario: The sign-up form keeps its button disabled for an invalid address
    When I type "not-an-email" and the password "short" into the sign-up form
    Then I should see "Please provide a valid email address"
    And the sign-up button should be disabled

  Scenario: The administrator opens the admin settings
    Given I am a logged in user with the "administrator" user
    When I open the admin settings
    Then the admin settings should offer "General"
    And the admin settings should offer "Configuration"

  Scenario: A developer is refused the admin settings
    Given I am a logged in user with the "developer" user
    When I open the admin settings
    Then the admin settings should be refused
