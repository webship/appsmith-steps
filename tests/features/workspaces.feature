@workspaces
Feature: Workspaces and their apps
  As a member of a workspace
  I want to find its apps and do what my role allows with them
  So that each account builds or uses the apps it should

  Scenario: The workspace lists the test app for each of its members
    Given I am a logged in user with the "viewer" user
    When I go to the list of workspaces
    Then the workspaces should include "Webship"
    And the workspace "Webship" should list the app "Webship Orders"

  Scenario: An app viewer launches the app, and may not edit it or create apps
    Given I am a logged in user with the "viewer" user
    Then I should not be able to edit the app "Webship Orders" in the workspace "Webship"
    And I should not be able to create apps in the workspace "Webship"

  Scenario: A developer may edit the app and create apps
    Given I am a logged in user with the "developer" user
    Then I should be able to edit the app "Webship Orders" in the workspace "Webship"
    And I should be able to create apps in the workspace "Webship"

  Scenario: The search finds an app by its name
    Given I am a logged in user with the "viewer" user
    When I search the apps for "Orders"
    Then the search should offer the app "Webship Orders"

  Scenario: A developer creates an app and deletes it again
    Given I am a logged in user with the "developer" user
    When I create the app "Webship test app" in the workspace "Webship"
    And I go to the list of workspaces
    Then the workspace "Webship" should list the app "Webship test app"
    When I delete the app "Webship test app" from the workspace "Webship"
    Then the workspace "Webship" should not list the app "Webship test app"

  Scenario: The administrator creates, renames and deletes a workspace
    Given I am a logged in user with the "administrator" user
    When I go to the list of workspaces
    And I create the workspace "Webship test space"
    Then the workspaces should include "Webship test space"
    When I rename the workspace "Webship test space" to "Webship test renamed"
    Then the workspaces should include "Webship test renamed"
    And the workspaces should not include "Webship test space"
    When I delete the workspace "Webship test renamed"
    Then the workspaces should not include "Webship test renamed"

  Scenario: The members of the workspace have their roles
    Given I am a logged in user with the "administrator" user
    When I open the members of the workspace "Webship"
    Then the member "administrator" should have the role "Administrator"
    And the member "developer" should have the role "Developer"
    And the member "viewer" should have the role "App Viewer"

  Scenario: An invitation to an address that is not one is refused
    Given I am a logged in user with the "developer" user
    When I invite "not-an-email" to the workspace "Webship"
    Then the invitation should be refused with "Invalid email address(es) found"
