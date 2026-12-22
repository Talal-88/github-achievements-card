# The responsiveness score

A free issue is only worth your time if the project will look at your pull request. So the finder grades each issue's repository by how it answered recent pull requests from people outside the project.

## The sample

For each repository, the app searches:

```text
repo:<owner>/<name> is:pr created:<a week ago> sort:created-desc
```

It reads the 30 most recent pull requests that are at least a week old. Newer ones haven't had a fair chance of a reply yet. From those, it keeps the ones opened by people outside the project, which GitHub marks as `CONTRIBUTOR`, `FIRST_TIME_CONTRIBUTOR`, `FIRST_TIMER` or `NONE`. Pull requests from bots are left out.

For each of those, the first reply is the earliest of:

- a comment or review by someone GitHub marks as `OWNER`, `MEMBER` or `COLLABORATOR`, and not a bot,
- the merge.

It reads the first 10 comments and the first 5 reviews of each pull request. A repository that answers only after many bot comments can look slower than it is.

One request reads up to 5 repositories. In a trial on 2026-12-22, 10 repositories in one request went past GitHub's resource limits, while 5 cost 3 points and took about 4 seconds. The recorded fixture for 2 repositories cost 1 point.
