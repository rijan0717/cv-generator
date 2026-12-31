# Test Cases

Supports report section **4.2 Testing**.

Automated tests are written with Vitest. Server tests use Supertest against an
in-memory MongoDB instance, so they never touch the development database.
Client tests use React Testing Library.

Totals as of Phase 1: **24 server tests** and **7 client tests**, all passing.

---

## 1. Unit test cases

Unit tests live in `server/tests/unit/` and cover the algorithms in
`server/src/algorithms/`. They are written in Phase 5, when those algorithms
exist.

Rows for `cvStrengthScorer`, `jobMatcher` and `cvImportParser` are still to be
written up from the suites that already exist in `server/tests/unit/`.

### 1.1 Job-Tailored CV Rewrite

`server/tests/unit/phraseRewriter.test.js` (20 cases),
`server/tests/unit/tailorAdvert.test.js` (32 cases) and
`server/tests/unit/cvTailor.test.js` (37 cases, with its page-fill block
listed separately in 1.2). The table lists the ones that
pin down a decision; the rest are ordinary coverage of the same functions.

| Test ID                     | Module                                                      | Description                               | Input / Steps                                                                             | Expected Result                                                              | Actual Result | Status |
| --------------------------- | ----------------------------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------- | ------ |
| U-TR-01                     | phraseRewriter                                              | Promotes the user's own verb              | `rewriteAsAction("Responsible for managing the release process")`                         | `"Managed the release process"`                                              | As expected   | Pass   |
| U-TR-02                     | phraseRewriter                                              | Present tense for a current role          | The same line with `{ present: true }`                                                    | `"Manage the release process"`                                               | As expected   | Pass   |
| U-TR-03                     | phraseRewriter                                              | Refuses to invent a verb                  | `rewriteAsAction("Responsible for the stock room")`                                       | Unchanged, `changed: false`, a reason for the user                           | As expected   | Pass   |
| U-TR-04                     | phraseRewriter                                              | Irregular gerund via the action-verb list | `gerundToBase("writing")`                                                                 | `"write"`                                                                    | As expected   | Pass   |
| U-TR-05                     | phraseRewriter                                              | Does not over-apply the silent e          | `gerundToBase("editing")`, `gerundToBase("sitting")`                                      | `"edit"`, `"sit"` — never `"edite"` or `"site"`                              | As expected   | Pass   |
| U-TR-06                     | phraseRewriter                                              | Keeps a bullet character                  | `rewriteDescription("- Responsible for managing the rota")`                               | `"- Managed the rota"`                                                       | As expected   | Pass   |
| U-TR-07                     | phraseRewriter                                              | Removes a leading pronoun                 | `removeFiller("I developed the billing API")`                                             | `"Developed the billing API"`                                                | As expected   | Pass   |
| U-TR-08                     | phraseRewriter                                              | Keeps "I" that is not a pronoun           | `removeFiller("I/O testing for the firmware")`                                            | Unchanged                                                                    | As expected   | Pass   |
| U-TR-09                     | phraseRewriter                                              | "was able to" and filler, number kept     | `removeFiller("Was able to reduce costs by 20% by utilizing caching")`                    | `"Reduced costs by 20% by using caching"`                                    | As expected   | Pass   |
| U-TR-10                     | phraseRewriter                                              | Past tense for a finished role            | `normaliseTense("Performing automation testing")`, `("Leads the QA team")`                | `"Performed automation testing"`, `"Led the QA team"`                        | As expected   | Pass   |
| U-TR-11                     | phraseRewriter                                              | Present tense for a current role          | `normaliseTense("Performing automation testing", { present: true })`                      | `"Perform automation testing"`                                               | As expected   | Pass   |
| U-TR-12                     | phraseRewriter                                              | Leaves a noun phrase alone                | `normaliseTense("Testing of payment flows")`                                              | `changed: false`                                                             | As expected   | Pass   |
| U-TR-13                     | phraseRewriter                                              | All three steps together                  | `polishSentence("I successfully conducted API testing")`                                  | `"Conducted API testing"`                                                    | As expected   | Pass   |
| U-TR-14                     | phraseRewriter                                              | Splits sentences, not version numbers     | `splitSentences("Built X. Tested Y. Used v2.1 tools.")`                                   | Three sentences, `v2.1` intact                                               | As expected   | Pass   |
| U-TC-16                     | cvTailor                                                    | Gaps between jobs are not counted         | Roles 2015-01→2017-01 and 2020-01→2021-01                                                 | `yearsOfExperience` = 3                                                      | As expected   | Pass   |
| U-TC-17                     | cvTailor                                                    | Seniority guard on the headline           | `softenTitle("Senior QA Engineer")` for a CV with no senior role                          | `"QA Engineer"`, removed `["Senior"]`                                        | As expected   | Pass   |
| U-TC-18                     | cvTailor                                                    | Keeps seniority the CV supports           | Same title for a CV with "Senior Tester"                                                  | `"Senior QA Engineer"`                                                       | As expected   | Pass   |
| U-TC-19                     | cvTailor                                                    | Rewords weak bullets, facts unchanged     | A role with "Performing…", "I wrote 300…", "Was able to reduce… 30%"                      | Past-tense, pronoun-free lines; 300 and 30% unchanged; headline not "Senior" | As expected   | Pass   |
| U-WD-01                     | wordDiff (client)                                           | Marks removed and added words             | `wordDiff("Responsible for managing the release process", "Managed the release process")` | removed / added / same runs                                                  | As expected   | Pass   |
| U-WD-02                     | wordDiff (client)                                           | Ignores case and punctuation              | `wordDiff("Built the API.", "built the API")`                                             | All runs "same"                                                              | As expected   | Pass   |
| U-TC-01                     | cvTailor                                                    | Relevance follows the advert              | On-topic vs off-topic text against a backend advert                                       | On-topic scores higher                                                       | As expected   | Pass   |
| U-TC-02                     | cvTailor                                                    | Keyword stuffing earns nothing            | `"Docker"` vs `"Docker"` eight times                                                      | Identical relevance                                                          | As expected   | Pass   |
| U-TC-03                     | cvTailor                                                    | Overlapping roles are not double-counted  | Two overlapping three-year roles                                                          | 3 years, not 6                                                               | As expected   | Pass   |
| U-TC-04                     | cvTailor                                                    | Three-way skill split                     | Advert wants Node.js, Express, Docker, MongoDB, AWS                                       | Promoted / added / suggested as in algorithms.md 3.5                         | As expected   | Pass   |
| U-TC-05                     | cvTailor                                                    | Never adds an unevidenced skill           | The same inputs                                                                           | MongoDB and AWS absent from the draft's skills                               | As expected   | Pass   |
| U-TC-06                     | cvTailor                                                    | Alias swap to the advert's spelling       | CV says "JS", advert says "JavaScript"                                                    | Draft says "JavaScript"                                                      | As expected   | Pass   |
| U-TC-07                     | cvTailor                                                    | No swap inside a dotted skill name        | `"Built REST APIs in Node.js and Vue.js"`                                                 | Unchanged — not `"Node.js.js"` or `"Vue.JavaScript"`                         | As expected   | Pass   |
| U-TC-08                     | cvTailor                                                    | No swap into a phrase                     | `"Cut API response time by 40%"`                                                          | Unchanged — "api" is not expanded to "REST API"                              | As expected   | Pass   |
| U-TC-09                     | cvTailor                                                    | Roles keep their chronology               | A backend role and a shop role                                                            | Order unchanged                                                              | As expected   | Pass   |
| U-TC-10                     | cvTailor                                                    | Projects are re-ordered by relevance      | A PHP blog and an Express/Docker gateway                                                  | The gateway comes first                                                      | As expected   | Pass   |
| U-TC-11                     | cvTailor                                                    | Quantified achievement wins a tie         | Two achievements the advert cannot separate                                               | The one with "40%" first                                                     | As expected   | Pass   |
| U-TC-12                     | cvTailor                                                    | Advises rather than inventing a figure    | A role with nothing quantified                                                            | A note saying "Add a number"; no digit added to the text                     | As expected   | Pass   |
| U-TC-13                     | cvTailor                                                    | Every change carries a reason             | Any tailored CV                                                                           | Each change has a section, a kind and a reason                               | As expected   | Pass   |
| U-TC-14                     | cvTailor                                                    | The source CV is not modified             | Tailor a CV, compare it before and after                                                  | Byte-identical                                                               | As expected   | Pass   |
| U-TC-15                     | cvTailor                                                    | Copes with an empty CV                    | `tailorCV({}, advert)`                                                                    | Empty sections, no exception                                                 | As expected   | Pass   |
| U-TC-20                     | cvTailor                                                    | Headline moves for a neighbouring role    | A platform engineer CV against a Junior Project Manager advert                            | Headline becomes "Junior Project Manager"; field fit is not "different"      | As expected   | Pass   |
| U-TC-21                     | cvTailor                                                    | The summary still names the role held     | The same inputs                                                                           | Opens "Platform Engineer with N+ years…, now moving into…"                   | As expected   | Pass   |
| U-TC-22                     | cvTailor                                                    | A step across is declared                 | The same inputs                                                                           | The headline change reason says "step across"                                | As expected   | Pass   |
| U-TC-23                     | cvTailor                                                    | The rewrite beats the CV it started from  | The same inputs, scored with `analyseMatch`                                               | The draft scores above the source CV                                         | As expected   | Pass   |
| U-TC-24                     | cvTailor                                                    | A different field is still refused        | A shop CV against a backend advert                                                        | Headline stays "Sales Assistant", with a note saying why                     | As expected   | Pass   |
| U-AD-01                     | advert                                                      | Markup is stripped from a pasted page     | `normaliseAdvertText("<h2>Project Manager</h2><p>Lead meetings.</p>")`                    | "Project Manager                                                             |
| Lead meetings."             | As expected                                                 | Pass                                      |
| U-AD-02                     | advert                                                      | A script block goes whole                 | A pasted page carrying `<script>track("apply")</script>`                                  | "track" absent from the result                                               | As expected   | Pass   |
| U-AD-03                     | advert                                                      | Title read from a heading                 | `inferJobTitle("Junior Project Manager – Salem, MA (Hybrid)                               |
| …")`                        | "Junior Project Manager" — location and arrangement dropped | As expected                               | Pass                                                                                      |
| U-AD-04                     | advert                                                      | Title read from a labelled line           | "…                                                                                        |
| Position: Backend Developer |
| …"                          | "Backend Developer"                                         | As expected                               | Pass                                                                                      |
| U-AD-05                     | advert                                                      | Title read from the introducing sentence  | "…As a Junior Project Manager at JD Software, you will…"                                  | "Junior Project Manager"                                                     | As expected   | Pass   |
| U-AD-06                     | advert                                                      | Capitals are put back                     | `inferJobTitle("SENIOR PROJECT MANAGER                                                    |
| …")`                        | "Senior Project Manager"                                    | As expected                               | Pass                                                                                      |
| U-AD-07                     | advert                                                      | Returns nothing rather than guess         | An advert naming no role                                                                  | "" — the headline is then left alone                                         | As expected   | Pass   |
| U-AD-08                     | advert                                                      | A long sentence is not a title            | A sentence ending in "junior developer"                                                   | ""                                                                           | As expected   | Pass   |
| U-AD-09                     | advert                                                      | The work section is found                 | `workSection` on an advert with a "Responsibilities" heading                              | The requirements, without the company blurb                                  | As expected   | Pass   |
| U-AD-10                     | advert                                                      | No heading means no split                 | An advert that announces none                                                             | "" — the caller weighs the whole advert                                      | As expected   | Pass   |
| U-AD-11                     | advert                                                      | Role read from the opening words          | `inferJobTitle("Payroll administrator to run the monthly payroll…")`                      | "Payroll Administrator"                                                      | As expected   | Pass   |
| U-AD-12                     | advert                                                      | The shortest role phrase wins             | "Project manager to deliver software projects on time."                                   | "Project Manager", not the six words before "projects"                       | As expected   | Pass   |
| U-AD-13                     | advert                                                      | The advert’s own capitals are kept        | "QA engineer to own testing…", "WordPress developer to…"                                  | "QA Engineer", "WordPress Developer"                                         | As expected   | Pass   |
| U-AD-14                     | advert                                                      | A role lifted from prose is title-cased   | "We are hiring a junior software developer…"                                              | "Junior Software Developer"                                                  | As expected   | Pass   |
| U-AD-15                     | advert                                                      | A duty is not read as a vacancy           | "Lead client meetings and product demonstrations."                                        | "" — "client" is not a connector                                             | As expected   | Pass   |
| U-AD-16                     | advert                                                      | Only the opening is searched              | A duty line below three lines of company blurb                                            | ""                                                                           | As expected   | Pass   |

