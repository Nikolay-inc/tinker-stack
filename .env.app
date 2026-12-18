# Supabase для сборки приложения (npm run build:app, режим app) — те же публичные значения, что в .env.production.
# Публичный (publishable) ключ можно хранить в коде: данные защищены правилами RLS в базе. Секретный ключ — никогда.
VITE_SUPABASE_URL=https://qfxkewrjjurupaqjzoqc.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_55g5iyRfk_aypl6Wau-xvA_ysws3IvX

# Реклама AdMob и покупки RevenueCat для Google Play (публичные значения, всё равно попадают в APK). Ключ test_… сюда не класть.
VITE_ADMOB_TEST=0
VITE_ADMOB_ANDROID_APP=ca-app-pub-3850971552291763~8014520996
VITE_ADMOB_ANDROID_REWARDED=ca-app-pub-3850971552291763/4604236515
VITE_ADMOB_ANDROID_INTERSTITIAL=ca-app-pub-3850971552291763/2921976415
VITE_REVENUECAT_ANDROID_KEY=goog_ciIeGMMMVKPnAEgVenOxWeJMvMW
