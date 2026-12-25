/**
 * External dependencies
 */
const { execFileSync } = require( 'node:child_process' );

/**
 * WordPress dependencies
 */
const { test, expect } = require( '@wordpress/e2e-test-utils-playwright' );

const DEFAULT_SENDER = {
	address: `wordpress@${ new URL( process.env.WP_BASE_URL ).hostname }`,
	name: 'WordPress',
};

let container = '';

/**
 * Runs PHP on the test site.
 *
 * Talks to the container directly, since `wp-env run` takes twice as long, so that only looks up the container.
 *
 * @param {string} code PHP code.
 * @return {string} Its output.
 */
function php( code ) {
	const options = {
		encoding: 'utf8',
		stdio: [ 'ignore', 'pipe', 'inherit' ],
	};
	container ||= execFileSync(
		'wp-env',
		[ 'run', 'cli', 'hostname' ],
		options
	).trim();

	return execFileSync(
		'docker',
		[ 'exec', container, 'wp', 'eval', code ],
		options
	).trim();
}

/**
 * Sends an email and returns the sender that WordPress gave it, whether or not it can be delivered.
 *
 * @return {{address: string, name: string}} Sender.
 */
function getSender() {
	return JSON.parse(
		php( `
			wp_mail( 'recipient@example.com', 'Subject', 'Message' );
			echo wp_json_encode( array(
				'address' => $GLOBALS['phpmailer']->From,
				'name'    => $GLOBALS['phpmailer']->FromName,
			) );
		` )
	);
}

/**
 * Saves the General Settings screen.
 *
 * @param {import('@playwright/test').Page} page Page.
 */
async function saveSettings( page ) {
	await page.getByRole( 'button', { name: 'Save Changes' } ).click();
	await expect( page.getByText( 'Settings saved.' ) ).toBeVisible();
}

test.describe( 'Email sender', () => {
	test.beforeEach( () => {
		php( `
			delete_option( 'cefko_email_from_name' );
			delete_option( 'cefko_email_from_address' );
		` );
	} );

	test.afterAll( () => {
		php( `
			delete_option( 'cefko_email_from_name' );
			delete_option( 'cefko_email_from_address' );
		` );
	} );

	test( 'emails come from the saved name and address', async ( { page } ) => {
		expect( getSender() ).toEqual( DEFAULT_SENDER );

		await page.goto( '/wp-admin/options-general.php' );
		await page.getByLabel( 'From Name' ).fill( 'Acme Corp' );
		await page
			.getByLabel( 'From Email Address' )
			.fill( 'noreply@example.org' );
		await saveSettings( page );

		await expect( page.getByLabel( 'From Name' ) ).toHaveValue(
			'Acme Corp'
		);
		await expect( page.getByLabel( 'From Email Address' ) ).toHaveValue(
			'noreply@example.org'
		);
		expect( getSender() ).toEqual( {
			address: 'noreply@example.org',
			name: 'Acme Corp',
		} );
	} );

	test( 'clearing the fields brings back the default sender shown as placeholder', async ( {
		page,
	} ) => {
		php( `
			update_option( 'cefko_email_from_name', 'Acme Corp' );
			update_option( 'cefko_email_from_address', 'noreply@example.org' );
		` );

		await page.goto( '/wp-admin/options-general.php' );
		await page.getByLabel( 'From Name' ).clear();
		await page.getByLabel( 'From Email Address' ).clear();
		await saveSettings( page );

		await expect( page.getByLabel( 'From Name' ) ).toHaveValue( '' );
		await expect( page.getByLabel( 'From Email Address' ) ).toHaveValue(
			''
		);
		await expect( page.getByLabel( 'From Email Address' ) ).toHaveAttribute(
			'placeholder',
			DEFAULT_SENDER.address
		);
		expect( getSender() ).toEqual( DEFAULT_SENDER );
	} );

	test( 'an address that can’t send mail is not saved', async ( {
		page,
	} ) => {
		await page.goto( '/wp-admin/options-general.php' );
		await page.getByLabel( 'From Email Address' ).fill( 'noreply@example' );
		await saveSettings( page );

		await expect( page.getByLabel( 'From Email Address' ) ).toHaveValue(
			''
		);
		expect( getSender() ).toEqual( DEFAULT_SENDER );
	} );

	test( 'the Settings link on the Plugins screen leads to the fields', async ( {
		page,
	} ) => {
		await page.goto( '/wp-admin/plugins.php' );
		await page
			.getByRole( 'row', { name: 'Change From Address' } )
			.getByRole( 'link', { name: 'Settings', exact: true } )
			.click();

		await expect( page ).toHaveURL(
			/\/wp-admin\/options-general\.php#email-from-address$/
		);
		await expect(
			page.getByRole( 'heading', { name: 'Site Email From Address' } )
		).toBeInViewport();
		await expect( page.getByLabel( 'From Name' ) ).toBeVisible();
	} );
} );

test.describe( 'Translations', () => {
	test.beforeAll( () => {
		php( `
			require_once ABSPATH . WPINC . '/pomo/mo.php';
			$mo = new MO();
			$mo->add_entry( new Translation_Entry( array(
				'singular'     => 'From Name',
				'translations' => array( 'Absendername' ),
			) ) );
			wp_mkdir_p( WP_LANG_DIR . '/plugins' );
			$mo->export_to_file( WP_LANG_DIR . '/plugins/change-from-address-de_DE.mo' );
			update_user_meta( get_user_by( 'login', 'admin' )->ID, 'locale', 'de_DE' );
		` );
	} );

	test.afterAll( () => {
		php( `
			delete_user_meta( get_user_by( 'login', 'admin' )->ID, 'locale' );
			unlink( WP_LANG_DIR . '/plugins/change-from-address-de_DE.mo' );
		` );
	} );

	test( 'the settings appear in the user’s language', async ( { page } ) => {
		await page.goto( '/wp-admin/options-general.php' );

		await expect( page.getByLabel( 'Absendername' ) ).toBeVisible();
	} );
} );

test( 'opening the plugin file directly shows nothing', async ( {
	request,
} ) => {
	const response = await request.get(
		'/wp-content/plugins/change-from-address/change-from-address.php'
	);

	expect( response.status() ).toBe( 200 );
	expect( await response.text() ).toBe( '' );
} );