---

### 1.2 Page fill

`server/tests/unit/pageFill.test.js` (10 cases) and the `filling the page`
block of `server/tests/unit/cvTailor.test.js` (7 cases).

| Test ID | Module   | Description                                  | Input / Steps                                              | Expected Result                                                    | Actual Result | Status |
| ------- | -------- | -------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------ | ------------- | ------ |
| U-PF-01 | pageFill | An A4 page holds a plausible number of lines | `pageCapacity({ fontSize: 'medium' })`                     | Between 40 and 55                                                  | As expected   | Pass   |
| U-PF-02 | pageFill | Larger type fits fewer lines                 | `large` vs `small`                                         | `large` capacity is lower                                          | As expected   | Pass   |
| U-PF-03 | pageFill | A thin CV reads as thin                      | One role, one qualification, three skills                  | Under 70% of a page, not full                                      | As expected   | Pass   |
| U-PF-04 | pageFill | A CV with real content reads as full         | Three roles with three achievements each, plus a project   | `isFull` true, shortfall 0                                         | As expected   | Pass   |
| U-PF-05 | pageFill | A sidebar is not counted as stacked content  | The same CV as `classic` and as `modern`                   | The two-column estimate is lower                                   | As expected   | Pass   |
| U-PF-06 | pageFill | A hidden section does not fill the page      | `hiddenSections: ['experience']`                           | Fewer lines; that section measures 0                               | As expected   | Pass   |
| U-PF-07 | pageFill | Survives an empty CV                         | `estimateFill({})`                                         | A finite ratio, not full, no exception                             | As expected   | Pass   |
| U-TF-01 | cvTailor | The rewrite reports how full the page is     | Tailor a one-role CV                                       | `pageFill` carries ratio, capacity and `isFull`                    | As expected   | Pass   |
| U-TF-02 | cvTailor | It never ends emptier than it started        | The same                                                   | `ratio >= startRatio`                                              | As expected   | Pass   |
| U-TF-03 | cvTailor | Type is set larger rather than leaving a gap | A thin CV against a long advert                            | `fontSize` is `large`, with a recorded reason                      | As expected   | Pass   |
| U-TF-04 | cvTailor | The longer summary invents nothing           | The same                                                   | Summary names the CV's own qualification and its own "120%" figure | As expected   | Pass   |
| U-TF-05 | cvTailor | It refuses, then helps                       | A shop CV against a backend advert                         | A note with the percentage and "will not invent experience"        | As expected   | Pass   |
| U-TF-06 | cvTailor | A hidden section with content is shown again | `hiddenSections: ['education']` on a CV that has education | Removed from `hiddenSections`, recorded as a change                | As expected   | Pass   |
| U-TF-07 | cvTailor | A full page is left alone                    | A CV with four roles                                       | `isFull` true and the font size is not raised                      | As expected   | Pass   |

