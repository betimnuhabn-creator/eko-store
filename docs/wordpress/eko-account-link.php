// EKO Store – one account for eko-store.com and the EKO Store app.
// Add as a PHP snippet (Snippets → Add New → Run everywhere). The "<?php" line is added by the plugin.
//
// 1. Login on the website fails → the app is asked (Supabase Edge Function "account-link").
//    Right app password → the WordPress user is created (or, for a linked user, its password
//    set to this one). A website user made on the website itself is never changed from the app.
// 5. Registration on the website → the app account is created at once (same password).
//    An e-mail that already has an app account is not registered again: "log in with the
//    app password" instead.
// 2. /wp-json/eko/v1/verify  – the app asks the website to check a password (secret header only).
// 3. /wp-json/eko/v1/role    – wholesale approved/revoked in the app → role "Wholesale Customer".
// 4. Role "Wholesale Customer" given/removed here → approved/revoked in the app.
// 6. /wp-json/eko/v1/delete  – a customer deleted in the app → the LINKED website user is deleted
//    too (orders are kept). A website user that is not linked is never deleted from the app.
// 7. A customer deleted here (Users → Delete) → the LINKED app account is deleted too.
// Administrators / shop managers are never linked or changed. Passwords are never stored in plain text or logged.

// ▼▼ The same long random value as EKO_LINK_SECRET in Supabase → Edge Functions → Secrets ▼▼
if ( ! defined( 'EKO_LINK_SECRET' ) ) {
	define( 'EKO_LINK_SECRET', 'VENDOSNI-KETU-SEKRETIN' );
}
if ( ! defined( 'EKO_LINK_URL' ) ) {
	define( 'EKO_LINK_URL', 'https://mfpmcriffqlhlgaptdzx.supabase.co/functions/v1/account-link' );
}

function eko_link_ready() {
	return strlen( EKO_LINK_SECRET ) >= 16 && 'VENDOSNI-KETU-SEKRETIN' !== EKO_LINK_SECRET;
}
function eko_link_secret_ok( $given ) {
	return eko_link_ready() && is_string( $given ) && hash_equals( EKO_LINK_SECRET, $given );
}
function eko_link_is_staff( $user ) {
	return $user && ( user_can( $user, 'manage_options' ) || user_can( $user, 'manage_woocommerce' ) );
}
function eko_link_call( $body, $blocking = true ) {
	return wp_remote_post( EKO_LINK_URL, array(
		'timeout'  => $blocking ? 10 : 3,
		'blocking' => $blocking,
		'headers'  => array( 'Content-Type' => 'application/json', 'X-EKO-Link' => EKO_LINK_SECRET ),
		'body'     => wp_json_encode( $body ),
	) );
}

// 1. Website login failed → ask the app.
add_filter( 'authenticate', function ( $user, $username, $password ) {
	if ( $user instanceof WP_User || ! eko_link_ready() || '' === (string) $username || '' === (string) $password ) {
		return $user;
	}
	$email = is_email( $username ) ? $username : '';
	if ( ! $email ) {
		$by_login = get_user_by( 'login', $username );
		$email    = $by_login ? $by_login->user_email : '';
	}
	if ( ! $email ) {
		return $user;
	}
	$existing = get_user_by( 'email', $email );
	if ( $existing && eko_link_is_staff( $existing ) ) {
		return $user;
	}
	$res = eko_link_call( array( 'action' => 'wp_login', 'email' => $email, 'password' => $password ) );
	if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) {
		return $user;
	}
	$d = json_decode( wp_remote_retrieve_body( $res ), true );
	if ( empty( $d['ok'] ) ) {
		return $user;
	}
	// a website user made on the website itself is never changed from the app
	if ( $existing && ! get_user_meta( $existing->ID, 'eko_link', true ) ) {
		return $user;
	}
	$GLOBALS['eko_link_quiet'] = true;
	if ( $existing ) {
		wp_set_password( $password, $existing->ID );
		$id = $existing->ID;
	} else {
		$login = sanitize_user( strtolower( $email ), true );
		if ( username_exists( $login ) ) {
			$login .= '-' . wp_generate_password( 4, false );
		}
		$parts = preg_split( '/\s+/', trim( (string) ( $d['full_name'] ?? '' ) ), 2 );
		$id    = wp_insert_user( array(
			'user_login' => $login,
			'user_email' => $email,
			'user_pass'  => $password,
			'first_name' => $parts[0] ?? '',
			'last_name'  => $parts[1] ?? '',
			'role'       => 'customer',
		) );
		if ( is_wp_error( $id ) ) {
			$GLOBALS['eko_link_quiet'] = false;
			return $user;
		}
		if ( ! empty( $d['phone'] ) ) {
			update_user_meta( $id, 'billing_phone', sanitize_text_field( $d['phone'] ) );
		}
		if ( ! empty( $d['business_name'] ) ) {
			update_user_meta( $id, 'billing_company', sanitize_text_field( $d['business_name'] ) );
		}
		update_user_meta( $id, 'eko_link', 1 );
	}
	$u = new WP_User( $id );
	if ( ! empty( $d['wholesale'] ) && ! in_array( 'wholesale_customer', (array) $u->roles, true ) ) {
		$u->set_role( 'wholesale_customer' );
	}
	$GLOBALS['eko_link_quiet'] = false;
	return get_user_by( 'id', $id );
}, 30, 3 );

