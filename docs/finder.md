# The issue finder

The finder lists open `good first issue` and `help wanted` issues in your languages that nobody has claimed yet. It uses GitHub's GraphQL API and public data only.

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

It reads the latest 20 comments and mentions of each issue. A claim is a phrase such as "I'd like to work on this", "Can I take this?", "Please assign this to me", "I'm on it" or `/assign`. The full list is in [`src/finder/claims.ts`](../src/finder/claims.ts), and the time limits are in [`src/finder/filters.ts`](../src/finder/filters.ts).

The phrases lean toward finding a claim. A comment that only asks "Is anyone working on this?" counts too, so an issue that may be free can be left out. The other way round, the finder would suggest issues someone is already doing, which wastes more of a newcomer's time.
