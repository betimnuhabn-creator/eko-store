// EKO Store – eko-store.com: no "strong password" requirement, only at least 8 characters.
// Add as a PHP snippet (Snippets → Add New → Run everywhere). The "<?php" line is added by the plugin.
// Applies to: registration, "set / reset password" from the e-mail link, and Account details → change password.

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'EKO_PASSWORD_MIN', 8 );
define( 'EKO_PASSWORD_MSG', 'Fjalëkalimi duhet të ketë të paktën 8 karaktere.' );

// 1. WooCommerce strength meter: no longer blocks the button ("weak" passwords allowed).
add_filter( 'woocommerce_min_password_strength', function () {
	return 0;
} );
add_filter( 'password_hint', function () {
	return EKO_PASSWORD_MSG;
} );

// 2. Registration (when the form has a password field).
add_filter( 'woocommerce_registration_errors', function ( $errors ) {
	if ( isset( $_POST['password'] ) && strlen( (string) wp_unslash( $_POST['password'] ) ) < EKO_PASSWORD_MIN ) {
		$errors->add( 'eko_password_short', EKO_PASSWORD_MSG );
	}
	return $errors;
}, 20 );

// 3. Set / reset password from the e-mail link (WooCommerce and WordPress forms).
add_action( 'validate_password_reset', function ( $errors ) {
	foreach ( array( 'password_1', 'pass1' ) as $key ) {
		if ( isset( $_POST[ $key ] ) && '' !== $_POST[ $key ] && strlen( (string) wp_unslash( $_POST[ $key ] ) ) < EKO_PASSWORD_MIN ) {
			$errors->add( 'eko_password_short', EKO_PASSWORD_MSG );
			break;
		}
	}
}, 10, 1 );

// 4. My account → Account details → change password.
add_action( 'woocommerce_save_account_details_errors', function ( $errors ) {
	if ( ! empty( $_POST['password_1'] ) && strlen( (string) wp_unslash( $_POST['password_1'] ) ) < EKO_PASSWORD_MIN ) {
		$errors->add( 'eko_password_short', EKO_PASSWORD_MSG );
	}
}, 10, 1 );
