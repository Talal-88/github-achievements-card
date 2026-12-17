# The issue finder

The finder lists open `good first issue` and `help wanted` issues in your languages that nobody has claimed yet. It uses GitHub's GraphQL API and public data only.

## Your languages

The finder adds up the bytes of each language across your own public repositories that are not forks, using the 100 you pushed to most recently. It searches your 3 largest languages. One request gets them all, and it cost 1 point, measured on 2026-12-17 with `npm run record-fixtures`.

Repositories you work on inside an organization are not counted, because they are not yours.