// 2 + 3. Endpoints for the app (secret header only).
add_action( 'rest_api_init', function () {
	register_rest_route( 'eko/v1', '/verify', array(
		'methods'             => 'POST',
		'permission_callback' => '__return_true',
		'callback'            => function ( WP_REST_Request $r ) {
			if ( ! eko_link_secret_ok( $r->get_header( 'x-eko-link' ) ) ) {
				return new WP_REST_Response( array( 'ok' => false ), 401 );
			}
			$email    = sanitize_email( (string) $r->get_param( 'email' ) );
			$password = (string) $r->get_param( 'password' );
			$u        = $email ? get_user_by( 'email', $email ) : false;
			if ( ! $u || eko_link_is_staff( $u ) || '' === $password || ! wp_check_password( $password, $u->user_pass, $u->ID ) ) {
				return array( 'ok' => false );
			}
			$name = trim( $u->first_name . ' ' . $u->last_name );
			return array(
				'ok'            => true,
				'full_name'     => $name ? $name : $u->display_name,
				'phone'         => (string) get_user_meta( $u->ID, 'billing_phone', true ),
				'business_name' => (string) get_user_meta( $u->ID, 'billing_company', true ),
				'wholesale'     => in_array( 'wholesale_customer', (array) $u->roles, true ),
			);
		},
	) );
	register_rest_route( 'eko/v1', '/role', array(
		'methods'             => 'POST',
		'permission_callback' => '__return_true',
		'callback'            => function ( WP_REST_Request $r ) {
			if ( ! eko_link_secret_ok( $r->get_header( 'x-eko-link' ) ) ) {
				return new WP_REST_Response( array( 'ok' => false ), 401 );
			}
			$u = get_user_by( 'email', sanitize_email( (string) $r->get_param( 'email' ) ) );
			if ( ! $u || eko_link_is_staff( $u ) ) {
				return array( 'ok' => true, 'result' => 'no_website_account' );
			}
			$want = (bool) $r->get_param( 'wholesale' );
			$has  = in_array( 'wholesale_customer', (array) $u->roles, true );
			if ( $want !== $has ) {
				$GLOBALS['eko_link_quiet'] = true;
				$u->set_role( $want ? 'wholesale_customer' : 'customer' );
				$GLOBALS['eko_link_quiet'] = false;
			}
			return array( 'ok' => true, 'result' => $want === $has ? 'unchanged' : ( $want ? 'wholesale' : 'customer' ) );
		},
	) );
	register_rest_route( 'eko/v1', '/delete', array(
		'methods'             => 'POST',
		'permission_callback' => '__return_true',
		'callback'            => function ( WP_REST_Request $r ) {
			if ( ! eko_link_secret_ok( $r->get_header( 'x-eko-link' ) ) ) {
				return new WP_REST_Response( array( 'ok' => false ), 401 );
			}
			$u = get_user_by( 'email', sanitize_email( (string) $r->get_param( 'email' ) ) );
			if ( ! $u ) {
				return array( 'ok' => true, 'result' => 'none' );
			}
			if ( eko_link_is_staff( $u ) ) {
				return array( 'ok' => true, 'result' => 'skipped' );
			}
			// only a linked user: made through the link here, or the app account made from this one
			if ( ! $r->get_param( 'app_linked' ) && ! get_user_meta( $u->ID, 'eko_link', true ) ) {
				return array( 'ok' => true, 'result' => 'not_linked' );
			}
			require_once ABSPATH . 'wp-admin/includes/user.php';
			$GLOBALS['eko_link_quiet'] = true;   // the app account is already gone: nothing to send back
			$admins = get_users( array( 'role' => 'administrator', 'number' => 1, 'fields' => 'ID', 'orderby' => 'ID' ) );
			// anything the user wrote goes to the first administrator; WooCommerce orders stay
			$done = wp_delete_user( $u->ID, $admins ? (int) $admins[0] : null );
			return array( 'ok' => true, 'result' => $done ? 'deleted' : 'failed' );
		},
	) );
} );

