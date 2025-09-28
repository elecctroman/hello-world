# Reseller Platformu

Tam teşekküllü bayi yönetim sistemi. Yönetici paneli üzerinden bayi hesapları açabilir, paketleri yönetebilir, ürün/kategori kataloğu oluşturabilir, bakiyeleri takip edebilir ve destek taleplerini cevaplayabilirsiniz. Bayiler ise tek bir giriş ekranı üzerinden API tabanlı panellerine ulaşır.

## Özellikler

- 🔐 Oturum tabanlı giriş sistemi ve şifre sıfırlama e-postaları
- 👤 Yönetici panelinden bayi hesabı oluşturma ve paket atama
- 📦 Paket kataloğu: sınırsız paket ekleme/silme, başlangıç bakiyesi tanımlama
- 🧾 Sipariş akışı: bayi sipariş açar, ödeme bildirimi yapar, yönetici teslim eder
- 📬 Sipariş tesliminde otomatik e-posta ve Telegram bildirimi
- 💰 Bakiye sistemi: kredi/dekont kayıtları ve bayi bakiye talepleri
- 🗂️ Kategori & ürün yönetimi (kategori bazlı ürünler)
- 🆘 Destek sistemi: bayi ticket açar, admin yanıtlar ve kayıt altına alır

## Kurulum

1. **Bağımlılıkları yükleyin**

   ```bash
   npm install
   ```

   > Not: Bu ortamda internet erişimi kısıtlıysa, projeyi yerel makinenize alıp `npm install` komutunu orada çalıştırın.

2. **Çevre değişkenlerini tanımlayın**

   `.env` dosyası oluşturup aşağıdaki örneği doldurun:

   ```ini
   PORT=4000
   SESSION_SECRET=super-secret-key
   ADMIN_EMAIL=admin@example.com
   ADMIN_PASSWORD=ChangeMe123!
   MAIL_FROM=destek@example.com
   SMTP_HOST=smtp.yourprovider.com
   SMTP_PORT=587
   SMTP_USER=your_user
   SMTP_PASS=your_pass
   TELEGRAM_BOT_TOKEN=123456:abc
   TELEGRAM_CHAT_ID=987654321
   FRONTEND_URL=https://panel.ornek.com
   ```

   SMTP bilgileri girilmezse e-postalar konsola yazdırılır.

3. **Veritabanını hazırla**

   ```bash
   npm run db:seed
   ```

   Bu komut SQLite veritabanını oluşturur, varsayılan yönetici hesabını ve örnek paketleri ekler.

4. **Sunucuyu çalıştırın**

   ```bash
   npm run start
   ```

   Geliştirme sırasında canlı yenileme için:

   ```bash
   npm run dev
   ```

5. **Giriş yapın**

   Tarayıcıda `http://localhost:4000` adresini açın. Göreceğiniz tek arayüz giriş kartıdır. Başarılı giriş sonrası API yanıtlarıyla yönetici veya bayi uç noktalarına erişirsiniz.

## API Genel Bakış

### Kimlik Doğrulama

- `POST /auth/login` → Oturum açma
- `POST /auth/logout` → Oturumu kapatma
- `POST /auth/password/forgot` → Şifre sıfırlama e-postası
- `POST /auth/password/reset` → Yeni şifre belirleme

### Yönetici Uç Noktaları

Tüm yönetici uç noktaları `ensureRole('admin')` koruması altındadır.

- `GET /admin/overview` → Özet istatistikler
- Paket yönetimi: `GET/POST/PUT/DELETE /admin/packages`
- Kategori yönetimi: `GET/POST/PUT/DELETE /admin/categories`
- Ürün yönetimi: `GET/POST/PUT/DELETE /admin/products`
- Bayi yönetimi: `GET /admin/users`, `POST /admin/users`
- Bakiye hareketleri: `POST /admin/users/:id/balance`
- Siparişler: `GET /admin/orders`, `POST /admin/orders/:id/fulfill`
- Destek: `GET /admin/tickets`, `POST /admin/tickets/:id/reply`, `POST /admin/tickets/:id/close`
- Bakiye talepleri: `GET /admin/balance-requests`, `POST /admin/balance-requests/:id/approve`

### Bayi Uç Noktaları

`ensureRole('reseller')` koruması altındaki uç noktalar:

- `GET /reseller/overview` → Paket, sipariş, destek ve bakiye özeti
- `GET /reseller/packages` → Satın alınabilir paket listesi
- `POST /reseller/orders` → Yeni sipariş açma
- `POST /reseller/orders/:id/pay` → Ödeme bildirimi
- `GET /reseller/orders` → Sipariş geçmişi
- `GET /reseller/balance` → Bakiye ve hareketler
- `POST /reseller/balance/request` → Yeni bakiye yükleme talebi
- Destek sistemi: `POST /reseller/tickets`, `GET /reseller/tickets`, `GET/POST /reseller/tickets/:id/messages`

## E-posta ve Telegram Bildirimleri

- E-postalar `nodemailer` üzerinden gönderilir. SMTP yapılandırması yoksa log çıktısına yazılır.
- Telegram bildirimleri için bot token ve chat ID tanımlamanız gerekir. Tanımlanmamışsa uygulama hata üretmez, yalnızca uyarı loglar.

## Proje Yapısı

```
├── src
│   ├── config          # SQLite ve session ayarları
│   ├── lib             # Yardımcı fonksiyonlar (bakiye hesaplama)
│   ├── middleware      # Rol & oturum kontrolü
│   ├── routes          # Auth, admin ve bayi yönlendirmeleri
│   ├── scripts         # Seed komutları
│   ├── services        # E-posta ve Telegram servisleri
│   ├── views           # Login arayüzü
│   └── server.js       # Express uygulaması
├── data                # SQLite dosyaları (runtime)
├── package.json
└── README.md
```

## Notlar

- SQLite dosyaları `data/` klasöründe saklanır ve repo dışında tutulur.
- Parolalar BCrypt ile hashlenir.
- Tüm para/bakiye alanları kuruş bazında tam sayı olarak tutulur (500₺ → `50000`).
- Yetkisiz erişimlere karşı tüm API çağrıları oturum doğrulaması ile korunur.

Profesyonel seviyede genişletilebilir mimari üzerine inşa edildi. İlerleyen talepler için servis katmanları kolayca yeni modüllerle zenginleştirilebilir.
