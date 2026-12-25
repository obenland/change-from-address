/**
 * External dependencies
 */
const path = require( 'path' );

// The test runner assumes localhost, but WordPress can't send mail from wordpress@localhost, so .wp-env.json uses the IP.
process.env.WP_BASE_URL = process.env.WP_BASE_URL.replace(
	'localhost',
	'127.0.0.1'
);

const baseConfig = require( '@wordpress/scripts/config/playwright.config' );

module.exports = {
	...baseConfig,
	retries: 0,
	testDir: path.resolve( __dirname, 'tests/e2e/specs' ),
};
