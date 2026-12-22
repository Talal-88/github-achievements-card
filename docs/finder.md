# The issue finder

The finder lists open `good first issue` and `help wanted` issues in your languages that nobody has claimed yet. It uses GitHub's GraphQL API and public data only.

## The page

```text
https://github-achievements-card.vercel.app/u/octocat
```

The page lists up to 30 free issues for a user, with each repository's grade in words and in color. A form changes the languages and can include repositories that are unlikely to merge. It takes the same `lang` and `all` options as the API, runs no scripts, and works in light and dark mode. Errors get a page with the same status codes as the API.

## The API

```text
https://github-achievements-card.vercel.app/api/issues?user=octocat
```

| Option  | Values                                                         | Default              |
| ------- | -------------------------------------------------------------- | -------------------- |
| `user`  | a GitHub username                                              | required             |
| `lang`  | up to 3 languages separated by commas, such as `lang=Go,Rust`  | your top 3 languages |
| `limit` | 1 to 30                                                        | 10                   |
| `all`   | `true` to also list issues from repositories graded `unlikely` | `false`              |

It answers with JSON. Each issue has its repository's grade, which [scoring.md](scoring.md) explains. Issues from the best graded repositories come first, and within a grade the most recently updated:

```json
{
  "user": "octocat",
  "languages": ["TypeScript", "Python"],
  "issues": [
    {
      "repo": "owner/name",
      "number": 42,
      "title": "Add a test for the parser",
      "url": "https://github.com/owner/name/issues/42",
      "labels": ["good first issue"],
      "updatedAt": "2026-12-16T09:30:00Z",
      "score": {
        "grade": "good",
        "sample": 11,
        "replyRate": 1,
        "medianReplyHours": 10,
        "mergeRate": 0.64
      }
    }
  ],
  "hidden": 2
}
```

`hidden` says how many issues were left out because their repository is graded `unlikely`. Ask with `all=true` to see them at the end of the list.

Grading costs requests, so the finder grades at most 10 repositories in an answer: the ones with the most recently updated free issues. It lists only issues from those, so an answer can have fewer issues than `limit`.

An error has a code and a message:

| Status | Code               | When                                                                                     |
| ------ | ------------------ | ---------------------------------------------------------------------------------------- |
| 400    | `invalid_username` | `user` is missing or is not a GitHub username                                            |
| 400    | `invalid_language` | `lang` names more than 3 languages, or a name with other signs                           |
| 400    | `invalid_limit`    | `limit` is not a whole number from 1 to 30                                               |
| 400    | `invalid_all`      | `all` is not `true` or `false`                                                           |
| 404    | `user_not_found`   | no GitHub user has that name                                                             |
| 429    | `rate_limited`     | GitHub's rate limit was reached. `Retry-After` says when to try again, when GitHub said. |
| 502    | `upstream_error`   | GitHub could not be reached                                                              |

A list stays fresh on Vercel's CDN for 1 hour, and for 3 hours after that the CDN still serves it while it gets a new one. Browsers check again every time, because issues get claimed quickly. Each uncached answer takes up to four requests to GitHub: one for your languages, which also checks that you exist, one for the searches, and one or two for the grades.

## Your languages

The finder adds up the bytes of each language across your own public repositories that are not forks, using the 100 you pushed to most recently. It searches your 3 largest languages. One request gets them all, and it cost 1 point, measured on 2026-12-17 with `npm run record-fixtures`.

Repositories you work on inside an organization are not counted, because they are not yours.

## The search

For each language, the finder searches:

```text
is:issue is:open label:"good first issue","help wanted" language:"<language>"
no:assignee -linked:pr archived:false -user:<you> sort:updated-desc
```

That is open issues with either label, that nobody is assigned to and no pull request is linked to, in repositories that are not archived and are not yours. It reads the 20 most recently updated issues for each language, and lists an issue found in two languages once. The searches for all languages go in one request, together with what the checks below need. It cost 2 points for two languages, measured on 2026-12-17 with `npm run record-fixtures`.

Language names can only use letters, digits, spaces and the signs `+ # . ' -`, so a name cannot change the search.

## Is it still free?

The search can't see everything, and its index can lag behind, so the finder checks each issue it finds and leaves it out when:

| Check        | Leaves out an issue when                                                                     |
| ------------ | -------------------------------------------------------------------------------------------- |
| Assigned     | someone is assigned to it                                                                    |
| Pull request | an open pull request will close it, or an open pull request mentioned it in the last 30 days |
| Archived     | its repository is archived                                                                   |
| Inactive     | its repository had no push in the last 90 days                                               |
| Claimed      | a comment from the last 14 days claims it                                                    |

It reads the latest 20 comments and mentions of each issue. A claim is a phrase such as "I'd like to work on this", "Can I take this?", "Please assign this to me", "I'm on it", `/assign`, or a contributor program's note that someone "has applied to work on this issue". The full list is in [`src/finder/claims.ts`](../src/finder/claims.ts), and the time limits are in [`src/finder/filters.ts`](../src/finder/filters.ts).

The phrases lean toward finding a claim. A comment that only asks "Is anyone working on this?" counts too, so an issue that may be free can be left out. The other way round, the finder would suggest issues someone is already doing, which wastes more of a newcomer's time.