---

### 1.3 Template gallery

`client/src/templates/templates.test.jsx` (registry, heading font and sample CV cases) and
`client/src/components/templates/TemplateGallery.test.jsx` (8 cases).

| Test ID | Module          | Description                                  | Input / Steps                                                     | Expected Result                                                      | Actual Result | Status |
| ------- | --------------- | -------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------------------- | ------------- | ------ |
| U-TG-01 | Registry        | Every template has a known category          | Each entry in `TEMPLATES`                                         | `category` is one of `CATEGORIES`; `isTwoColumn` boolean             | As expected   | Pass   |
| U-TG-02 | Registry        | Client and server lists agree                | Keys of `TEMPLATES` vs `TEMPLATE_CATALOGUE`                       | Identical, in the same order                                         | As expected   | Pass   |
| U-TG-03 | templateUtils   | Heading font falls back to the body font     | `buildTemplateVariables({ fontFamily: 'Lora', headingFont: '' })` | `--cv-heading-font` is the Lora stack                                | As expected   | Pass   |
| U-TG-04 | templateUtils   | Heading font can differ from the body        | `fontFamily: 'Inter', headingFont: 'Oswald'`                      | Heading Oswald, body Inter                                           | As expected   | Pass   |
| U-TG-05 | sampleCV        | Sample fills every section                   | `visibleSections(SAMPLE_CV)`                                      | All eight sections                                                   | As expected   | Pass   |
| U-TG-06 | sampleCV        | Borrows styling, never hidden sections       | `sampleFor('modern', { primaryColor, hiddenSections: [...] })`    | Colour carried over; skills and projects still visible               | As expected   | Pass   |
| U-TG-07 | TemplateGallery | One card per template                        | Render with all templates                                         | 11 cards                                                             | As expected   | Pass   |
| U-TG-08 | TemplateGallery | Marks the current template                   | `selectedKey="modern"`                                            | "Modern template (current)", `aria-pressed="true"`                   | As expected   | Pass   |
| U-TG-09 | TemplateGallery | Click hands the template to the caller       | Click the Executive card                                          | `onChoose` called with `key: 'executive'`                            | As expected   | Pass   |
| U-TG-10 | TemplateGallery | Category filter                              | Click "ATS-friendly"                                              | Only the ATS-Friendly card                                           | As expected   | Pass   |
| U-TG-11 | TemplateGallery | Search covers descriptions                   | Type "sidebar"                                                    | Modern shown, Classic hidden                                         | As expected   | Pass   |
| U-TG-12 | TemplateGallery | Photo filter                                 | Tick "With photo"                                                 | Only templates with `usesPhoto`                                      | As expected   | Pass   |
| U-TG-13 | TemplateGallery | Empty state with a way out                   | Search for nothing that exists, then "Clear filters"              | Message shown; then all 11 cards back                                | As expected   | Pass   |
| U-TG-14 | TemplateGallery | "Preview with my CV" needs a CV              | Render without, then with `userCV`                                | Toggle absent, then present                                          | As expected   | Pass   |
| U-TG-15 | sampleCV        | A different person in every template         | `sampleFor` for every registered template                         | 40 distinct names and 40 distinct headlines                          | As expected   | Pass   |
| U-TG-16 | sampleCV        | Every sample is full, with a drawn photo     | `sampleFor` for every template                                    | Photo is an SVG data URL; every section has content                  | As expected   | Pass   |
| U-TG-17 | sampleCV        | Thumbnails wear the template's own palette   | `sampleFor('rosewood', { fontSize: 'large', … })`                 | Rosewood's primary colour; the CV's font size kept                   | As expected   | Pass   |
| U-TG-18 | sampleCV        | A new CV starts with the template's sample   | `sampleContent('rosewood', account)`                              | Sample in every section; account name and email; no photo; no ids    | As expected   | Pass   |
| U-TG-19 | sampleCV        | The sample follows the template until edited | `sampleSwapFor` before and after the summary is changed           | New sample, then no change                                           | As expected   | Pass   |
| U-TG-20 | sampleCV        | Leftover sample text is listed and cleared   | `sampleLeftovers`, then `clearSampleContent`                      | All sections listed, then none; a real entry beside the sample stays | As expected   | Pass   |

## 2. System test cases

### 2.1 Infrastructure

