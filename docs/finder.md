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

That is open issues with either label, that nobody is assigned to and no pull request is linked to, in repositories that are not archived and are not yours. It reads the 20 most recently updated issues for each language, and lists an issue found in two languages once. The searches for all languages go in one request, which cost 1 point for two languages, measured on 2026-12-17.

Language names can only use letters, digits, spaces and the signs `+ # . ' -`, so a name cannot change the search.
