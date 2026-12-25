# AGENTS.md

This file provides guidance to coding agents working in this repository.

## What this is

A single-file WordPress plugin (`change-from-address.php`) that overrides `wp_mail_from` and `wp_mail_from_name` so site emails use a configured sender name and address. Settings are registered into the core **Settings → General** screen — there is no custom admin page.

All identifiers are prefixed `cefko_` (introduced in version 2, when the plugin was renamed from “Change Email From”). Two options drive everything: `cefko_email_from_name` and `cefko_email_from_address`.

The address input and its label must use the option name, `cefko_email_from_address`. The similar `cefko_from_email_address` is only the settings field ID; mixing them up kept the address from saving until version 4.

## Commands

Install dev dependencies (PHPCS, WPCS and the PHPUnit polyfills):

```bash
composer install
```

Run coding-standards check (matches CI). There is no ruleset file, so `composer lint` and `composer lint:fix` fail without these arguments:

```bash
vendor/bin/phpcs --standard=WordPress --extensions=php --ignore="node_modules,vendor" .
```

Auto-fix what's fixable:

```bash
vendor/bin/phpcbf --standard=WordPress --extensions=php --ignore="node_modules,vendor" .
```

Run the PHPUnit tests in `tests/` (needs Docker, Node from `.nvmrc`, and the `composer install` above):

```bash
npm ci
npm run start:tests
npm run test-php
npm run test-php-multisite
```

`npm run test-php-coverage` runs both, opens the plugin file without WordPress, and fails unless together they cover every line of `change-from-address.php`; `phpunit-coverage.yml` does the same on pull requests. It needs the environment started with Xdebug: `npm run start:tests -- --xdebug=coverage`.

`npm run start` boots a separate development site from `.wp-env.json` with the plugin active, at `http://127.0.0.1:8888`. Keep that address: WordPress can’t send mail from its default sender on `localhost`. There is no build step and no JS/CSS.

Run the Playwright tests in `tests/e2e/` against that development site:

```bash
npm run start
npm run test-e2e
```

The first run downloads the browsers. The tests reset the two options on that site. Each feature has a test there; add one with every new feature. For sent mail, they read the sender from WordPress’ mailer after a real `wp_mail()` call. Don’t capture mail with the `pre_wp_mail` filter: WordPress returns from it before it applies the sender filters.

`.wordpress-org/blueprints/blueprint.json` configures the WordPress.org live preview: it logs in and opens the settings section, but doesn’t install the plugin itself.

## Release flow

The WordPress.org plugin directory is the deployment target — there is no staging/prod app. Two automated paths:

- **Push to `trunk`** that changes `README.md` or `.wordpress-org/` → `.github/workflows/push-asset-readme-update.yml` syncs `Tested up to:` and the `.wordpress-org/` assets to SVN via `10up/action-wordpress-plugin-asset-update`. Other `README.md` changes and code are NOT shipped by this workflow; they go out with the next release.
- **Push a git tag** → `.github/workflows/deploy.yml` ships a full release to SVN via `10up/action-wordpress-plugin-deploy`. To cut a release: bump `Version:` in `change-from-address.php`, bump `Stable tag:` and add a Changelog entry in `README.md`, merge to trunk, then tag (the tag name is the version, e.g. `4`). Tag right after merging: nothing is synced while `Stable tag` names a version that isn’t on WordPress.org yet.

`Stable tag` in `README.md` is the source of truth WordPress.org reads — keep it in sync with the plugin header `Version`.

## "Tested up to" automation

`.github/workflows/update-tested-up-to.yml` runs weekly (Fri 01:00 UTC) and on `workflow_dispatch`. If `api.wordpress.org` reports a newer WordPress version, it runs the PHPUnit tests (single site and multisite) and the Playwright tests against it, bumps `Tested up to:` in `README.md`, opens a PR, merges it (with `--admin` when branch protection blocks it), then waits for the merge to land. The merge starts `push-asset-readme-update.yml`, which sends the new value to WordPress.org. That only works because the merge uses `WORKFLOW_PAT`: merges with the default token don’t start other workflows.

## Conventions

- WordPress Coding Standards (enforced by `wpcs.yml` on every push).
- Follow the existing comment style: `/** */` docblocks on every function with aligned `@param`/`@return`.
- The `cefko_` prefix is load-bearing — option names and filter callback names are public API for users with existing installs. Don't rename without a migration story.
- `.gitattributes` controls what ships to WordPress.org via `export-ignore` — anything new that shouldn't be in user installs (tests, tooling, CI) needs an entry there. Don’t add a `.distignore`: the deploy action would use it instead.
- `trunk` requires both `phpunit.yml` checks and the one in `playwright.yml`. Don’t add `paths:` filters under `pull_request` in either file: a required check that never reports blocks the PR.
- Actions in `.github/workflows/` are pinned to a full commit, with the version in a comment; Dependabot updates both. A tag can be moved to other code, and some of these steps see the WordPress.org password.

## PHP versions

The minimum is 7.4. `Requires PHP:` in `README.md` is the contract with users, so raise it deliberately and update these with it:

- `composer.json` — `require.php` and `config.platform.php`
- `.github/workflows/wpcs.yml` — the version CI lints with
- `.github/workflows/phpunit.yml` — the lowest version in the matrix (7.4 and 8.4). The required checks on `trunk` are named after these versions, so branch protection has to change too.

The wp-env configs (8.3) and the Playground blueprint (8.2) only pick a runtime.