| Test ID | Module         | Description                                   | Input / Steps                          | Expected Result                                           | Actual Result                                   | Status |
| ------- | -------------- | --------------------------------------------- | -------------------------------------- | --------------------------------------------------------- | ----------------------------------------------- | ------ |
| ST-001  | Infrastructure | Health check responds                         | Send `GET /api/health`                 | 200 with `success: true` and `data.status` equal to `ok`  | As expected, and `data.database` is `connected` | Pass   |
| ST-002  | Infrastructure | Unknown route is handled                      | Send `GET /api/does-not-exist`         | 404 with `success: false` and a "Route not found" message | As expected                                     | Pass   |
| ST-003  | Infrastructure | Client reaches the API through the Vite proxy | Request `GET /api/health` on port 5173 | Same payload as calling port 5000 directly                | As expected                                     | Pass   |

### 2.2 Registration

| Test ID | Module       | Description                         | Input / Steps                                        | Expected Result                                      | Actual Result | Status |
| ------- | ------------ | ----------------------------------- | ---------------------------------------------------- | ---------------------------------------------------- | ------------- | ------ |
| ST-010  | Registration | Valid details create an account     | `POST /api/auth/register` with name, email, password | 201, user returned, httpOnly cookie set              | As expected   | Pass   |
| ST-011  | Registration | The password hash is never returned | Register, then search the whole response body        | No occurrence of `passwordHash` anywhere in the body | As expected   | Pass   |
| ST-012  | Registration | The password is stored hashed       | Register, then read the stored document              | Stored value differs from input and starts `$2`      | As expected   | Pass   |
| ST-013  | Registration | Duplicate email is rejected         | Register the same email twice                        | 409 with `success: false`                            | As expected   | Pass   |
| ST-014  | Registration | Password shorter than 8 is rejected | Register with password `pass1`                       | 400 with a length message                            | As expected   | Pass   |
| ST-015  | Registration | Password with no number is rejected | Register with password `passwordonly`                | 400 with a "must contain a number" message           | As expected   | Pass   |
| ST-016  | Registration | Password with no letter is rejected | Register with password `12345678`                    | 400 with a "must contain a letter" message           | As expected   | Pass   |
| ST-017  | Registration | Invalid email is rejected           | Register with email `not-an-email`                   | 400                                                  | As expected   | Pass   |
| ST-018  | Registration | Cannot self-register as admin       | Register with `role: "admin"` in the body            | 201 but the created role is `user`                   | As expected   | Pass   |

### 2.3 Login and session

| Test ID | Module  | Description                                            | Input / Steps                                       | Expected Result                         | Actual Result | Status |
| ------- | ------- | ------------------------------------------------------ | --------------------------------------------------- | --------------------------------------- | ------------- | ------ |
| ST-020  | Login   | Correct credentials log in                             | `POST /api/auth/login` with valid details           | 200, user returned, cookie set          | As expected   | Pass   |
| ST-021  | Login   | Wrong password is rejected                             | Login with an incorrect password                    | 401                                     | As expected   | Pass   |
| ST-022  | Login   | Unknown email and wrong password are indistinguishable | Compare both responses                              | Identical status and identical message  | As expected   | Pass   |
| ST-023  | Login   | Blocked account cannot log in                          | Set status to `blocked`, then log in                | 403 with a message containing "blocked" | As expected   | Pass   |
| ST-024  | Login   | Login time is recorded                                 | Log in, then read the stored document               | `lastLoginAt` is a date                 | As expected   | Pass   |
| ST-025  | Session | Anonymous request is rejected                          | `GET /api/auth/me` with no cookie                   | 401 with `success: false`               | As expected   | Pass   |
| ST-026  | Session | Valid cookie identifies the user                       | Register, then `GET /api/auth/me` on the same agent | 200 with the correct email              | As expected   | Pass   |
| ST-027  | Session | Logout ends the session                                | Register, logout, then `GET /api/auth/me`           | 401                                     | As expected   | Pass   |

### 2.4 Profile

| Test ID | Module   | Description                               | Input / Steps                                                  | Expected Result                                | Actual Result | Status |
| ------- | -------- | ----------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------- | ------------- | ------ |
| ST-030  | Profile  | Name can be updated                       | `PUT /api/users/me` with a new name                            | 200 and the new name is returned               | As expected   | Pass   |
| ST-031  | Profile  | Profile update requires a session         | `PUT /api/users/me` with no cookie                             | 401                                            | As expected   | Pass   |
| ST-032  | Password | Password change works end to end          | Change the password, then try the old and the new one at login | Old password gives 401, new password gives 200 | As expected   | Pass   |
| ST-033  | Password | Wrong current password is rejected        | Change the password supplying the wrong current one            | 400                                            | As expected   | Pass   |
| ST-034  | Password | New password must differ from the current | Change the password to the same value                          | 400                                            | As expected   | Pass   |

### 2.5 Client routing and guards

| Test ID | Module         | Description                                          | Input / Steps                                                     | Expected Result                             | Actual Result | Status |
| ------- | -------------- | ---------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------- | ------------- | ------ |
| ST-040  | Routing        | Landing page renders for a visitor                   | Render at `/` with no session                                     | The hero heading is shown                   | As expected   | Pass   |
| ST-041  | Routing        | Landing page offers registration                     | Render at `/` with no session                                     | A link pointing at `/register` is present   | As expected   | Pass   |
| ST-042  | Routing        | Login page renders                                   | Render at `/login`                                                | The "Log in" heading is shown               | As expected   | Pass   |
| ST-043  | Guard          | Guarded route redirects a visitor                    | Render at `/dashboard` with no session                            | The login page is shown instead             | As expected   | Pass   |
| ST-044  | Routing        | Unknown route shows a not-found page                 | Render at `/no-such-page`                                         | The "Page not found" heading is shown       | As expected   | Pass   |
| ST-045  | Guard          | Guarded route renders for a logged-in user           | Render at `/dashboard` with a mocked session                      | The "My CVs" heading is shown               | As expected   | Pass   |
| ST-046  | Navigation     | Navigation reflects the logged-in state              | Render at `/` with a mocked session                               | A "Log out" button is present               | As expected   | Pass   |
| ST-047  | Google sign-in | First Google sign-in creates an account              | `POST /api/auth/google` with a token Google verifies (mocked)     | 200, `isNew: true`, no password, cookie set | As expected   | Pass   |
| ST-048  | Google sign-in | Same email links to the existing account             | Register, then sign in with Google for that email                 | Same account, `googleId` stored             | As expected   | Pass   |
| ST-049  | Google sign-in | Unverified email, blocked user and admin are refused | Sign in with each                                                 | 401, 403, 403                               | As expected   | Pass   |
| ST-050  | Google sign-in | Google-only account sets its first password          | `PUT /api/users/me/password` with only `newPassword`, then log in | 200, then password login works              | As expected   | Pass   |
| ST-051  | Confirm modal  | Delete asks in a centred modal                       | Click a confirm, then Confirm / Cancel                            | Resolves true / false; modal closes         | As expected   | Pass   |
| ST-052  | Password reset | Reset code is emailed, only its hash stored         | `POST /api/auth/forgot-password` for a registered address (mail mocked) | 200, six-digit code in the mail, `codeHash` ≠ code, attempts 0 | As expected   | Pass   |
| ST-053  | Password reset | Unknown and blocked addresses get the same reply    | Request for `nobody@…` and for a blocked account                  | 200, same message as a real account, nothing sent | As expected   | Pass   |
| ST-054  | Password reset | A new request replaces the earlier code             | Request twice, verify the first then the second                   | One record; first 400, second 200           | As expected   | Pass   |
| ST-055  | Password reset | Right code returns a reset token                    | `POST /api/auth/verify-otp` with the emailed code                 | 200 with `resetToken`                       | As expected   | Pass   |
| ST-056  | Password reset | Wrong code counts; five misses kill the code        | Verify a wrong code once, then five times, then the right one     | 400 with `attempts` 1; record gone; 400     | As expected   | Pass   |
| ST-057  | Password reset | Expired code is refused                             | Set `expiresAt` to the past, then verify                          | 400                                         | As expected   | Pass   |
| ST-058  | Password reset | New password works, old one does not                | `POST /api/auth/reset-password` with the token, then log in both ways | 200; old login 401, new login 200; `PASSWORD_RESET` logged | As expected   | Pass   |
| ST-059  | Password reset | Token is single-use and must be a reset token       | Reset twice with one token; reset with a login cookie's JWT       | 200 then 400; 400                           | As expected   | Pass   |
| ST-060  | Password reset | Google-only account gets its first password         | Create a user with `googleId` and no hash, run all three steps    | 200, `hasPassword: true`                    | As expected   | Pass   |

