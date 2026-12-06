// GitHub Profile Reporter - Week 2 project (Node.js 22+, built-in fetch)

const API = "https://api.github.com";
const options = { headers: { "User-Agent": "github-profile-reporter" } };

class GitHubUserNotFoundError extends Error {
  constructor(username) {
    super(`GitHub user not found: ${username}`);
    this.name = "GitHubUserNotFoundError";
  }
}

// fetch() doesn't reject on 404 etc, so we check every response ourselves
function assertSuccessful(response, username) {
  if (response.ok) {
    return;
  }

  if (response.status === 404) {
    throw new GitHubUserNotFoundError(username);
  }

  const remaining = response.headers.get("x-ratelimit-remaining");
  if ((response.status === 403 || response.status === 429) && remaining === "0") {
    throw new Error("RATE_LIMIT");
  }

  throw new Error(`GitHub returned status ${response.status}`);
}

class GitHubReporter {
  constructor(username) {
    this.username = username;
  }

  async getReport() {
    const profileUrl = `${API}/users/${this.username}`;
    const reposUrl = `${API}/users/${this.username}/repos?per_page=10&sort=updated`;

    // the two requests don't depend on each other, so start both together
    const [profileRes, reposRes] = await Promise.all([
      fetch(profileUrl, options),
      fetch(reposUrl, options),
    ]);

    assertSuccessful(profileRes, this.username);
    assertSuccessful(reposRes, this.username);

    const profile = await profileRes.json();
    const repos = await reposRes.json();

    const repositories = repos.map((repo) => {
      return {
        name: repo.name,
        language: repo.language || "No language listed",
        stars: repo.stargazers_count,
      };
    });

    const totalStars = repositories.reduce((total, repo) => total + repo.stars, 0);

    let mostStarred = "None";
    let highest = -1;
    repositories.forEach((repo) => {
      if (repo.stars > highest) {
        highest = repo.stars;
        mostStarred = repo.name;
      }
    });

    return {
      login: profile.login,
      name: profile.name || profile.login,
      bio: profile.bio || "No bio provided",
      followers: profile.followers,
      publicRepos: profile.public_repos,
      repositoryCount: repositories.length,
      repositories: repositories,
      totalStars: totalStars,
      mostStarred: mostStarred,
    };
  }

  formatReport(report) {
    const lines = [];

    lines.push("============================================");
    lines.push("         GITHUB PROFILE REPORTER");
    lines.push("============================================");
    lines.push("");
    lines.push(`Username: ${report.login}`);
    lines.push(`Name: ${report.name}`);
    lines.push(`Bio: ${report.bio}`);
    lines.push(`Followers: ${report.followers}`);
    lines.push(`Public repositories on GitHub: ${report.publicRepos}`);
    lines.push(`Repositories shown: ${report.repositoryCount}`);
    lines.push("");
    lines.push("RECENTLY UPDATED REPOSITORIES");
    lines.push("--------------------------------------------");
    lines.push("");

    if (report.repositories.length === 0) {
      lines.push("No repositories returned.");
    } else {
      report.repositories.forEach((repo, index) => {
        lines.push(`${index + 1}. ${repo.name} | ${repo.language} | ${repo.stars} stars`);
      });
    }

    lines.push("");
    lines.push("--------------------------------------------");
    lines.push("");
    lines.push(`Total stars in shown repositories: ${report.totalStars}`);
    lines.push(`Most starred shown repository: ${report.mostStarred}`);

    return lines.join("\n");
  }
}

async function printReportFor(reporter) {
  try {
    const report = await reporter.getReport();
    console.log(reporter.formatReport(report));
  } catch (error) {
    if (error instanceof GitHubUserNotFoundError) {
      console.log(error.message);
    } else if (error.message === "RATE_LIMIT") {
      console.log("GitHub rate limit reached. Try again later.");
    } else if (error instanceof TypeError) {
      // fetch throws a TypeError when it can't reach GitHub at all
      console.log("Could not reach GitHub. Check your connection.");
    } else {
      console.log(`Something went wrong: ${error.message}`);
    }
  } finally {
    console.log("\nReport attempt finished.\n");
  }
}

async function main() {
  // change the two usernames here (or run: node main.js user1 user2)
  const defaultUsernames = ["octocat", "torvalds"];
  let usernames = defaultUsernames;
  if (process.argv.length >= 4) {
    usernames = [process.argv[2], process.argv[3]];
  }

  console.log("Starting GitHub Profile Reporter...\n");

  const reporter1 = new GitHubReporter(usernames[0]);
  const reporter2 = new GitHubReporter(usernames[1]);

  await printReportFor(reporter1);
  await printReportFor(reporter2);
}

main();