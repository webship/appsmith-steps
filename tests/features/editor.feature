@editor
Feature: Building a page in the editor and deploying it
  As a developer of a workspace
  I want to put widgets on a page, wire them together and deploy the app
  So that its users get the page I built

  Scenario: A developer builds a greeting form and deploys it
    Given I am a logged in user with the "developer" user
    When I create the app "Webship test greeting" in the workspace "Webship"
    And I add the "Input" widget to the page
    And I name the widget "NameInput"
    And I set the "Text" property to "Your name"
    And I add the "Button" widget to the page
    And I name the widget "GreetButton"
    And I set the "Label" property to "Greet me"
    And I set the "onClick" property to "{{showAlert('Hello ' + NameInput.text, 'success')}}"
    Then the page should have the widget "NameInput"
    And the page should have the widget "GreetButton"
    And the page should show "Greet me"
    And the "Label" property should be "Greet me"
    When I deploy the app
    Then the app should be named "Webship test greeting"
    When I fill in the app field "Your name" with "Webship"
    And I press the app button "Greet me"
    Then the app should show the success message "Hello Webship"

  Scenario: A developer deletes a widget and adds a page
    Given I am a logged in user with the "developer" user
    When I create the app "Webship test pages" in the workspace "Webship"
    And I add the "Text" widget to the page
    Then the page should have the widget "Text1"
    When I delete the widget "Text1"
    Then the page should not have the widget "Text1"
    When I add a blank page to the app
    Then the app should have the page "Page2"
    And the app should have the page "Page1"

  # The site refuses the requests of the editor, and the browser logs them.
  @js-off
  Scenario: An app viewer may not open the editor of the app
    Given I am a logged in user with the "viewer" user
    And I am using the app "Webship Orders" of the workspace "Webship"
    When I go to the app page "Orders"
    And I open the editor of this app
    Then the site should deny the page