---

### 2.6 Job-Tailored CV Rewrite

`server/tests/integration/cvTailor.test.js` (21 cases).

| Test ID | Module       | Description                                   | Input / Steps                                        | Expected Result                                                                                                           | Actual Result | Status |
| ------- | ------------ | --------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------- | ------ |
| S-TR-01 | Tailor API   | Rejects an anonymous caller                   | `POST /api/cvs/:id/tailor` with no session           | 401                                                                                                                       | As expected   | Pass   |
| S-TR-02 | Tailor API   | Another user's CV is not reachable            | Sign in as a second user, tailor the first user's CV | 404, not 403 — 403 would confirm the id is real                                                                           | As expected   | Pass   |
| S-TR-03 | Tailor API   | Validates the advert                          | `jobDescription: "Dev wanted"`                       | 400                                                                                                                       | As expected   | Pass   |
| S-TR-04 | Tailor API   | Returns draft, changes and comparison         | A filled CV and a pasted advert                      | 200 with `draft`, `changes`, `comparison`, `suggestedTitle`                                                               | As expected   | Pass   |
| S-TR-05 | Tailor API   | The preview stores nothing                    | Run a preview, then count CVs                        | Still one CV                                                                                                              | As expected   | Pass   |
| S-TR-06 | Tailor API   | Accepts a job from the board                  | `{ jobId }` for an open job                          | 200, headline set to that job's title                                                                                     | As expected   | Pass   |
| S-TR-07 | Tailor save  | Creates a new CV, original untouched          | Preview, then `POST /api/cvs/:id/tailor/save`        | 201, two CVs, the original's headline and summary unchanged                                                               | As expected   | Pass   |
| S-TR-08 | Tailor save  | Stores the user's edits, not the draft        | Edit the summary before saving                       | The saved CV has the edited summary                                                                                       | As expected   | Pass   |
| S-TR-09 | Tailor save  | The tailored CV is never primary              | Tailor from a primary CV                             | New CV `isPrimary: false`; the original keeps the flag                                                                    | As expected   | Pass   |
| S-TR-10 | Tailor save  | Refuses a body with no draft                  | `POST .../tailor/save` with only a title             | 400                                                                                                                       | As expected   | Pass   |
| S-TR-11 | Activity log | The save is recorded                          | Save a tailored CV, read the log                     | A `CV_TAILOR` entry with the job title in `meta`                                                                          | As expected   | Pass   |
| S-TR-12 | Tailor save  | Match figures land on the new CV only         | Save a tailored draft, then reload the source CV     | New CV has `baselineMatchScore` < `matchScore`; the source's `tailoredFor` is still null and its strength score unchanged | As expected   | Pass   |
| S-TR-13 | Tailor save  | The saved draft is what gets scored           | Strip the summary and skills out before saving       | Stored `matchScore` is below the figure the preview promised                                                              | As expected   | Pass   |
| S-TR-14 | Tailor save  | No advert means no score, not a guess         | Save with no `jobId` and no `jobDescription`         | Both figures null                                                                                                         | As expected   | Pass   |
| S-TR-15 | Tailor API   | Offers a title from the name and role         | Preview with jobTitle “Backend Developer”            | `suggestedTitle` is `Test Person-Backend Developer`, not the source CV title                                              | As expected   | Pass   |
| S-TR-16 | Tailor save  | Keeps the offered title when untouched        | Save with no `title` in the body                     | The saved CV is named `Test Person-Backend Developer`                                                                     | As expected   | Pass   |
| S-TR-17 | Tailor save  | The user can still name it themselves         | Save with `title: “For Acme, final”`                 | The saved CV keeps the typed title                                                                                        | As expected   | Pass   |
| S-TR-18 | Tailor API   | Reads a pasted advert for its own title       | Preview with `jobDescription` only, title box empty  | `jobTitle` is the role the advert names; `suggestedTitle` carries it                                                      | As expected   | Pass   |
| S-TR-19 | Tailor API   | The typed title wins over the text            | Preview with both                                    | The typed title is used                                                                                                   | As expected   | Pass   |
| S-TR-20 | Tailor API   | Markup pasted from a careers page is stripped | `<h1>…</h1><p>…</p>` as the advert                   | 200, title still found, no tags reach the weighting                                                                       | As expected   | Pass   |
| S-TR-21 | Tailor API   | An advert naming no role is not a failure     | A paste with no job title in it                      | 200, `jobTitle` empty, the CV keeps its own headline                                                                      | As expected   | Pass   |
| S-JM-10 | Match API    | A pasted advert is read for its title         | `POST /api/job-match` with `jobDescription` only     | Stored `jobTitle` is the role the advert names                                                                            | As expected   | Pass   |
| S-JM-11 | Match API    | Markup never reaches the shared corpus        | A page of HTML as the advert                         | Stored `jobDescription` holds no tags                                                                                     | As expected   | Pass   |
| S-JM-12 | Match API    | Paste and board agree on the same advert      | The same advert by `jobId` and by paste              | Scores within 10 points                                                                                                   | As expected   | Pass   |
| S-CL-06 | Cover letter | Names the role with the title box empty       | Preview with `jobDescription` only                   | Subject and body name the advertised role                                                                                 | As expected   | Pass   |
| S-CL-07 | Cover letter | Markup never reaches the letter               | An advert pasted as HTML                             | No tags in the composed body                                                                                              | As expected   | Pass   |

