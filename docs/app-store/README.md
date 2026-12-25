# EKO Store – materialet për App Store (iPhone)

Gjithçka këtu është gati për **App Store Connect** (https://appstoreconnect.apple.com),
pasi Apple ta aprovojë regjistrimin e EKO SHPK në Apple Developer Program.

| Skedari | Ku ngarkohet | Kërkesa e Apple |
|---|---|---|
| `screenshots/6.9-inch_1290x2796/*.png` | App Store → iPhone 6.9" Display | 1290×2796 (3–10 foto) |
| `screenshots/6.5-inch_1242x2688/*.png` | App Store → iPhone 6.5" Display (nëse kërkohet) | 1242×2688 |
| `../play-store/icon-512.png` | Nuk ngarkohet: ikona vjen nga build-i i aplikacionit | — |

Fotot janë bërë nga ekranet e vërteta të aplikacionit, me **katalog demo** (produktet pa foto).
Rigjenerimi: `python3 docs/app-store/make-screenshots.py`

---

## 1. App Information (një herë)

| Fusha | Vlera |
|---|---|
| **Name** (maks. 30) | `EKO Store` |
| **Subtitle** (maks. 30) | `Hidrosanitari dhe ngrohje` |
| **Bundle ID** | `com.ekoshpk.store` (i njëjti si në Android) |
| **SKU** | `eko-store-ios` |
| **Primary language** | Albanian (nëse ofrohet), përndryshe English (U.S.) dhe shqipja si gjuhë shtesë |
| **Primary category** | Shopping |
| **Secondary category** | Business |
| **Content rights** | "Does not contain, show, or access third-party content" |
| **Age rating** | Të gjitha pyetjet **None / No** → **4+** |
| **Copyright** | `2026 EKO SHPK` |

## 2. Faqja e versionit (shqip)

**Promotional text** (maks. 170):
```
Porositni materiale hidrosanitare dhe ngrohje me çmimet tuaja, pakicë ose shumicë. Ofertat e javës, njoftime për porositë dhe e njëjta llogari si në eko-store.com.
```

**Description:**
```
EKO Store është aplikacioni zyrtar i EKO SHPK për porosi të shpejta të materialeve hidrosanitare, ngrohjes dhe pajisjeve të banjës.

ÇFARË MUND TË BËNI
• Shfletoni katalogun sipas kategorive: Hidrosanitari, Ngrohje, Sanitari, Instalime
• Kërkoni produkte sipas emrit ose kodit
• Shihni çmimet tuaja: klientët me pakicë shohin çmimin e pakicës, bizneset e aprovuara çmimin e shumicës
• Ofertat e momentit me zbritje dhe afat të qartë
• Shtoni në shportë dhe dërgoni porosinë për pak sekonda
• Ndiqni statusin e porosisë: e re, e konfirmuar, në përgatitje, e dërguar, e dorëzuar
• Njoftime për porositë tuaja, dhe sipas dëshirës për oferta, produkte të reja dhe ndryshime çmimesh

NJË LLOGARI PËR APLIKACIONIN DHE FAQEN
Kyçuni me të njëjtin email dhe fjalëkalim si në eko-store.com.

PËR BIZNESE
Regjistrohuni si biznes me emrin dhe NUI/NIPT. Pas aprovimit nga EKO, në aplikacion shfaqen automatikisht çmimet e shumicës.

PAGESA DHE DORËZIMI
Pagesa bëhet në dorëzim ose me transfer bankar. Në aplikacion nuk kërkohen të dhëna të kartës.

PRIVATËSIA
Të dhënat tuaja përdoren vetëm për llogarinë dhe porositë. Llogarinë mund ta fshini në çdo kohë nga aplikacioni (Llogaria → Fshi llogarinë time).
```

**Keywords** (maks. 100, të ndara me presje, pa hapësira):
```
sanitari,hidrosanitari,ngrohje,bojler,vaska,banjo,rubinete,kaldaja,fontan,wc,shumice,ferizaj,kosove
```

| Fusha | Vlera |
|---|---|
| **Support URL** | `https://eko-store.com` |
| **Marketing URL** (opsionale) | `https://eko-store.com` |
| **Privacy Policy URL** | `https://betimnuhabn-creator.github.io/eko-store/privacy.html` |

### English (nëse shtoni anglishten)

Subtitle: `Plumbing & heating – EKO SHPK`

Keywords:
```
plumbing,heating,bathroom,boiler,bathtub,faucet,radiator,wholesale,kosovo,sanitary,shower,tiles
```

Description: teksti anglisht te `docs/play-store/README.md` (Full description), me shtesën:
```
ONE ACCOUNT FOR THE APP AND THE WEBSITE
Log in with the same e-mail and password as on eko-store.com.
```

## 3. App Privacy (Privatësia e aplikacionit)

**Do you or your third-party partners collect data from this app?** → **Yes**

| Lloji i të dhënave | Përdorimi | Lidhet me përdoruesin? | Tracking? |
|---|---|---|---|
| Contact Info → **Name** | App Functionality | Yes | No |
| Contact Info → **Email Address** | App Functionality | Yes | No |
| Contact Info → **Phone Number** | App Functionality | Yes | No |
| Contact Info → **Physical Address** | App Functionality | Yes | No |
| Purchases → **Purchase History** | App Functionality | Yes | No |
| Identifiers → **User ID** | App Functionality | Yes | No |
| Other Data → **Other Data Types** (emri i biznesit, NUI) | App Functionality | Yes | No |

Asgjë tjetër: pa reklama, pa analitikë nga palë të treta, pa vendndodhje, pa kontakte, pa të dhëna financiare.
**Tracking** (gjurmim për reklama): **No**.

## 4. App Review Information (për shqyrtuesin e Apple-it)

**Sign-in required:** Yes. Krijoni **një llogari test pakice** në aplikacion (jo klient real, jo administrator),
p.sh. `appreview@eko-store.com`, dhe vendosni email-in dhe fjalëkalimin te **Sign-in information**.

**Contact:** Betim Nuha · +383 49 604 387 · info@eko-store.com

**Notes** (anglisht):
```
EKO Store is the ordering app of EKO SHPK, a plumbing and heating supplies store in Ferizaj, Kosovo.
Sign in with the demo account above to see prices, add products to the cart and place an order.
Orders are for physical goods and are paid on delivery or by bank transfer, so the app has no in-app purchases.
Wholesale prices are shown only to business customers approved by EKO; the demo account is a retail customer.
Account deletion: Account (Llogaria) tab → "Fshi llogarinë time" (Delete my account).
The app is in Albanian; an English version can be selected with the "EN" button at the top.
```

## 5. Export compliance
Aplikacioni përdor vetëm HTTPS standard → **"None of the algorithms mentioned above"**.
(Në build është vendosur `ITSAppUsesNonExemptEncryption = false`, ndaj Apple zakonisht nuk pyet.)

---

## 6. Build dhe dërgimi (i bën Claude pas aprovimit)

1. Në App Store Connect: **Users and Access → Integrations → App Store Connect API → Team Keys → +**,
   emri `EKO Expo`, roli **App Manager** → Generate → shkarkoni skedarin `.p8` (vetëm një herë).
   Mos e dërgoni në chat: ngarkohet në **expo.dev → Account settings → Credentials / App Store Connect API Keys**.
2. Build-i i iOS: `eas build -p ios --profile production` (versioni 1.3.4, build 1) — në cloud, pa Mac.
3. Dërgimi: `eas submit -p ios` → shfaqet te **TestFlight** dhe pastaj zgjidhet te versioni në App Store.
4. Njoftimet push në iPhone: EAS krijon çelësin APNs automatikisht me të njëjtin çelës API.
