"use strict";

// ---------------------------------------------------------------------------
// GitHub Profile Reporter
// Console app: fetches two developers' public GitHub data and prints a report.
// Requires Node.js 22+ (built-in fetch). No external packages.
// ---------------------------------------------------------------------------

const API_BASE = "https://api.github.com";
const REQUEST_OPTIONS = {
  headers: {
    "User-Agent": "github-profile-reporter",
    Accept: "application/vnd.github+json",
  },
};

const RATE_LIMIT_MESSAGE = "GitHub rate limit reached. Try again later.";
const NETWORK_MESSAGE = "Could not reach GitHub. Check your connection.";

// Custom error for a missing GitHub user (HTTP 404).
class GitHubUserNotFoundError extends Error {
  constructor(username) {
    super(`GitHub user not found: ${username}`);
    this.name = "GitHubUserNotFoundError";
    this.username = username;
  }
}

// Checks one HTTP response BEFORE its body is used.
// fetch() only rejects on network failure, so HTTP errors must be checked here.
function assertSuccessful(response, username) {
  if (response.ok) {
    return;
  }

  if (response.status === 404) {
    throw new GitHubUserNotFoundError(username);
  }

  const rateLimitRemaining = response.headers.get("x-ratelimit-remaining");
  const isRateLimited =
    (response.status === 403 || response.status === 429) &&
    rateLimitRemaining === "0";

  if (isRateLimited) {
    const error = new Error(RATE_LIMIT_MESSAGE);
    error.name = "RateLimitError";
    throw error;
  }

  throw new Error(`GitHub responded with HTTP ${response.status}`);
}

class GitHubReporter {
  constructor(username) {
    this.username = username;
  }

  // Fetches profile + repositories in parallel and returns a plain report object.
  async getReport() {
    const encodedName = encodeURIComponent(this.username);
    const profileUrl = `${API_BASE}/users/${encodedName}`;
    const reposUrl = `${API_BASE}/users/${encodedName}/repos?per_page=10&sort=updated`;

    // Neither request needs the other's result, so start both at once.
    // Promise.all keeps results in the same order as the array below.
    const [profileResponse, reposResponse] = await Promise.all([
      fetch(profileUrl, REQUEST_OPTIONS),
      fetch(reposUrl, REQUEST_OPTIONS),
    ]);

    assertSuccessful(profileResponse, this.username);
    assertSuccessful(reposResponse, this.username);

    const profile = await profileResponse.json();
    const repos = await reposResponse.json();

    // map() with a (synchronous) callback reshapes each API repo object.
    const repositories = repos.map((repo) => ({
      name: repo.name,
      language: repo.language || "No language listed",
      stars: repo.stargazers_count,
    }));

    // reduce() with a callback adds up stars across the returned repos only.
    const totalStars = repositories.reduce((sum, repo) => sum + repo.stars, 0);

    let mostStarred = "None";
    if (repositories.length > 0) {
      mostStarred = repositories.reduce((best, repo) =>
        repo.stars > best.stars ? repo : best
      ).name;
    }

    return {
      login: profile.login,
      name: profile.name || profile.login,
      bio: profile.bio || "No bio provided",
      followers: profile.followers,
      publicRepos: profile.public_repos,
      repositoryCount: repositories.length,
      repositories,
      totalStars,
      mostStarred,
    };
  }

  // Turns a report object into console text. Returns it; does not print.
  formatReport(report) {
    const line = "=".repeat(44);
    const divider = "-".repeat(44);
    const lines = [
      line,
      "         GITHUB PROFILE REPORTER",
      line,
      "",
      `Username: ${report.login}`,
      `Name: ${report.name}`,
      `Bio: ${report.bio}`,
      `Followers: ${report.followers}`,
      `Public repositories on GitHub: ${report.publicRepos}`,
      `Repositories shown: ${report.repositoryCount}`,
      "",
      "RECENTLY UPDATED REPOSITORIES",
      divider,
      "",
    ];

    if (report.repositories.length === 0) {
      lines.push("No repositories returned.");
    } else {
      const nameWidth = Math.max(...report.repositories.map((r) => r.name.length));
      report.repositories.forEach((repo, index) => {
        const label = repo.stars === 1 ? "star" : "stars";
        lines.push(
          `${index + 1}. ${repo.name.padEnd(nameWidth)} | ${repo.language} | ${repo.stars} ${label}`
        );
      });
    }

    lines.push(
      "",
      divider,
      "",
      `Total stars in shown repositories: ${report.totalStars}`,
      `Most starred shown repository: ${report.mostStarred}`
    );

    return lines.join("\n");
  }
}

// Calling boundary: one report attempt for one reporter.
async function printReportFor(reporter) {
  try {
    const report = await reporter.getReport();
    console.log(reporter.formatReport(report));
  } catch (error) {
    if (error instanceof GitHubUserNotFoundError) {
      console.log(error.message);
    } else if (error.name === "RateLimitError") {
      console.log(RATE_LIMIT_MESSAGE);
    } else if (error instanceof TypeError) {
      // fetch() rejects with a TypeError when the request cannot reach GitHub.
      console.log(NETWORK_MESSAGE);
    } else {
      console.log(`Something went wrong: ${error.message}`);
    }
  } finally {
    console.log("\nReport attempt finished.\n");
  }
}

async function main() {
  // Change these two usernames, or pass them: node main.js user1 user2
  const defaultUsernames = ["octocat", "torvalds"];
  const [first, second] =
    process.argv.length >= 4 ? process.argv.slice(2, 4) : defaultUsernames;

  console.log("Starting GitHub Profile Reporter...\n");

  // Two separate instances, each with its own this.username.
  const reporter1 = new GitHubReporter(first);
  const reporter2 = new GitHubReporter(second);

  // One after another so reports print in order.
  for (const reporter of [reporter1, reporter2]) {
    await printReportFor(reporter);
  }
}

main();