---

### 2.7 Match badges on the job board

`server/tests/integration/jobMatch.test.js`, `POST /api/job-match/scores`
(8 cases). The three below cover the before-and-after badge.

| Test ID | Module    | Description                                    | Input / Steps                                        | Expected Result                                                        | Actual Result | Status |
| ------- | --------- | ---------------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------- | ------------- | ------ |
| S-MB-01 | Board API | Reports a CV already tailored for a job        | Tailor and save a CV for a job, then score the board | That job's row carries `tailored` with both figures and the CV's title | As expected   | Pass   |
| S-MB-02 | Board API | A tailored CV shows without a primary CV       | The same, with no CV starred                         | `cv` is null, `matchScore` is null, `tailored` is still returned       | As expected   | Pass   |
| S-MB-03 | Board API | No tailored CV is reported where there is none | Score a job the user has not rewritten for           | `tailored` is null                                                     | As expected   | Pass   |

---

## 3. Manual test cases

These were carried out by hand against the running application, because they
involve the browser, the real database or an installed service.

| Test ID | Module     | Description                           | Input / Steps                                              | Expected Result                                   | Actual Result                                       | Status |
| ------- | ---------- | ------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------- | ------ |
| MT-001  | Database   | The application connects to MongoDB   | Start the server, open `/api/health`                       | `data.database` is `connected`                    | As expected                                         | Pass   |
| MT-002  | Seed       | The admin account can be created      | Run `npm run seed:admin`                                   | Admin account created and reported                | As expected                                         | Pass   |
| MT-003  | Seed       | Running the seed twice is safe        | Run `npm run seed:admin` a second time                     | Existing account updated, not duplicated          | As expected                                         | Pass   |
| MT-004  | Seed       | The example password is refused       | Set `ADMIN_PASSWORD` to the example value and run the seed | Script refuses and exits with an error            | Refused with "Refusing to use the example password" | Pass   |
| MT-005  | Auth       | The seeded admin can log in           | `POST /api/auth/login` with the seeded credentials         | 200 and the returned role is `admin`              | As expected                                         | Pass   |
| MT-006  | Auth       | A visitor can register in the browser | Complete the form at `/register`                           | Account created and the dashboard is shown        | As expected                                         | Pass   |
| MT-007  | Uploads    | An avatar image can be uploaded       | Upload a PNG under 2 MB to `/api/users/me/avatar`          | 200, `avatarUrl` set, file served from `/uploads` | As expected, file served with 200                   | Pass   |
| MT-008  | Uploads    | An oversized image is refused         | Upload a 3 MB image                                        | 400 with a clear size message, nothing stored     | "The image must be smaller than 2 MB"               | Pass   |
| MT-009  | Rate limit | Repeated failed logins are throttled  | Submit 11 wrong passwords within 15 minutes                | The 11th attempt is refused                       | Attempts 1–10 gave 401, attempt 11 gave 429         | Pass   |
| MT-010  | Uploads    | A non-image file is refused           | Upload a `.txt` file as an avatar                          | 400 with a file-type message                      | "Only JPG, PNG and WEBP images are allowed"         | Pass   |

---

## 4. How the tests are run

| Command               | Scope                                                                    |
| --------------------- | ------------------------------------------------------------------------ |
| `npm test`            | Every server and client test                                             |
| `npm run test:server` | Vitest and Supertest against the Express app, using an in-memory MongoDB |
| `npm run test:client` | Vitest and React Testing Library                                         |

### 2.8 Account types and company approval

`server/tests/integration/accountsAndCompanies.test.js` (19 cases).

| Test ID | Module       | Description                                | Input / Steps                                    | Expected Result                                | Actual Result | Status |
| ------- | ------------ | ------------------------------------------ | ------------------------------------------------ | ---------------------------------------------- | ------------- | ------ |
| S-AC-01 | Account type | Starts unset                               | Register, `GET /api/auth/me`                     | `accountType: null`                            | As expected   | Pass   |
| S-AC-02 | Account type | Chosen once, never changed                 | `PATCH /users/me/account-type` twice             | 200, then 409                                  | As expected   | Pass   |
| S-AC-03 | Account type | Rejects an unknown type                    | `accountType: "admin"`                           | 400                                            | As expected   | Pass   |
| S-AC-04 | Permissions  | Job seeker cannot create a company         | Job seeker `POST /api/companies`                 | 403                                            | As expected   | Pass   |
| S-AC-05 | Company      | Verification details are required          | Employer posts only a name                       | 400                                            | As expected   | Pass   |
| S-AC-06 | Permissions  | Employer cannot save a job                 | Employer `POST /api/jobs/:id/save`               | 403                                            | As expected   | Pass   |
| S-AC-07 | Company      | Starts pending and cannot post             | Create company + document, post a job            | `status: pending`; job post 403                | As expected   | Pass   |
| S-AC-08 | Visibility   | Pending company's jobs are hidden          | Job of a pending company on board / job page     | Board empty, page 404; owner still sees it     | As expected   | Pass   |
| S-AC-09 | Admin review | Lists pending with counts                  | `GET /api/admin/companies?status=pending`        | 1 company, counts, `hasDocument`, no file name | As expected   | Pass   |
| S-AC-10 | Admin review | Approval lets the company post             | Approve, then post a job                         | 200, then 201                                  | As expected   | Pass   |
| S-AC-11 | Admin review | No approval without a document             | Approve a company with no document               | 400                                            | As expected   | Pass   |
| S-AC-12 | Admin review | Rejection needs a reason the employer sees | Reject without, then with a reason               | 400; then `rejected` with the reason           | As expected   | Pass   |
| S-AC-13 | Company      | Editing a rejected company resubmits it    | `PUT /companies/mine` on a rejected company      | `status: pending`, reason cleared              | As expected   | Pass   |
| S-AC-14 | Admin review | Admin only                                 | Job seeker `GET /api/admin/companies`            | 403                                            | As expected   | Pass   |
| S-AC-15 | Company      | Approved details are locked                | `PUT /companies/mine` on an approved company     | 403, name unchanged                            | As expected   | Pass   |
| S-AC-16 | Company      | Approved document cannot be replaced       | Upload a document to an approved company         | 403                                            | As expected   | Pass   |
| S-AC-17 | Company      | Pending company can still be edited        | `PUT /companies/mine` while pending              | 200, new name                                  | As expected   | Pass   |
| S-AC-18 | Document     | Private to owner and admin                 | Owner, admin, another employer read the document | 200, 200, 404                                  | As expected   | Pass   |
| S-AC-19 | Document     | Only PDF / JPG / PNG                       | Upload a `.txt` file                             | 400                                            | As expected   | Pass   |

