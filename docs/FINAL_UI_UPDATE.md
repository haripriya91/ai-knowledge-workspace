# Interface design

The product interface centres on a selected learning source and the study tools associated with it.

## Home and discovery

The hero introduces source-based learning. Product explanations and prepared examples show chat, summaries, flashcards and quizzes. Public workspace listings use database records, category filters and server-side pagination; details show source attribution and completed prepared summaries.

## Account creation

The account-information button supports mouse hover, keyboard focus and touch activation. Daily AI limit details are loaded from the API before registration. A review dialog links to the Privacy Notice and requires acknowledgement before the account request is sent. Closing the dialog leaves entered details intact. Password confirmation and API errors are displayed in context.

## Workspaces

The dashboard supports private/public tabs, grid/list views and a live daily Daily AI limit notice. Source navigation, study tabs, conversation scrolling and the composer share the available viewport. The study area can expand and restore without remounting an active response. Notes open in a separate drawer.

## Interaction and accessibility

Native buttons, form labels and dialog semantics support keyboard use. Information popovers support Escape and outside-click dismissal. Privacy links open separately to preserve the registration form. Loading and error states use concise status messages. Responsive layouts support narrow screens; reduced-motion preferences are respected.

## Study output presentation

Completed summaries, flashcards and quizzes are saved per source and reused when their content/model/prompt key remains compatible. Chat is persisted independently. Opening an existing study output does not start another generation. AI answers can be incomplete or incorrect and should be checked against the source.