// 4. Role changed here (Users → Change role to…) → tell the app.
add_action( 'set_user_role', function ( $user_id, $role, $old_roles ) {
	if ( ! empty( $GLOBALS['eko_link_quiet'] ) || ! eko_link_ready() ) {
		return;
	}
	$was = in_array( 'wholesale_customer', (array) $old_roles, true );
	$is  = ( 'wholesale_customer' === $role );
	if ( $was === $is ) {
		return;
	}
	$u = get_user_by( 'id', $user_id );
	if ( ! $u || eko_link_is_staff( $u ) ) {
		return;
	}
	eko_link_call( array( 'action' => 'wholesale', 'email' => $u->user_email, 'wholesale' => $is ) );
}, 10, 3 );

// 5a. Website registration: an e-mail that already has an app account → log in instead.
add_filter( 'woocommerce_registration_errors', function ( $errors, $username, $email ) {
	if ( ! eko_link_ready() || ! is_email( $email ) || get_user_by( 'email', $email ) ) {
		return $errors;
	}
	$res = eko_link_call( array( 'action' => 'exists', 'email' => $email ) );
	if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) {
		return $errors;
	}
	$d = json_decode( wp_remote_retrieve_body( $res ), true );
	if ( ! empty( $d['exists'] ) ) {
		$errors->add( 'eko_app_account', 'Ky email ka llogari në aplikacionin EKO Store. Kyçuni me email-in dhe fjalëkalimin e aplikacionit (pa u regjistruar përsëri).' );
	}
	return $errors;
}, 10, 3 );

// 5b. Website registration done → the app account is created with the same password.
add_action( 'woocommerce_created_customer', function ( $customer_id, $data, $password_generated ) {
	if ( ! eko_link_ready() || empty( $data['user_email'] ) || empty( $data['user_pass'] ) ) {
		return;
	}
	$u = get_user_by( 'id', $customer_id );
	if ( ! $u || eko_link_is_staff( $u ) ) {
		return;
	}
	$first = isset( $_POST['billing_first_name'] ) ? sanitize_text_field( wp_unslash( $_POST['billing_first_name'] ) ) : (string) $u->first_name;
	$last  = isset( $_POST['billing_last_name'] ) ? sanitize_text_field( wp_unslash( $_POST['billing_last_name'] ) ) : (string) $u->last_name;
	$phone = isset( $_POST['billing_phone'] ) ? sanitize_text_field( wp_unslash( $_POST['billing_phone'] ) ) : (string) get_user_meta( $customer_id, 'billing_phone', true );
	$biz   = isset( $_POST['billing_company'] ) ? sanitize_text_field( wp_unslash( $_POST['billing_company'] ) ) : (string) get_user_meta( $customer_id, 'billing_company', true );
	$nui   = isset( $_POST['eko_nui'] ) ? sanitize_text_field( wp_unslash( $_POST['eko_nui'] ) ) : (string) get_user_meta( $customer_id, 'eko_nui', true );
	$res   = eko_link_call( array(
		'action'              => 'wp_register',
		'email'               => $data['user_email'],
		'password'            => $data['user_pass'],
		'full_name'           => trim( $first . ' ' . $last ),
		'phone'               => $phone,
		'business_name'       => $biz,
		'business_number'     => $nui,
		'requested_wholesale' => '' !== $biz,   // a company → wholesale request in the app
	) );
	if ( is_wp_error( $res ) || 200 !== (int) wp_remote_retrieve_response_code( $res ) ) {
		return;
	}
	$d = json_decode( wp_remote_retrieve_body( $res ), true );
	if ( ! empty( $d['ok'] ) && 'created' === ( $d['result'] ?? '' ) ) {
		update_user_meta( $customer_id, 'eko_link', 1 );   // both accounts made together: password changes follow
	}
}, 10, 3 );

// 7. Customer deleted here → the linked app account is deleted too (orders are kept in both).
add_action( 'delete_user', function ( $user_id ) {
	if ( ! empty( $GLOBALS['eko_link_quiet'] ) || ! eko_link_ready() ) {
		return;
	}
	$u = get_user_by( 'id', $user_id );
	if ( ! $u || eko_link_is_staff( $u ) || ! is_email( $u->user_email ) ) {
		return;
	}
	eko_link_call( array(
		'action'    => 'wp_deleted',
		'email'     => $u->user_email,
		'wp_linked' => (bool) get_user_meta( $user_id, 'eko_link', true ),
	) );
}, 10, 1 );
