# CrunchDerby Yayın – kurulum

Bir kez yapılır, yaklaşık 15 dakika. Hepsi ücretsiz.

## 1. Google Cloud projesi

1. https://console.cloud.google.com adresine git, üstteki proje seçiciden **Yeni proje** → ad: `crunchderby-yayin` → Oluştur. Projenin seçili olduğundan emin ol.
2. **APIs & Services → Library** → `Google Drive API` ara → **Enable**.
3. **Google Auth Platform** (ya da *OAuth consent screen*) → **Get started**
   - App name: `CrunchDerby Yayın`, destek e-postası: kendi adresin
   - Audience: **External**
   - İletişim e-postası: kendi adresin → oluştur
4. **Data access → Add or remove scopes** → listeden `.../auth/drive.file` işaretle → Update → Save.
5. **Audience → Publish app → Confirm** (durum *In production* olmalı; yoksa anahtar 7 günde ölür).

## 2. İki istemci (client)

**Clients → Create client**

1. **Web application**
   - Name: `Yayın uygulaması`
   - Authorized JavaScript origins: `https://turgaykya.github.io`
   - Create → çıkan **Client ID**'yi Claude'a gönder (gizli değil, uygulamaya yazılacak).
2. **Desktop app**
   - Name: `Bulut yükleyici`
   - Create → **Client ID** ve **Client secret**'ı bir kenara not et. *Secret'ı sohbete yapıştırma.*

## 3. Bulut yükleyicisinin anahtarı (bilgisayarında, bir kez)

Bu klasörde terminal aç ve çalıştır (değerleri kendi Desktop istemcininkilerle değiştir):

```
node tools/get-token.mjs DESKTOP_CLIENT_ID DESKTOP_CLIENT_SECRET
```

Tarayıcıda Google girişi açılır. "Google bu uygulamayı doğrulamadı" uyarısı çıkarsa **Gelişmiş → crunchderby-yayin'e git** de ve izin ver. Terminalde `GDRIVE_REFRESH_TOKEN=...` satırı çıkar.

## 4. Claude bulut ortamına gizli değişkenler

claude.ai → Code → üretim görevinin kullandığı **ortam (environment)** ayarları → Environment variables:

```
GDRIVE_CLIENT_ID=<Desktop client ID>
GDRIVE_CLIENT_SECRET=<Desktop client secret>
GDRIVE_REFRESH_TOKEN=<3. adımdaki değer>
```

Ağ erişimi "özel liste" ise şu iki adresi ekle: `oauth2.googleapis.com`, `www.googleapis.com`.

## 5. Telefonda

1. Android'de Chrome ile aç: https://turgaykya.github.io/crunchderby-yayin/
2. ⋮ menü → **Uygulamayı yükle** (ya da *Ana ekrana ekle*).
3. Uygulamayı aç → **Google ile giriş**.

## Günlük kullanım

Bölüm → izle, başlığı/açıklamayı düzelt → **YouTube'a gönder** (metin panoya kopyalanır, YouTube uygulaması açılır; yapıştır, yükle) → **✓ YouTube'da paylaşıldı**. TikTok için aynısı. İkisi de işaretlenince bölüm *Yayınlananlar*'a geçer.

## Sorun olursa

- *"Oturum süresi doldu"*: Google girişi saatte bir yenilenir; **Devam et**'e dokun.
- Paylaş menüsünde YouTube/TikTok yoksa: **Videoyu indir** + **Metni kopyala**, sonra uygulamada galeriden seç.
- Yükleyici `invalid_grant` derse: 3. adımı tekrarla ve yeni token'ı 4. adımda güncelle.