### 2.9 Public "open to work" preview

`server/tests/integration/talentPreview.test.js` (6 cases). The one directory
route that needs no login, so the tests check what it leaves out.

| Test ID | Module      | Description                            | Input / Steps                                                                    | Expected Result                                                  | Actual Result | Status |
| ------- | ----------- | -------------------------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ------------- | ------ |
| S-TP-01 | shortName   | Shortens a full name                   | `"Asha Kumari Shrestha"`                                                         | `"Asha S."`                                                      | As expected   | Pass   |
| S-TP-02 | shortName   | Leaves a single name alone             | `"Madonna"`, `""`                                                                | `"Madonna"`, `""`                                                | As expected   | Pass   |
| S-TP-03 | Preview API | Public, and returns only safe fields   | Visitor `GET /api/talent/preview`                                                | 200; short name and profile labels; no id, email, photo or about | As expected   | Pass   |
| S-TP-04 | Preview API | Only active, open-to-work job seekers  | Add closed, blocked, deleted, employer and admin accounts beside one open seeker | Exactly one person returned                                      | As expected   | Pass   |
| S-TP-05 | Preview API | Capped at eight                        | Ten open-to-work seekers                                                         | Eight returned                                                   | As expected   | Pass   |
| S-TP-06 | Directory   | The rest of the directory stays closed | Visitor `GET /api/talent`                                                        | 401                                                              | As expected   | Pass   |

### 2.10 Site search

`server/tests/integration/search.test.js` (6 cases) and
`client/src/utils/siteSearch.test.js` (11 cases, for the part that runs in the browser).

| Test ID | Module     | Description                                   | Input / Steps                                      | Expected Result                                   | Actual Result | Status |
| ------- | ---------- | --------------------------------------------- | -------------------------------------------------- | ------------------------------------------------- | ------------- | ------ |
| S-SR-01 | Search API | Refuses a one-letter query                    | `GET /api/search?q=a`                              | 400                                               | As expected   | Pass   |
| S-SR-02 | Search API | Refuses an unknown type                       | `type=secrets`                                     | 400                                               | As expected   | Pass   |
| S-SR-03 | Search API | Jobs of approved companies only               | One approved, one pending company, each with a job | Only the approved company's job                   | As expected   | Pass   |
| S-SR-04 | Search API | Published posts only                          | One published and one draft post, `type=blog`      | Only the published post; other groups empty       | As expected   | Pass   |
| S-SR-05 | Search API | People as public cards                        | Open and closed job seekers, `type=people`         | One result, "Oliver B.", no email in the response | As expected   | Pass   |
| S-SR-06 | Search API | Regular-expression characters taken literally | `q=.*`                                             | 200, no jobs                                      | As expected   | Pass   |
| U-SR-01 | siteSearch | Title starting with the query ranks highest   | "react" against "React Developer"                  | Score 3, then 2 for a contained word, 1 elsewhere | As expected   | Pass   |
| U-SR-02 | siteSearch | Every typed word must match                   | "react python" against "React Developer"           | No match                                          | As expected   | Pass   |
| U-SR-03 | siteSearch | FAQ answers link to their anchor              | "photo"                                            | A result linking to `/faq#photo`                  | As expected   | Pass   |
| U-SR-04 | siteSearch | Template link depends on login                | "classic", visitor and signed in                   | `/features/templates`, then `/templates`          | As expected   | Pass   |
| U-SR-05 | siteSearch | Signed-in pages hidden from visitors          | "my cvs"                                           | `/cvs` offered only when signed in                | As expected   | Pass   |
| U-SR-06 | siteSearch | Person links to sign-up or the directory      | A person result, visitor and employer              | `/register`, then `/talent`                       | As expected   | Pass   |
| U-SR-07 | siteSearch | Scope and cap                                 | Three jobs, scope `jobs`, cap 2                    | One group of two rows                             | As expected   | Pass   |

### 1.4 Toast messages

`client/src/components/ui/Toast.test.jsx` (6 cases). The toasts are driven
through `useToast`, as the application drives them, rather than by rendering
the component with made-up props.

| Test ID | Module | Description                                 | Input/Steps                                               | Expected Result                          | Actual Result | Status |
| ------- | ------ | ------------------------------------------- | --------------------------------------------------------- | ---------------------------------------- | ------------- | ------ |
| U-TO-01 | Toast  | A success is announced as a status          | `toast.success('Your profile has been updated')`          | One `role="status"` carrying the message | As expected   | Pass   |
| U-TO-02 | Toast  | A failure is announced at once              | `toast.error('That email address is already registered')` | One `role="alert"` carrying it           | As expected   | Pass   |
| U-TO-03 | Toast  | It can be crossed off before its time is up | Raise an error, click "Dismiss message"                   | No alert remains                         | As expected   | Pass   |
| U-TO-04 | Toast  | It hides itself                             | Raise a success, advance the clock 4.1 s                  | No status remains                        | As expected   | Pass   |
| U-TO-05 | Toast  | The same message is not stacked twice       | Raise the identical error twice                           | Exactly one alert                        | As expected   | Pass   |
| U-TO-06 | Toast  | An empty message is ignored                 | `toast.error('')`                                         | Nothing is shown                         | As expected   | Pass   |

### 1.5 Cover letter composer

Automated: `server/tests/unit/coverLetterComposer.test.js` (35 cases).

| Test ID | Module   | Description                                   | Input / Steps                                | Expected Result                                    | Actual Result | Status |
| ------- | -------- | --------------------------------------------- | -------------------------------------------- | -------------------------------------------------- | ------------- | ------ |
| U-CL-01 | Composer | A missing fact drops its sentence             | `fill` with one placeholder empty            | Returns `null`, so the caller falls back           | As expected   | Pass   |
| U-CL-02 | Composer | A CV line becomes a clause                    | "Cut average fulfilment time by 35%"         | "cut average fulfilment time by 35%"               | As expected   | Pass   |
| U-CL-03 | Composer | An opening acronym keeps its capitals         | "SQL reporting rebuilt…"                     | Still starts "SQL"                                 | As expected   | Pass   |
| U-CL-04 | Composer | The current role is the one spoken from       | Two roles, one `isCurrent`                   | The current employer                               | As expected   | Pass   |
| U-CL-05 | Composer | Skills are ordered by level                   | Expert, Advanced, Intermediate               | Expert first                                       | As expected   | Pass   |
| U-CL-06 | Composer | Quantified evidence leads                     | One quantified and one plain line            | The quantified line is first                       | As expected   | Pass   |
| U-CL-07 | Composer | Only shared skills are named                  | CV: Excel, SQL, Power BI; advert: Excel, SQL | Power BI not named                                 | As expected   | Pass   |
| U-CL-08 | Composer | A gap is advice, never a claim                | Advert asks for Python, CV has none          | "Python" in `notes`, absent from the letter        | As expected   | Pass   |
| U-CL-09 | Composer | A sparse CV still produces a letter           | Name and one skill only                      | A letter, plus notes saying what was missing       | As expected   | Pass   |
| U-CL-10 | Composer | Nothing quantified is asked for, not invented | Experience with no numbers                   | `noQuantifiedAchievement` note, no `%` in the body | As expected   | Pass   |
| U-CL-11 | Composer | A project stands in for employment            | No experience, one project                   | The project is cited, with a note                  | As expected   | Pass   |
| U-CL-12 | Composer | The subject stays within Gmail's width        | A 300-character job title                    | Subject ≤ 140 characters                           | As expected   | Pass   |

