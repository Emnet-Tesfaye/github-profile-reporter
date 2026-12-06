# GitHub Profile Reporter

## About the Project

A Node.js console application that fetches public GitHub data for two developers and prints a short, readable report for each. It uses two public GitHub REST API endpoints (no token needed):

- `GET https://api.github.com/users/USERNAME` – profile information
- `GET https://api.github.com/users/USERNAME/repos?per_page=10&sort=updated` – up to ten recently updated public repositories

All repository totals describe only the repositories returned by that request (at most ten), not every repository the developer owns.

## Features

- Reports on two public GitHub users, each handled by its own `GitHubReporter` instance.
- Lists recently updated public repositories with language and star count.
- Summarizes total stars and the most-starred repository among those returned.
- Handles missing users (404), rate limits, and network errors with clear messages.
- Handles missing name, bio, and language, and zero returned repositories.
- Optional: usernames can be passed as command-line arguments.

## Technologies Used

- JavaScript
- Node.js 22 or later (built-in `fetch()`)
- GitHub REST API

## Week 2 Concepts Demonstrated

- **Promises** – `fetch()` and `response.json()` each return a promise. `getReport()` itself returns a promise because it is `async`.
- **async/await** – `getReport()` and `printReportFor()` use `await` so the code reads top to bottom while staying non-blocking.
- **Promise.all()** – inside `getReport()`, the profile and repository requests start together, and the method continues once both responses have arrived.
- **try/catch/finally** – `printReportFor()` is the calling boundary. `catch` turns each failure into a friendly message, and `finally` always prints `Report attempt finished.`
- **throw and response.ok** – `assertSuccessful()` checks `response.ok` on both responses before any data is used, and throws when it is `false`.
- **A custom error class** – `GitHubUserNotFoundError` is thrown on HTTP 404 and handled separately from other failures.
- **A class with two separate instances** – `reporter1` and `reporter2` are created from `GitHubReporter`, each with its own `this.username`.

### Alternative: consuming `getReport()` with `.then()`, `.catch()`, `.finally()`

```js
const reporter = new GitHubReporter("octocat");

reporter
  .getReport()
  .then((report) => {
    console.log(reporter.formatReport(report));
  })
  .catch((error) => {
    console.log(`Failed: ${error.message}`);
  })
  .finally(() => {
    console.log("Report attempt finished.");
  });
```

The actual program uses `async/await` with `try/catch/finally` instead.

### Asynchronous execution

**Why can the program print a starting message before a `fetch()` result arrives?**
`fetch()` hands the network work to the runtime and immediately returns a pending promise. JavaScript keeps running the next lines (such as the "Starting..." message) on its single thread. When the response arrives, the promise settles and the code after `await` resumes.

**Why does waiting not need a blocking loop?**
The event loop lets Node.js run other code while the network request is in progress, and it resumes our function when the promise settles. A loop that spins until the data arrives would freeze the program and waste CPU.

### Callbacks and promises

**Callbacks in this program:** `map()` turns each API repository into a smaller object, and `reduce()` adds up the stars. `forEach()` in `formatReport()` builds each repository line, and `Math.max(...map())` aligns the names.

**How they differ from an asynchronous callback:** The callbacks passed to `map`, `reduce`, and `forEach` are *synchronous*. They run immediately, one item at a time, and the array method finishes before the next line runs. An asynchronous callback (such as the function passed to `.then()` or `setTimeout`) is scheduled to run *later*, after the current code finishes and an event completes.

**Promise states in the request flow:**

- **Pending** – right after `fetch(...)` is called, before GitHub has responded.
- **Fulfilled** – GitHub responded (even with a 404), so `fetch()` resolves with a `Response`. `await response.json()` also fulfills when the body is parsed.
- **Rejected** – the request could not complete (for example, no internet), so `fetch()` rejects with a `TypeError` and `catch` runs.

### Why `Promise.all()` keeps a stable order

`Promise.all()` returns results in the same order as the promises in the input array, not in the order they finish. Even if the repositories request finishes before the profile request, `[profileResponse, reposResponse]` still has the profile response first.

### 404 vs rate limit vs network failure

