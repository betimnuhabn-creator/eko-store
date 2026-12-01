# Një llogari për faqen eko-store.com dhe aplikacionin

* I njëjti **email + fjalëkalim** punon në faqe dhe në aplikacion.
* Lidhja bëhet në momentin e hyrjes:
  * hyrja në **aplikacion** dështon → serveri pyet faqen; fjalëkalimi i saktë atje → krijohet/përditësohet llogaria e aplikacionit;
  * hyrja në **faqe** dështon → faqja pyet aplikacionin; fjalëkalimi i saktë atje → krijohet/përditësohet përdoruesi i WordPress.
* **Regjistrimi në faqe** (WooCommerce → Llogaria ime → Regjistrohu) krijon menjëherë edhe llogarinë në aplikacion me të njëjtin fjalëkalim, emrin, telefonin dhe biznesin; klienti shfaqet te Klientët (aplikacion/panel) pa e hapur aplikacionin.
* Email që ka tashmë llogari në aplikacion nuk regjistrohet sërish në faqe: mesazhi "Kyçuni me email-in dhe fjalëkalimin e aplikacionit".
* Fjalëkalimi i ndryshuar në njërin vend kalon te tjetri në hyrjen e radhës atje — vetëm për llogaritë e **lidhura** (të krijuara përmes lidhjes). Një llogari e krijuar vetë në aplikacion nuk ndryshohet kurrë nga faqja, dhe anasjelltas: askush nuk mund ta marrë llogarinë e tjetrit duke u regjistruar me email-in e tij në sistemin tjetër.
* **Shumica**: aprovimi në aplikacion → roli "Wholesale Customer" në faqe (brenda ~1 minute); roli "Wholesale Customer" në faqe → aprovim në aplikacion (menjëherë, me njoftim).
* **Fshirja**: klienti i fshirë në aplikacion/panel (ose "Fshi llogarinë time") fshihet edhe në faqe, nëse llogaritë janë të lidhura (njëra u krijua nga tjetra). Porositë e WooCommerce mbeten. Një llogari në faqe që nuk është e lidhur nuk fshihet kurrë nga aplikacioni.
* **Administratorët** (në aplikacion ose në WordPress) nuk lidhen kurrë.
* Kufi: 10 hyrje përmes lidhjes për email në 15 minuta.
* Fjalëkalimet nuk ruhen kurrë të pakoduara dhe nuk shkruhen në log.

## Hapat në production

1. **SQL Editor** → `supabase/migrations/20261228000000_account_link.sql`.
2. Krijoni një sekret të gjatë të rastësishëm (30+ shkronja/numra) → **Supabase → Edge Functions → Secrets**: `EKO_LINK_SECRET` = ai sekret.
3. **Edge Functions**: publikoni `account-link` (i ri, Verify JWT **OFF**) dhe ripublikoni `woo-sync`.
4. **WordPress → Snippets → Add New**: kodi nga `docs/wordpress/eko-account-link.php`; te rreshti `define( 'EKO_LINK_SECRET', 'VENDOSNI-KETU-SEKRETIN' );` vendosni të njëjtin sekret → Run everywhere → Save and Activate.
5. Aplikacioni: hyrja me llogari të faqes kërkon versionin **1.3.4** (me konfirmim).
7. **Fshirja edhe në faqe** (përditësim): ripublikoni `delete-account` dhe zëvendësoni kodin e snippet-it me versionin e ri (ruani rreshtin e sekretit).
6. **Regjistrimi në faqe → aplikacion** (përditësim): ripublikoni `account-link` dhe zëvendësoni kodin e snippet-it me versionin e ri (ruani rreshtin e sekretit).

## Kufizime

* "Keni harruar fjalëkalimin?" funksionon veç e veç: në aplikacion për llogaritë e aplikacionit, në faqe për llogaritë e faqes.
* Hyrja në faqe me **emër përdoruesi** (jo email) lidhet vetëm nëse përdoruesi ekziston tashmë në WordPress.
