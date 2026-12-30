# GitHub: protect a repository

| File | Copy it to | What it does |
| --- | --- | --- |
| [workflows/secret-scan.yml](workflows/secret-scan.yml) | `.github/workflows/` | Fails when a password or key has been committed |
| [dependabot.yml](dependabot.yml) | `.github/` | Suggests updates to your actions each week |
| [protect-main.json](protect-main.json) | Import it, see below | Stops force pushes to the main branch and its deletion |

To import the rules, open your repository's **Settings**, then **Rules**,
**Rulesets**, **New ruleset**, **Import a ruleset**, and choose the file. On a
free GitHub account, rulesets work on public repositories only.

The rules make every change go through a pull request, but need no approvals, so
one person can still use them. In a team, raise
`required_approving_review_count` to 1.

## If a secret has been committed

1. **Cancel the secret first**, at the service that issued it, and make a new
   one. Treat it as stolen, even if you deleted the commit.
2. Check that service's logs for use you don't recognize.
3. Remove it from the files.

Also turn on two-factor login for your account, and secret scanning with push
protection under **Settings**, then **Advanced Security**.