### 1.6 MIME builder

Automated: `server/tests/unit/mimeBuilder.test.js` (15 cases).

| Test ID | Module | Description                                | Input / Steps                        | Expected Result                             | Actual Result | Status |
| ------- | ------ | ------------------------------------------ | ------------------------------------ | ------------------------------------------- | ------------- | ------ |
| U-MB-01 | MIME   | ASCII headers are left alone               | "Application for Operations Manager" | Unchanged                                   | As expected   | Pass   |
| U-MB-02 | MIME   | A non-ASCII subject is encoded             | "Application — Pokhará"              | RFC 2047 encoded-word, decodes back         | As expected   | Pass   |
| U-MB-03 | MIME   | A comma in a name cannot split the address | "Pariyar, Rijan"                     | Quoted display name                         | As expected   | Pass   |
| U-MB-04 | MIME   | Headers end CRLF                           | Any message                          | First line ends `\r\n`                      | As expected   | Pass   |
| U-MB-05 | MIME   | No attachment means no multipart           | `attachment: null`                   | `text/plain`, no boundary                   | As expected   | Pass   |
| U-MB-06 | MIME   | An attachment makes it multipart           | A PDF buffer                         | `multipart/mixed`, closing boundary present | As expected   | Pass   |
| U-MB-07 | MIME   | base64 is wrapped to the standard          | A 5000-byte attachment               | No line longer than 76 characters           | As expected   | Pass   |
| U-MB-08 | MIME   | The body survives encoding                 | A letter with blank lines            | Decodes back identically                    | As expected   | Pass   |
| U-MB-09 | MIME   | base64url has no `+`, `/` or padding       | Any message                          | URL-safe alphabet only                      | As expected   | Pass   |

### 2.11 Cover letters and Gmail

Automated: `server/tests/integration/coverLetter.test.js` (10) and
`server/tests/integration/gmailMail.test.js` (24). Google and Chromium are
both replaced; no test reaches either.

| Test ID | Module      | Description                                   | Input / Steps            | Expected Result                                 | Actual Result | Status |
| ------- | ----------- | --------------------------------------------- | ------------------------ | ----------------------------------------------- | ------------- | ------ |
| S-CL-01 | Preview     | A session is required                         | No cookie                | 401                                             | As expected   | Pass   |
| S-CL-02 | Preview     | A letter is composed from the CV              | Own CV, company name     | 200, subject and body name the role and company | As expected   | Pass   |
| S-CL-03 | Preview     | Another user's CV is refused                  | A stranger's CV id       | 404, not 403                                    | As expected   | Pass   |
| S-CL-04 | Preview     | A company name is required                    | Blank company            | 400                                             | As expected   | Pass   |
| S-CL-05 | Preview     | A too-short advert is refused                 | 9-character description  | 400                                             | As expected   | Pass   |
| S-CL-06 | Preview     | No advert is not the same as a short one      | Empty description        | 200                                             | As expected   | Pass   |
| S-CL-07 | Preview     | A preview stores nothing                      | One preview call         | No record written                               | As expected   | Pass   |
| S-GM-01 | Drafts      | A session is required                         | No cookie                | 401                                             | As expected   | Pass   |
| S-GM-02 | Drafts      | No connection is explained                    | Signed in, no grant      | 409, "connect your Gmail"                       | As expected   | Pass   |
| S-GM-03 | Drafts      | A grant without compose is caught             | Scope `openid email`     | 409, "permission to compose"                    | As expected   | Pass   |
| S-GM-04 | Drafts      | The draft is created                          | Valid message            | 201, draft id and Gmail link                    | As expected   | Pass   |
| S-GM-05 | Drafts      | The log records the recipient, not the letter | Valid message            | `meta.to` present, body absent                  | As expected   | Pass   |
| S-GM-06 | Drafts      | The CV is attached when asked                 | `attachCv: true`         | PDF rendered, message multipart                 | As expected   | Pass   |
| S-GM-07 | Drafts      | The letter can go alone                       | `attachCv: false`        | No PDF rendered, not multipart                  | As expected   | Pass   |
| S-GM-08 | Drafts      | A failed render is explained                  | Chromium throws          | 503, "untick the attachment"                    | As expected   | Pass   |
| S-GM-09 | Drafts      | Another user's CV is refused                  | A stranger's CV id       | 404                                             | As expected   | Pass   |
| S-GM-10 | Drafts      | A bad recipient is rejected                   | `to: not-an-email`       | 400                                             | As expected   | Pass   |
| S-GM-11 | Drafts      | A stale grant asks for reconnection           | Gmail answers 403        | 409, "connect again"                            | As expected   | Pass   |
| S-GM-12 | Send        | Sending needs confirmation                    | No `confirm`             | 400, Gmail never called                         | As expected   | Pass   |
| S-GM-13 | Send        | A truthy confirmation is not enough           | `confirm: 'yes'`         | 400                                             | As expected   | Pass   |
| S-GM-14 | Send        | A confirmed send goes, and is logged          | `confirm: true`          | 200, `GMAIL_SEND` written                       | As expected   | Pass   |
| S-GM-15 | Drafts list | To and Subject are read back                  | One stubbed draft        | Recipient and subject returned                  | As expected   | Pass   |
| S-GM-16 | Drafts list | An empty mailbox is not an error              | No drafts                | 200, empty array                                | As expected   | Pass   |
| S-GM-17 | Draft send  | The logged recipient comes from the draft     | Draft addressed to A     | `meta.to` is A, not the request's               | As expected   | Pass   |
| S-GM-18 | Delete      | A draft is deleted                            | Valid id                 | 200, DELETE issued to Gmail                     | As expected   | Pass   |
| S-GM-19 | Delete      | An already-deleted draft is not an error      | Gmail answers 404        | 200                                             | As expected   | Pass   |
| S-GM-20 | Sent        | Only the caller's letters are listed          | Another user's log entry | Empty list                                      | As expected   | Pass   |