- **404 response** – the request reached GitHub and completed, but that username does not exist. `fetch()` resolves, `response.ok` is `false`, and the program throws `GitHubUserNotFoundError`.
- **Rate-limit response** – the request also completed, but GitHub refused it. The status is 403 or 429 and `x-ratelimit-remaining` is `0`. The program shows a message and does not retry.
- **Network failure** – the request never completed, so `fetch()` rejects with a `TypeError` and there is no response to inspect.

### Class instance vs API response object

A class instance (`reporter1`) is created with `new GitHubReporter(...)`. It has the class's methods (`getReport`, `formatReport`) and its own `this.username`. An API response or report object is an ordinary JavaScript object (plain data from `JSON.parse` or an object literal). It has no class methods and is not an instance of `GitHubReporter`.

## Questions

1. **Why can the profile and repository requests run in parallel?**
   Neither endpoint needs data from the other. Both only need the username, so starting them together with `Promise.all()` avoids waiting for one before starting the other.

2. **Why do you await `response.json()` after awaiting `fetch()`?**
   `await fetch()` resolves once the response headers arrive. Reading and parsing the body is a separate asynchronous step, and `response.json()` returns its own promise.

3. **How does an HTTP 404 differ from a rejected `fetch()` request?**
   A 404 is a completed request with an unsuccessful status, so `fetch()` fulfills and we must check `response.ok`. A rejected `fetch()` means the request could not complete at all, such as with no connection.

4. **What does `this.username` refer to for each reporter instance?**
   It is the username passed to that instance's constructor. `reporter1.username` is the first user and `reporter2.username` is the second, so the two reporters never interfere with each other.

5. **Which callbacks appear in your program, and when do they run?**
   The `map()`, `reduce()`, and `forEach()` callbacks run synchronously, immediately, once per item while `getReport()` or `formatReport()` executes. The code after each `await` is effectively a continuation that runs later, when the awaited promise settles.

## How to Run

1. Install Node.js 22 or later and connect to the internet.
2. Clone or download this repository.
3. Run: `node main.js`
4. To change the usernames, edit the `defaultUsernames` array near the bottom of `main.js` (inside `main()`), for example `["octocat", "torvalds"]`. Alternatively, pass two usernames: `node main.js octocat torvalds`.

## Sample Output

Successful run (values are illustrative; the real output uses live GitHub data):

```
Starting GitHub Profile Reporter...

============================================
         GITHUB PROFILE REPORTER
============================================

Username: octocat
Name: The Octocat
Bio: No bio provided
Followers: 25542
Public repositories on GitHub: 8
Repositories shown: 8

RECENTLY UPDATED REPOSITORIES
--------------------------------------------

1. Hello-World        | No language listed | 4095 stars
2. Spoon-Knife        | HTML | 14263 stars
3. linguist           | Ruby | 788 stars
4. octocat.github.io  | CSS | 1223 stars
5. git-consortium     | No language listed | 639 stars
6. boysenberry-repo-1 | No language listed | 497 stars
7. hello-worId        | No language listed | 850 stars
8. test-repo1         | No language listed | 514 stars

--------------------------------------------

Total stars in shown repositories: 22869
Most starred shown repository: Spoon-Knife

Report attempt finished.

============================================
         GITHUB PROFILE REPORTER
============================================

Username: torvalds
Name: Linus Torvalds
Bio: No bio provided
Followers: 334071
Public repositories on GitHub: 13
Repositories shown: 10

RECENTLY UPDATED REPOSITORIES
--------------------------------------------

1. linux            | C | 257275 stars
2. uemacs           | C | 2213 stars
3. makera-pcb       | No language listed | 64 stars
4. GuitarPedal      | C | 2539 stars
5. HunspellColorize | C | 405 stars
6. AudioNoise       | C | 4539 stars
7. 1590A            | OpenSCAD | 588 stars
8. pesconvert       | C | 597 stars
9. test-tlb         | C | 1096 stars
10. libgit2          | C | 405 stars

--------------------------------------------
Total stars in shown repositories: 269721
Most starred shown repository: linux

Report attempt finished.
```

Missing-user result:

```
GitHub user not found: made-up-user-123456

Report attempt finished.
```

## Author

Emnet Tesfaye

## Project Context

BeXpert — Week 2 Asynchronous JavaScript Fundamentals