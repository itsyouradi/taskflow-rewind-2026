# TaskFlow · RE:WIND 2026

I participated in the **RE:WIND 2026 college hackathon** with **Team TVA**. We took on [Track 02, the web development challenge](https://github.com/dhanushveerla/rewind-2026#ps-02--taskflow--web-development), to repair a shared task board.

**[Open the fixed board](https://itsyouradi.github.io/taskflow-rewind-2026/)** · [Try the broken original](https://itsyouradi.github.io/taskflow-rewind-2026/original/) · [Read our report](REPORT.md)

When we opened TaskFlow, all three columns showed zero tasks. The API returned 24. We traced the gap to a form ID mismatch that stopped the browser from loading the cards. Once the cards appeared, we could test how the board handled searches, edits and restarts.

Use the **Original** and **Fixed** tabs to compare the two versions. The [GitHub Pages demo](pages/) saves edits in your browser. **Reset demo** restores the 24 sample tasks. To share a board between users, [run the Node.js server](#run-locally).

The fixed app is at the repository root. The [original starter](original/) contains the unchanged files from the [organizers’ ZIP](https://github.com/dhanushveerla/rewind-2026/raw/refs/heads/main/02-taskflow-starter.zip). Compare the [original board code](original/public/app.js) with the [fixed board code](public/app.js).

## How we tested the board

We moved a card from **To do** through **In progress** to **Done**, then checked that it stayed there after a page refresh and a server restart. We also tried moving the same card in two tabs and retrying a save when the browser lost the reply.

Our final build passed **45 of 45 automated checks** on Node.js 24.

| Area | Checks | What we verified |
| --- | ---: | --- |
| Board | 27 | Loading cards, searching, moving tasks and using the board on small screens |
| API | 12 | Creating and editing tasks, validating input and handling retries |
| Storage | 6 | Keeping edits through restarts and interrupted writes |

## What I learned

When we simulated a lost reply, the browser showed an error even though the server had saved the task. That taught me to check both what the user saw and what the server stored, especially when a user might click Save again.

**Tools** · JavaScript, Node.js, Express, HTML, CSS, jsdom and the Node.js test runner

## About TaskFlow

TaskFlow is a small shared board with three columns. On the first run it loads 24 sample tasks, eight per column. You can add a task, move it, search by title or assignee, and delete it. The server saves changes to a local JSON file.

## Run locally

Use Node.js 18 or newer with npm. The verification run used Node.js 24. From the folder containing `package.json`, run

```sh
npm ci
npm test
npm start
```

Open [localhost on port 4102](http://localhost:4102). If another server is already using the port, stop it with Ctrl+C in its terminal or run `PORT=4103 npm start` on macOS or Linux and open [port 4103](http://localhost:4103).

**Reset deletes the current board’s edits.** Stop the app first and back up any tasks you want to keep. Run `npm run reset` to restore the starter data. If you use `DATA_FILE`, specify the same path for start and reset. The normal file is `data/tasks.json`. The project includes only the unchanged seed.

## What the counts mean

The [challenge brief](START_HERE.md) says the starter has **13 intentional bugs**. The wider review lists **45 findings**. These include multiple symptoms of the same cause, accessibility improvements and unusual conditions such as an interrupted write. Each row below has its own check. The organizers did not provide a list identifying the 13.

| Version tested with the same 45 checks | Passed | Failed |
| --- | ---: | ---: |
| Supplied starter | 0 | 45 |
| Earlier TVA build | 23 | 22 |
| This build | 45 | 0 |

The earlier build had 15 automated tests. We expanded the suite and aligned the numbers with the 45 findings. For instance, F19 checks two clicks during a single save. F39 checks what happens when a save succeeds but the browser never receives the reply. The first fix alone could not handle both situations.

## Try it in two minutes

1. Check that all three columns show eight cards on a fresh board.
2. Search for Ravi. Create a task with a different name and an unrelated title. Clear the search to see the new task.
3. Move it to In progress, refresh and check that it stayed there.
4. Open the same board in another tab. Move the task to Done there. In the old tab try to move it back. The page should report the conflict and show the saved state.
5. Try a phone-width window. Cards should stack, long names should wrap and overdue tasks should show the word “Overdue”.

## Findings and tests

The [project report](REPORT.md) gives the cause, code change and verification for each item. The IDs below link to the automated checks. The source keeps the old statements in comments near their replacements.

The evidence column describes how the original reviewer triggered each issue. **Direct** uses the starter as supplied. **Isolated** tests a part separately after bypassing other failures. **Simulated** controls timing, responses or file errors. The review includes 10 direct, 22 isolated and 13 simulated findings.

### Loading, saving and moving tasks

| Test | Finding | What changed | Evidence |
| --- | --- | --- | --- |
| [F01](tests/board.test.js#L40) | Blank board | Match the form ID so startup reaches the load call. | Direct |
| [F02](tests/board.test.js#L129) | Blocked clicks | Let pointer events pass through the layer. | Direct |
| [F03](tests/board.test.js#L60) | Repeated cards | Compare with `===` and leave the task unchanged. | Isolated |
| [F04](tests/api.test.js#L62) | Missing form data | Run the JSON parser before the task router. | Direct |
| [F05](tests/api.test.js#L72) | Wrong move address | Register PATCH at `/:id` inside the existing task router. | Direct |
| [F06](tests/board.test.js#L81) | Repeated actions | Register one click listener on the board outside the draw function. | Isolated |
| [F07](tests/api.test.js#L87) | Duplicate IDs | Choose one above the largest current ID while the save is queued. | Isolated |
| [F08](tests/storage.test.js#L8) | Lost edits | Queue the entire read, edit and save operation in one process. | Direct |
| [F09](tests/board.test.js#L72) | Task text interpreted as HTML | Set the title and assignee with `textContent`. | Isolated |
| [F10](tests/api.test.js#L103) | Impossible deadlines | Round-trip the calendar date and reject anything that rolls over to a different day. | Isolated |
| [F11](tests/board.test.js#L112) | Wrong local day | Use local year, month and day for the comparison. | Isolated |
| [F12](tests/board.test.js#L97) | Late search results | Number each load and accept the latest response only. | Isolated |
| [F13](tests/board.test.js#L137) | Mobile overflow | Let columns shrink and stack them on narrow screens. | Direct |

### Card details, search and edits

| Test | Finding | What changed | Evidence |
| --- | --- | --- | --- |
| [F14](tests/board.test.js#L219) | Long assignee names | Wrap the row and allow breaks inside a long word. | Isolated |
| [F15](tests/board.test.js#L230) | Priority labels | Print each priority directly on the card. | Isolated |
| [F16](tests/board.test.js#L158) | Adding during a search | Refresh the active search after saving. | Simulated |
| [F17](tests/board.test.js#L238) | Deleted card returning | Start a fresh load after a change when a search is pending. | Simulated |
| [F18](tests/board.test.js#L258) | Pending action after refresh | Match the current row by ID when the reply arrives. | Simulated |
| [F19](tests/board.test.js#L181) | Double submission | Lock submission until the request settles and unlock after errors too. | Simulated |
| [F20](tests/board.test.js#L278) | Lost draft | Compare current inputs with submitted values before clearing. | Simulated |
| [F21](tests/api.test.js#L121) | Wrong field types | Accept text or null for optional name and date fields, then validate the date. | Isolated |
| [F22](tests/storage.test.js#L42) | Interrupted file save | Write and sync a temporary file before renaming it over the old one. | Simulated |
| [F23](tests/api.test.js#L131) | Empty edits | Reject empty and unknown-only edits. Skip timestamp changes for identical values. | Isolated |

### Time, accessibility and error handling

| Test | Finding | What changed | Evidence |
| --- | --- | --- | --- |
| [F24](tests/board.test.js#L293) | Overnight warnings | Refresh deadline text at local midnight and when a tab becomes visible. | Isolated |
| [F25](tests/board.test.js#L313) | Form contents in the URL | Use POST as the fallback and keep inputs disabled until the handler is attached. | Direct |
| [F26](tests/board.test.js#L321) | Long notifications | Limit it to the available width and wrap long text. | Isolated |
| [F27](tests/board.test.js#L331) | Keyboard focus | Return focus to a neighboring action or the empty column heading. | Simulated |
| [F28](tests/board.test.js#L344) | Failed search | Name the last successful search in a persistent message and offer Retry. | Simulated |
| [F29](tests/board.test.js#L365) | Malformed replies | Validate the returned list and task fields before changing the board. | Simulated |
| [F30](tests/storage.test.js#L70) | Resetting a custom board | Use the server’s data path and replace only the selected board. | Direct |
| [F31](tests/api.test.js#L142) | Writes on a missing task | Write only if the list changed. | Isolated |
| [F32](tests/api.test.js#L152) | Split characters | Reject overlong names and malformed pairs. Keep complete valid characters. | Isolated |
| [F33](tests/api.test.js#L164) | Accent matching | Normalize both the search and the fields to Unicode NFC. | Isolated |
| [F34](tests/board.test.js#L384) | Accessible warnings | Include the word “Overdue” on late, unfinished tasks. | Isolated |

### Concurrent actions, recovery and date inputs

| Test | Finding | What changed | Evidence |
| --- | --- | --- | --- |
| [F35](tests/board.test.js#L392) | Opposite moves | Allow only one pending change per card. | Simulated |
| [F36](tests/storage.test.js#L94) | Startup read errors | Create a board only for a missing file. Stop on other errors. | Simulated |
| [F37](tests/storage.test.js#L109) | Two first launches | Publish a complete seed file only if the target is still absent. | Simulated |
| [F38](tests/storage.test.js#L139) | Unusable data at startup | Validate the task list and IDs before listening. Check the file again on health requests. | Direct |
| [F39](tests/api.test.js#L173) | Retry after a lost reply | Send the same request ID when retrying an unchanged draft. Store it with the task and check inside the save queue. | Simulated |
| [F40](tests/board.test.js#L409) | Already deleted elsewhere | Remove the missing ID from the local board on 404. | Isolated |
| [F41](tests/api.test.js#L189) | Stale moves | Compare the version sent by the browser with the stored one before editing or deleting. Refresh on conflict. | Isolated |
| [F42](tests/board.test.js#L419) | Reassigned tasks in search | Check the updated card against the active filter and refresh the results. | Isolated |
| [F43](tests/api.test.js#L198) | Spaces in copied text | Collapse runs of whitespace in the query and both searchable fields. | Isolated |
| [F44](tests/board.test.js#L435) | Clipped dates | Widen the form, give the date more room and stack the controls on narrow phones. | Direct |
| [F45](tests/board.test.js#L447) | Date range mismatch | Set the date input range to years 0001 through 9999. | Isolated |

## How the board works

- [Page](public/index.html), [browser logic](public/app.js) and [styles](public/style.css) handle the form, filters and cards.
- [Express server](server.js) parses JSON before passing requests to [task routes](src/routes/tasks.js). The routes validate input and handle create, search, move and delete.
- [Storage](src/db.js) queues edits and replaces the board only after the new file is complete. Run one server per board. Changes from another tab appear after a refresh, search or conflicting action.
- [Tests](tests/) use temporary data. They do not reset the board you are using.

For example, run just the lost-reply check with `node --test --test-name-pattern=F39 tests/api.test.js`. The browser reuses the same request ID when retrying an unchanged draft in that page. Reloading discards the browser’s retry ID.

See the [remaining limitations](REPORT.md#4-remaining-issues) before using a shared board. The original challenge brief and seed are unchanged.
