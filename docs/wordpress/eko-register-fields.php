// EKO Store – registration on eko-store.com asks for the company details (as in the app).
// Add as a PHP snippet (Snippets → Add New → Run everywhere). The "<?php" line is added by the plugin.
//
// Fields on "Llogaria ime → Regjistrohu" (all required): Emri, Mbiemri, Emri i firmës,
// Numri unik i biznesit (NUI), Telefoni. They are saved on the customer (WooCommerce billing
// details) and shown in Users → Edit user. The snippet "EKO – një llogari…" sends them to the
// app too (the app account is created as a wholesale request).

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

function eko_reg_fields() {
	return array(
		'billing_first_name' => array( 'Emri', 'text', 'given-name' ),
		'billing_last_name'  => array( 'Mbiemri', 'text', 'family-name' ),
		'billing_company'    => array( 'Emri i firmës', 'text', 'organization' ),
		'eko_nui'            => array( 'Numri unik i biznesit (NUI)', 'text', 'off' ),
		'billing_phone'      => array( 'Telefoni', 'tel', 'tel' ),
	);
}

function eko_reg_value( $key ) {
	return isset( $_POST[ $key ] ) ? sanitize_text_field( wp_unslash( $_POST[ $key ] ) ) : '';
}

// 1. The fields on the form (before the e-mail field).
add_action( 'woocommerce_register_form_start', function () {
	echo '<p class="eko-reg-note" style="margin-bottom:14px">Regjistrimi është vetëm për klientë me shumicë (biznese). Pas regjistrimit, llogaria aprovohet nga EKO SHPK brenda 24 orësh.</p>';
	foreach ( eko_reg_fields() as $key => $f ) {
		printf(
			'<p class="woocommerce-form-row woocommerce-form-row--wide form-row form-row-wide"><label for="reg_%1$s">%2$s&nbsp;<span class="required">*</span></label><input type="%3$s" class="woocommerce-Input input-text" name="%1$s" id="reg_%1$s" autocomplete="%4$s" value="%5$s" required></p>',
			esc_attr( $key ), esc_html( $f[0] ), esc_attr( $f[1] ), esc_attr( $f[2] ), esc_attr( eko_reg_value( $key ) )
		);
	}
} );

// 2. All fields required; NUI 6–20 digits/letters; phone at least 8 digits.
add_filter( 'woocommerce_registration_errors', function ( $errors ) {
	foreach ( eko_reg_fields() as $key => $f ) {
		if ( '' === eko_reg_value( $key ) ) {
			$errors->add( 'eko_' . $key, sprintf( 'Ju lutem plotësoni fushën: %s.', $f[0] ) );
		}
	}
	$nui = eko_reg_value( 'eko_nui' );
	if ( '' !== $nui && ! preg_match( '/^[A-Za-z0-9]{6,20}$/', $nui ) ) {
		$errors->add( 'eko_nui_format', 'Numri unik i biznesit (NUI) duhet të ketë 6–20 shifra ose shkronja, pa hapësira.' );
	}
	$digits = preg_replace( '/\D/', '', eko_reg_value( 'billing_phone' ) );
	if ( '' !== eko_reg_value( 'billing_phone' ) && strlen( $digits ) < 8 ) {
		$errors->add( 'eko_phone_format', 'Numri i telefonit nuk është i saktë.' );
	}
	return $errors;
}, 5 );

// 3. Saved on the new customer (before the app link at priority 10 reads them).
add_action( 'woocommerce_created_customer', function ( $customer_id ) {
	$first = eko_reg_value( 'billing_first_name' );
	$last  = eko_reg_value( 'billing_last_name' );
	foreach ( array( 'billing_first_name', 'billing_last_name', 'billing_company', 'billing_phone' ) as $key ) {
		update_user_meta( $customer_id, $key, eko_reg_value( $key ) );
	}
	update_user_meta( $customer_id, 'eko_nui', eko_reg_value( 'eko_nui' ) );
	wp_update_user( array(
		'ID'           => $customer_id,
		'first_name'   => $first,
		'last_name'    => $last,
		'display_name' => trim( $first . ' ' . $last ),
	) );
}, 5 );

// 4. Shown to administrators in Users → Edit user.
function eko_reg_admin_fields( $user ) {
	if ( ! current_user_can( 'edit_users' ) ) {
		return;
	}
	echo '<h2>EKO – të dhënat e firmës</h2><table class="form-table">';
	foreach ( array( 'billing_company' => 'Emri i firmës', 'eko_nui' => 'Numri unik i biznesit (NUI)', 'billing_phone' => 'Telefoni' ) as $key => $label ) {
		printf( '<tr><th>%s</th><td>%s</td></tr>', esc_html( $label ), esc_html( (string) get_user_meta( $user->ID, $key, true ) ) );
	}
	echo '</table>';
}
add_action( 'show_user_profile', 'eko_reg_admin_fields' );
add_action( 'edit_user_profile', 'eko_reg_admin_fields' );

// 5. NUI column in Users list.
add_filter( 'manage_users_columns', function ( $cols ) {
	$cols['eko_nui'] = 'NUI';
	return $cols;
} );
add_filter( 'manage_users_custom_column', function ( $out, $col, $user_id ) {
	return 'eko_nui' === $col ? esc_html( (string) get_user_meta( $user_id, 'eko_nui', true ) ) : $out;
}, 10, 3 );
