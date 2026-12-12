@app
Feature: Using a deployed app
  As a user of an app of the workspace
  I want its fields, buttons, table, dialogs and pages to work
  So that I get my work done with it

  Background:
    Given I am a logged in user with the "viewer" user
    And I am using the app "Webship Orders" of the workspace "Webship"

  Scenario: The app opens on its first page
    Then the app should be named "Webship Orders"
    And the app page "Orders" should be open
    And the app should show the text "Orders"
    And the app table should show 5 rows

  Scenario: A field and a button send a message
    When I fill in the app field "Customer name" with "Webship"
    Then the app field "Customer name" should contain "Webship"
    When I press the app button "Say hello"
    Then the app should show the success message "Hello Webship"

  Scenario: The table is searched and its rows selected
    When I search the app table for "Beta"
    Then the app table should show 1 row
    And the app table should show a row with "Beta Foods"
    And the app table should not show a row with "Alpha Supplies"
    When I search the app table for ""
    Then the app table should show 5 rows
    When I select the app table row with "Gamma Tools"
    Then the selected app table row should have "Gamma Tools"
    And the app should show the text "Selected: Gamma Tools"

  Scenario: The table is sorted by a column
    When I sort the app table by "total"
    Then the app table column "total" should read "300, 150, 120, 80, 45"
    When I sort the app table by "total"
    Then the app table column "total" should read "45, 80, 120, 150, 300"

  Scenario: A select shows the chosen option and the text bound to it
    Then the app select "Status" should show "Choose a status"
    And the app should show the text "Chosen status: none"
    When I choose "Shipped" in the app select "Status"
    Then the app select "Status" should show "Shipped"
    And the app should show the text "Chosen status: Shipped"

  Scenario: A button opens a dialog about the selected order
    When I select the app table row with "Delta Books"
    And I press the app button "Show details"
    Then the app should show the dialog "Order details"
    And the app should show the dialog "Order 4 for Delta Books"
    When I press the app button "Close"
    Then the app should not show the dialog "Order details"

  Scenario: The app's pages are tabs
    When I go to the app page "About"
    Then the app page "About" should be open
    And the app should show the text "A test app of the Webship-js step pack"
    When I go to the app page "Orders"
    Then the app page "Orders" should be open
