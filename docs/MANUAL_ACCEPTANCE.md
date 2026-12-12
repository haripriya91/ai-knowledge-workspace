# Acceptance checks

Use disposable material and two accounts. Database-backed automated tests require a separate test database. New provider generation can incur API charges and consume configured allowances.

| Area | Expected behaviour |
| --- | --- |
| Registration | Account info opens on hover/focus/tap; daily allowance appears in the heading tooltip before submission; cancelling privacy review creates no account; acknowledgement is required before creation |
| Privacy | Full notice opens separately without losing form input; acknowledgement version/time is recorded; no acknowledgement is fabricated for existing users |
| Login/logout | New account signs in; refresh restores the session; signing out blocks private navigation |
| Workspace list | Current daily limit, remaining allowance and reset time come from the API; retry appears on lookup failure |
| Documents | PDF/DOCX/TXT and pasted text extract correctly and display accurate source labels |
| Articles | Public HTTPS text/attribution imports; private, unsafe, inaccessible and oversized URLs fail clearly |
| Summary | New result streams; reopening a compatible completed summary avoids another generation |
| Chat | New source-specific questions work; refresh restores history; clear persists without deleting notes |
| Notes | Create, edit, pin, colour and delete persist correctly |
| Flashcards/quiz | Complete valid sets display, interactions work and generated results can be reopened |
| Versions | Source edits/replacements separate conversations and invalidate incompatible caches |
| Allowances | New generation respects daily/shared budgets; existing summaries, flashcards and quizzes remain readable |
| Public workspaces | Filters/pagination/details use database records; completed prepared summaries display without generation |
| Private copies | Dashboard copying creates independent owned snapshots without copying other users' notes/messages |
| Permissions | Another account is denied private workspace/source/note/chat/AI access, including cache hits |
| Layout | Desktop/mobile reflow, dialog focus, Escape/Back, tooltip tap and internally scrolling chat work |
| Storage | Authorised S3 upload/download/replacement/deletion works under the deployed credentials |

Review hosting origin, HTTPS, trusted proxy networks, runtime secrets, backups and provider spending settings as part of environment verification. Request-rate throttling and AI generation quotas are separate controls.
