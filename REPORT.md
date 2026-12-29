# RE:WIND 2026 — Project Report

**Team / Solo name:** TVA  
**Project / Track:** TaskFlow — Fix the task board (Track 02) · [Challenge repository](https://github.com/dhanushveerla/rewind-2026/tree/main)  
**Public portfolio copy** · [itsyouradi/taskflow-rewind-2026](https://github.com/itsyouradi/taskflow-rewind-2026)

## 1. Problem Understanding

TaskFlow is a shared task board with three columns, To do, In progress and Done. When we opened it, all three counts were zero even though `GET /api/tasks` returned 24 tasks. Once the cards loaded, we could see problems with moving, saving and searching for tasks.

## 2. Bug Fixes

The brief identifies 13 intentional bugs without listing them. We checked 45 reported behaviors, including usability problems and failures that need unusual timing. A single fix can cover several behaviors. F19 and F20 both concern a slow form submission, for example, but one protects the saved task and the other protects the next draft.

The F numbers match the review and the tests. Source locations under **Root cause** refer to the original starter. Each code link opens the change in the repaired project.

### F01 — Blank board

- **Problem:** The API returned 24 tasks. The page showed zero.
- **Root cause:** `public/app.js:26–27`. The selector looked for `#task-form` but the HTML used `taskForm`. The script stopped before loading tasks.
- **Fix:** Match the form ID so startup reaches the load call. [Code](public/app.js#L53)
- **Verification:** Submit a title with no date. The new card appears and a fresh board loads eight cards per column. [Test F01](tests/board.test.js#L40)

### F02 — Blocked clicks

- **Problem:** Clicking a field sometimes selected nothing.
- **Root cause:** `public/style.css:48–49`. The transparent notification layer covered the window and intercepted clicks.
- **Fix:** Let pointer events pass through the layer. [Code](public/style.css#L77)
- **Verification:** The computed pointer setting is `none`. Chromium clicks reached the input even with a notification visible. [Test F02](tests/board.test.js#L129)

### F03 — Repeated cards

- **Problem:** One task appeared in all three columns.
- **Root cause:** `public/app.js:92`. The filter used assignment, changing each status while checking it.
- **Fix:** Compare with `===` and leave the task unchanged. [Code](public/app.js#L289)
- **Verification:** Three different statuses produce counts of 1, 1, 1 instead of 3, 3, 3. [Test F03](tests/board.test.js#L60)

### F04 — Missing form data

- **Problem:** A valid title returned “Title required”.
- **Root cause:** `server.js:10–11`. Express checked the request before reading the JSON body.
- **Fix:** Run the JSON parser before the task router. [Code](server.js#L14)
- **Verification:** A valid title returns 201 with the submitted fields. A blank one returns 400. [Test F04](tests/api.test.js#L62)

### F05 — Wrong move address

- **Problem:** The move arrows returned 404.
- **Root cause:** `src/routes/tasks.js:72`. The router added an extra `/task` to the URL.
- **Fix:** Register PATCH at `/:id` inside the existing task router. [Code](src/routes/tasks.js#L141)
- **Verification:** Move forward, restart and move back. Both changes persist. [Test F05](tests/api.test.js#L72)

### F06 — Repeated actions

- **Problem:** One Delete click sent several requests after searches.
- **Root cause:** `public/app.js:97–107`. Every board redraw registered another listener.
- **Fix:** Register one click listener on the board outside the draw function. [Code](public/app.js#L313)
- **Verification:** Search, clear, then delete once. The request count stays at one. [Test F06](tests/board.test.js#L81)

### F07 — Duplicate IDs

- **Problem:** The first new task reused ID 25.
- **Root cause:** `src/routes/tasks.js:57`. The 24 seed tasks skip ID 7, so the count is smaller than the highest ID.
- **Fix:** Choose one above the largest current ID while the save is queued. [Code](src/routes/tasks.js#L119)
- **Verification:** The first ID is 26. Removing a middle row and adding another keeps all live IDs distinct. [Test F07](tests/api.test.js#L87)

### F08 — Lost edits

- **Problem:** Two saves could overwrite one another.
- **Root cause:** `src/db.js:24–29`. Both read the same old board before either finished writing.
- **Fix:** Queue the entire read, edit and save operation in one process. [Code](src/db.js#L114)
- **Verification:** Delay one edit and start another. Both survive, even after an earlier rejected edit. [Test F08](tests/storage.test.js#L8)

### F09 — Task text interpreted as HTML

- **Problem:** A title containing `<b>draft</b>` became bold and lost the brackets.
- **Root cause:** `public/app.js:49–64`. The template inserted task fields into HTML.
- **Fix:** Set the title and assignee with `textContent`. [Code](public/app.js#L182)
- **Verification:** Both fields keep literal brackets and ampersands. No extra formatting elements appear. [Test F09](tests/board.test.js#L72)

### F10 — Impossible deadlines

- **Problem:** The server accepted February 29 in a non-leap year.
- **Root cause:** `src/routes/tasks.js:32–34`. The check only verified the shape of a date.
- **Fix:** Round-trip the calendar date and reject anything that rolls over to a different day. [Code](src/routes/tasks.js#L68)
- **Verification:** The server rejects February 29, 2027 and accepts February 29, 2028. An empty deadline can be cleared. [Test F10](tests/api.test.js#L103)

### F11 — Wrong local day

- **Problem:** Yesterday’s unfinished task still looked current after midnight in India.
- **Root cause:** `public/app.js:45`. The code used the UTC day.
- **Fix:** Use local year, month and day for the comparison. [Code](public/app.js#L118)
- **Verification:** At 00:15 in Kolkata only the unfinished task due the day before is overdue. [Test F11](tests/board.test.js#L112)

### F12 — Late search results

- **Problem:** A slow search for “a” replaced the results for “alice”.
- **Root cause:** `public/app.js:109–119`. Every response could update the board regardless of request order.
- **Fix:** Number each load and accept the latest response only. [Code](public/app.js#L345)
- **Verification:** Return “alice” first and “a” last. Alice stays visible. [Test F12](tests/board.test.js#L97)

### F13 — Mobile overflow

- **Problem:** The three columns extended past the phone screen.
- **Root cause:** `public/style.css:35,51–54`. Each column stayed 340 px wide.
- **Fix:** Let columns shrink and stack them on narrow screens. [Code](public/style.css#L50)
- **Verification:** The CSS switches to one column on phones. Chromium showed no horizontal overflow from 320 to 1,440 px. [Test F13](tests/board.test.js#L137)

### F14 — Long assignee names

- **Problem:** A long name spilled outside the card.
- **Root cause:** `public/style.css:43`. The row could not wrap, and the name had no spaces.
- **Fix:** Wrap the row and allow breaks inside a long word. [Code](public/style.css#L62)
- **Verification:** A name of 40 unbroken letters fits the card at 320 px. [Test F14](tests/board.test.js#L219)

### F15 — Priority labels

- **Problem:** Low and normal priorities looked identical.
- **Root cause:** `public/app.js:51–57`. Only high priority had a visible marker.
- **Fix:** Print each priority directly on the card. [Code](public/app.js#L185)
- **Verification:** Low, normal and high all appear as text. [Test F15](tests/board.test.js#L230)

### F16 — Adding during a search

- **Problem:** An unrelated task appeared in Ravi’s search results.
- **Root cause:** `public/app.js:32–36`. The client appended every new task to the visible list.
- **Fix:** Refresh the active search after saving. [Code](public/app.js#L86)
- **Verification:** An unrelated task stays hidden until the search is cleared. [Test F16](tests/board.test.js#L158)

### F17 — Deleted card returning

- **Problem:** A late search brought back a deleted card.
- **Root cause:** `public/app.js:81–83,109–114`. Its results came from a snapshot taken before deletion.
- **Fix:** Start a fresh load after a change when a search is pending. [Code](public/app.js#L264)
- **Verification:** Finish the old search after deletion. The card stays absent. [Test F17](tests/board.test.js#L238)

### F18 — Pending action after refresh

- **Problem:** A refresh could leave a deleted card visible or hide a move.
- **Root cause:** `public/app.js:70–72,81–83`. The action used an old object after a refresh replaced it.
- **Fix:** Match the current row by ID when the reply arrives. [Code](public/app.js#L242)
- **Verification:** Refresh while a move or delete is pending. The task moves once or disappears. [Test F18](tests/board.test.js#L258)

### F19 — Double submission

- **Problem:** Two quick submissions created two copies.
- **Root cause:** `public/app.js:27–40`. The form remained active throughout the save.
- **Fix:** Lock submission until the request settles and unlock after errors too. [Code](public/app.js#L66)
- **Verification:** Two submissions during one slow save send a single request. A failed save allows retry. [Test F19](tests/board.test.js#L181)

### F20 — Lost draft

- **Problem:** A late reply cleared the next task being typed.
- **Root cause:** `public/app.js:34`. The success handler always reset the form.
- **Fix:** Compare current inputs with submitted values before clearing. [Code](public/app.js#L95)
- **Verification:** Type a new title and assignee during the first save. Both edits survive. [Test F20](tests/board.test.js#L278)

### F21 — Wrong field types

- **Problem:** Object names became `[object Object]` and a date could be stored as a list.
- **Root cause:** `src/routes/tasks.js:16–35`. Implicit conversion hid invalid types.
- **Fix:** Accept text or null for optional name and date fields, then validate the date. [Code](src/routes/tasks.js#L50)
- **Verification:** Both create and edit reject the wrong types with 400. The file stays unchanged. [Test F21](tests/api.test.js#L121)

### F22 — Interrupted file save

- **Problem:** An interrupted write left an unreadable board.
- **Root cause:** `src/db.js:20–22`. The original write replaced the live data directly.
- **Fix:** Write and sync a temporary file before renaming it over the old one. [Code](src/db.js#L90)
- **Verification:** Interrupt after 60 characters. The previous board opens unchanged with no temporary file left. [Test F22](tests/storage.test.js#L42)

### F23 — Empty edits

- **Problem:** An empty edit changed the last edit time.
- **Root cause:** `src/routes/tasks.js:74–82`. The route changed the timestamp even when no field changed.
- **Fix:** Reject empty and unknown-only edits. Skip timestamp changes for identical values. [Code](src/routes/tasks.js#L75)
- **Verification:** Empty edits return 400. A genuine move updates the timestamp. [Test F23](tests/api.test.js#L131)

### F24 — Overnight warnings

- **Problem:** An idle board kept yesterday’s warnings until reload.
- **Root cause:** `public/app.js:43–46,89–94`. Dates were checked only when drawing cards.
- **Fix:** Refresh deadline text at local midnight and when a tab becomes visible. [Code](public/app.js#L132)
- **Verification:** Advance a test clock across midnight without a reload. Completed tasks stay unmarked. [Test F24](tests/board.test.js#L293)

### F25 — Form contents in the URL

- **Problem:** Pressing Enter with the script unavailable put form fields in the address bar.
- **Root cause:** `public/index.html:21–35`. The form defaulted to GET before the handler was ready.
- **Fix:** Use POST as the fallback and keep inputs disabled until the handler is attached. [Code](public/index.html#L29)
- **Verification:** Without JavaScript the fields are inactive. Normal submission leaves the URL unchanged. [Test F25](tests/board.test.js#L313)

### F26 — Long notifications

- **Problem:** A notification with a long title ran off the phone screen.
- **Root cause:** `public/style.css:48–49`. The box had no width limit or word wrapping.
- **Fix:** Limit it to the available width and wrap long text. [Code](public/style.css#L79)
- **Verification:** A 120-letter title stays inside the notification at 320 px. [Test F26](tests/board.test.js#L321)

### F27 — Keyboard focus

- **Problem:** Deleting a focused card dropped focus on the page body.
- **Root cause:** `public/app.js:79–83,89–94`. Replacing the list removed the focused button.
- **Fix:** Return focus to a neighboring action or the empty column heading. [Code](public/app.js#L202)
- **Verification:** Delete first, middle and last cards by keyboard. Focus remains in the column. [Test F27](tests/board.test.js#L331)

### F28 — Failed search

- **Problem:** After searching for Mei, results for Ravi remained without explanation.
- **Root cause:** `public/app.js:116–119`. Only a temporary error identified the failure.
- **Fix:** Name the last successful search in a persistent message and offer Retry. [Code](public/app.js#L359)
- **Verification:** Force a failure and wait three seconds. The message stays until a successful retry. [Test F28](tests/board.test.js#L344)

### F29 — Malformed replies

- **Problem:** An unreadable response broke the next redraw.
- **Root cause:** `public/app.js:12–15,111–113`. The client substituted an empty object and assigned an undefined list.
- **Fix:** Validate the returned list and task fields before changing the board. [Code](public/app.js#L31)
- **Verification:** Invalid JSON, missing lists and malformed entries preserve the previous cards. A valid reply restores normal use. [Test F29](tests/board.test.js#L365)

### F30 — Resetting a custom board

- **Problem:** Reset changed the default board even when a different file was selected.
- **Root cause:** `package.json:9`. The reset script always copied into the same path.
- **Fix:** Use the server’s data path and replace only the selected board. [Code](package.json#L9)
- **Verification:** Run reset on two disposable files. The unselected file stays untouched. [Test F30](tests/storage.test.js#L70)

### F31 — Writes on a missing task

- **Problem:** An unsuccessful move or delete still replaced the data file.
- **Root cause:** `src/db.js:24–29`. The storage function saved after every callback.
- **Fix:** Write only if the list changed. [Code](src/db.js#L119)
- **Verification:** Both missing operations return 404. File identity and modification time stay unchanged. [Test F31](tests/api.test.js#L142)

### F32 — Split characters

- **Problem:** A long name could end with half an emoji.
- **Root cause:** `src/routes/tasks.js:23`. Slicing at 40 JavaScript string units could split a character.
- **Fix:** Reject overlong names and malformed pairs. Keep complete valid characters. [Code](src/routes/tasks.js#L51)
- **Verification:** 38 letters plus an emoji fit. Adding one letter returns 400 without truncation. [Test F32](tests/api.test.js#L152)

### F33 — Accent matching

- **Problem:** Two visually identical spellings of Café gave different results.
- **Root cause:** `src/routes/tasks.js:41–46`. The same accented letter can be encoded in two ways.
- **Fix:** Normalize both the search and the fields to Unicode NFC. [Code](src/routes/tasks.js#L19)
- **Verification:** Both representations find the same title and assignee. [Test F33](tests/api.test.js#L164)

### F34 — Accessible warnings

- **Problem:** The overdue state was missing from the text read aloud.
- **Root cause:** `public/app.js:56`. The deadline looked different only through styling.
- **Fix:** Include the word “Overdue” on late, unfinished tasks. [Code](public/app.js#L127)
- **Verification:** The label appears in Chromium’s accessibility tree. A completed task lacks the warning. [Test F34](tests/board.test.js#L384)

### F35 — Opposite moves

- **Problem:** Two quick arrows left the board and saved status out of sync.
- **Root cause:** `public/app.js:66–76`. Both actions used the same starting state and replies arrived out of order.
- **Fix:** Allow only one pending change per card. [Code](public/app.js#L219)
- **Verification:** Delay Back and attempt Forward. Only the first request is sent, and the saved column matches the screen. [Test F35](tests/board.test.js#L392)

### F36 — Startup read errors

- **Problem:** A temporary file error could replace 23 saved tasks with all 24 starter rows.
- **Root cause:** `src/db.js:7–13`. Startup treated every file access error as a missing file.
- **Fix:** Create a board only for a missing file. Stop on other errors. [Code](src/db.js#L22)
- **Verification:** Simulate a temporary read error. Startup stops and the file remains byte-for-byte unchanged. [Test F36](tests/storage.test.js#L94)

### F37 — Two first launches

- **Problem:** The slower launch could restore a task just deleted by the other.
- **Root cause:** `src/db.js:7–13`. Both first launches could copy the seed to the same path.
- **Fix:** Publish a complete seed file only if the target is still absent. [Code](src/db.js#L36)
- **Verification:** Delay one launch, delete a row, then resume it. The board still has 23 tasks. [Test F37](tests/storage.test.js#L109)

### F38 — Unusable data at startup

- **Problem:** A damaged board could pass the health check and fail on the first request.
- **Root cause:** `src/db.js:7–17`. Startup checked existence without validating the contents.
- **Fix:** Validate the task list and IDs before listening. Check the file again on health requests. [Code](src/db.js#L75)
- **Verification:** Truncated JSON, an object and invalid rows fail startup without changes. An empty array loads. [Test F38](tests/storage.test.js#L139)

### F39 — Retry after a lost reply

- **Problem:** A saved task appeared twice after its reply was lost and the user retried.
- **Root cause:** `src/routes/tasks.js:52–68`. A retry looked like a second creation.
- **Fix:** Send the same request ID when retrying an unchanged draft. Store it with the task and check inside the save queue. [Code](src/routes/tasks.js#L103)
- **Verification:** Drop a successful reply in Chromium and retry. One task remains. A separate submission still creates a new one. [Test F39](tests/api.test.js#L173)

### F40 — Already deleted elsewhere

- **Problem:** A second tab still displayed a deleted card after receiving 404.
- **Root cause:** `public/app.js:79–86`. The failure handler only showed a notification.
- **Fix:** Remove the missing ID from the local board on 404. [Code](public/app.js#L269)
- **Verification:** Delete in one tab and try again in the other. Both views remove the task. [Test F40](tests/board.test.js#L409)

### F41 — Stale moves

- **Problem:** A Back click in an older tab moved a completed task straight to To do.
- **Root cause:** `src/routes/tasks.js:72–82`. The server accepted the target column without checking what the user had seen.
- **Fix:** Compare the version sent by the browser with the stored one before editing or deleting. Refresh on conflict. [Code](src/routes/tasks.js#L28)
- **Verification:** Move to Done in another tab. An outdated request returns 412 and the saved task stays Done. [Test F41](tests/api.test.js#L189)

### F42 — Reassigned tasks in search

- **Problem:** A Ravi search showed a card now assigned to Omar.
- **Root cause:** `public/app.js:66–73`. The move response replaced the displayed task without rechecking the search.
- **Fix:** Check the updated card against the active filter and refresh the results. [Code](public/app.js#L244)
- **Verification:** Reassign the task and try to move it from the older view. It disappears from Ravi’s results. [Test F42](tests/board.test.js#L419)

### F43 — Spaces in copied text

- **Problem:** A title copied from a card could return no matches.
- **Root cause:** `src/routes/tasks.js:41–46`. The browser displayed one space while storage preserved several.
- **Fix:** Collapse runs of whitespace in the query and both searchable fields. [Code](src/routes/tasks.js#L19)
- **Verification:** One space, several spaces and a tab give the same matches. [Test F43](tests/api.test.js#L198)

### F44 — Clipped dates

- **Problem:** The date picker hid a digit on a wide screen.
- **Root cause:** `public/style.css:21,24–27`. The fixed form width gave the date and priority equal space.
- **Fix:** Widen the form, give the date more room and stack the controls on narrow phones. [Code](public/style.css#L36)
- **Verification:** Chromium showed 12/31/2027 in full at 320, 390 and 1,440 px, with and without focus. [Test F44](tests/board.test.js#L435)

### F45 — Date range mismatch

- **Problem:** The browser accepted year 10000 but the API rejected it.
- **Root cause:** `public/index.html:32`. The form had no year bounds. The server expected four digits.
- **Fix:** Set the date input range to years 0001 through 9999. [Code](public/index.html#L44)
- **Verification:** Both endpoints of the range and an empty date work. Year 10000 fails validation. [Test F45](tests/board.test.js#L447)

## 3. Testing Summary

We ran `npm test` with the same suite and dependencies against three copies. Tests used disposable boards. No sample tasks were changed in the seed.

| Build | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Original starter with the test harness | 0 | 45 | 0 |
| Previous TVA build | 23 | 22 | 0 |
| Updated TVA build | 45 | 0 | 0 |

An early crash can make several tests fail for the same reason. In a separate starter copy we corrected just the form selector, status comparison, request parser order and move route. F01, F03, F04 and F05 then passed and the other 41 checks still failed.

The suite includes 27 page and style checks, 12 API checks and 6 storage checks. The page tests use jsdom. We also ran Chromium separately to check real clicks, keyboard focus, date inputs, midnight in Kolkata, edits in two tabs and a lost save reply. We checked 13 window widths from 320 to 1,440 px. A separate run of 25 concurrent creates and 15 reads kept all 25 new IDs distinct.

## 4. Remaining Issues

- Run a single Node.js server per board. The edit queue coordinates requests within one process. Two independent servers can still overwrite each other’s edits.
- Another tab’s changes appear on reload, search or a conflicting action. There is no live synchronization. Direct API clients must send a version to request the same stale-edit protection as the browser.
- The browser keeps a retry ID for the current unchanged draft. Reloading the page loses that ID. The server retains its record only while the task exists.
- First launch requires a local filesystem that supports hard links. Damaged data stops startup so it can be recovered manually. Resetting discards the damaged copy.
- The browser checks used Chromium. Other browsers and assistive devices were not tested directly.

## 5. Approach and Learning

The empty board made it look as if the data was gone. The API returned all 24 tasks, so we checked where the browser stopped running. Once the form loaded, we could see the separate mistake in the column filter.

We learned to check both the screen and the saved file. A lost response, for example, made the form report failure even though the task already existed. Reusing the same request ID lets the server recognize a retry.

We used ChatGPT and Codex to review the supplied findings, trace the code, implement changes, run tests and prepare this report. The [README](README.md) lists the evidence type for each finding.
