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

`npm run start` boots a separate development site from `.wp-env.json` with the plugin active. There is no build step and no JS/CSS.

`.wordpress-org/blueprints/blueprint.json` configures the WordPress.org live preview: it logs in and opens the settings section, but doesn’t install the plugin itself.

## Release flow

The WordPress.org plugin directory is the deployment target — there is no staging/prod app. Two automated paths:

- **Push to `trunk`** → `.github/workflows/push-asset-readme-update.yml` syncs `README.md` and `.wordpress-org/` assets to SVN via `10up/action-wordpress-plugin-asset-update`. Code changes are NOT shipped by this workflow.
- **Push a git tag** → `.github/workflows/deploy.yml` ships a full release to SVN via `10up/action-wordpress-plugin-deploy`. To cut a release: bump `Version:` in `change-from-address.php`, bump `Stable tag:` and add a Changelog entry in `README.md`, merge to trunk, then tag (the tag name is the version, e.g. `4`). Tag right after merging: the merge already publishes the new `Stable tag`, before that version exists on WordPress.org.

`Stable tag` in `README.md` is the source of truth WordPress.org reads — keep it in sync with the plugin header `Version`.

## "Tested up to" automation

`.github/workflows/update-tested-up-to.yml` runs weekly (Fri 01:00 UTC) and on `workflow_dispatch`. If `api.wordpress.org` reports a newer WordPress version, it runs the PHPUnit tests against it, bumps `Tested up to:` in `README.md`, opens a PR, merges it (with `--admin` when branch protection blocks it), waits for the merge to land, then resets the workspace to `origin/trunk` before invoking the SVN asset sync. The reset matters: `peter-evans/create-pull-request` leaves the working tree pre-PR, so without it the SVN sync would publish a stale `README.md`. Preserve that ordering when editing this workflow.

## Conventions

- WordPress Coding Standards (enforced by `wpcs.yml` on every push).
- Follow the existing comment style: `/** */` docblocks on every function with aligned `@param`/`@return`.
- The `cefko_` prefix is load-bearing — option names and filter callback names are public API for users with existing installs. Don't rename without a migration story.
- `.gitattributes` controls what ships to WordPress.org via `export-ignore` — anything new that shouldn't be in user installs (tests, tooling, CI) needs an entry there. Don’t add a `.distignore`: the deploy action would use it instead.
- `trunk` requires both `phpunit.yml` checks, but that workflow only runs for the paths it lists. A PR outside them, such as one that only edits this file, stays blocked until the maintainer merges it as an admin.

## PHP versions

The minimum is 7.4. `Requires PHP:` in `README.md` is the contract with users, so raise it deliberately and update these with it:

- `composer.json` — `require.php` and `config.platform.php`
- `.github/workflows/wpcs.yml` — the version CI lints with
- `.github/workflows/phpunit.yml` — the lowest version in the matrix (7.4 and 8.4). The required checks on `trunk` are named after these versions, so branch protection has to change too.

The wp-env configs (8.3) and the Playground blueprint (8.2) only pick a runtime.
