# TaskFlow · RE:WIND 2026

I participated in the **RE:WIND 2026 college hackathon** with **Team TVA**. We took on [Track 02, the web development challenge](https://github.com/dhanushveerla/rewind-2026#ps-02--taskflow--web-development), to repair a shared task board.

When we opened TaskFlow, all three columns showed zero tasks. The API returned 24. Where did the cards disappear between the server and the screen?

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
