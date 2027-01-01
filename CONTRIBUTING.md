# Working on 961 Auto Parts

Start a short-lived branch from the latest `main`. Open one pull request per independently testable change. Describe how a driver or operator can reproduce the problem and verify the result. Keep unrelated dependency updates in separate reviews.

## Local checks

Use Node.js 22 or newer. From the repository root, run:

```sh
npm ci --ignore-scripts
npm run verify
```

The verification command runs ESLint, Prettier, TypeScript over JavaScript, unit tests and HTTP boundary tests. It needs no database or service credentials.

- Keep business rules in `packages/domain/src`. After editing shared rules run `npm run share` and include the matching browser copies. The suite checks that they agree.
- The strict project in `jsconfig.json` covers every domain module and selected API and browser boundaries. The broader `jsconfig.app.json` checks application JS, the API, the vehicle catalogue and the browser copies. It allows implicit parameter types, nullable values and untyped catch variables while modules move into strict checking. Add types at input boundaries and test rejected values at runtime.
- Check both English and Lebanese Arabic, keyboard interaction and narrow screens when changing a view. Use synthetic records and remove local paths, identifiers, contact data and credentials from screenshots.
- Apply immutable database migrations in a **disposable** PostgreSQL 16 database. Run integration tests against that database alone. The [CI workflow](.github/workflows/checks.yml) documents the role grants, reset boundaries and test commands. The Docker deployment tests require a clean isolated runner.

## Review and recovery

Keep the branch current with `main` and resolve review conversations. Check both the aggregate workflow and security results on the exact commit being merged. Read the [release checklist](docs/RELEASE.md) before changing a running installation. Keep environment files, backups, private photos and customer records out of Git.
