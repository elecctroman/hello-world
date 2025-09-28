# Bayilik Yönetim Paneli

Profesyonel bayi yönetim sistemi; paket satış, sipariş yönetimi, bakiye takibi ve destek süreçlerini tek panelde toplar.

## Özellikler

- 🔐 **Giriş ve Yetkilendirme:** Admin ve bayi rolleri için giriş sistemi, oturum yönetimi ve şifre sıfırlama.
- 🛒 **Paket Satışı:** Admin panelinden sınırsız paket ekleme/silme, bayi kayıt ekranında paket seçimi ve ödeme referansı ile sipariş oluşturma.
- 🧾 **Sipariş Otomasyonu:** Paket siparişleri, özel form alanlarıyla birlikte kaydedilir; sipariş durumları güncellenebilir ve teslimatta Telegram bildirimi gönderilir.
- 💳 **Bakiye Yönetimi:** Paketlerle başlangıç bakiyesi tanımlama, admin tarafından bakiye yükleme, bayinin bakiye talebi oluşturması ve işlem geçmişi.
- 📦 **Ürün & Kategori Yönetimi:** Kategori bazlı ürün ekleme, bayi panelinde listelenmesi.
- 💬 **Destek Sistemi:** Bayilerin destek talepleri oluşturması, admin panelinden yanıtlanması ve kapatılması.
- ✉️ **E-posta Bildirimleri:** Yeni bayi oluşturulduğunda karşılama e-postası, şifre sıfırlama süreci için e-posta kayıtları.

## Kurulum

1. Gerekli paketleri kurun:

   ```bash
   python -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```

2. Geliştirme sunucusunu başlatın:

   ```bash
   flask --app app.py run --debug
   ```

3. İlk admin hesabı `admin@example.com` adresi ve varsayılan `Admin123!` şifresiyle otomatik olarak oluşturulur. Şifreyi `.env` veya ortam değişkeni olarak `DEFAULT_ADMIN_PASSWORD` ile güncelleyebilirsiniz.

## Yapılandırma

Aşağıdaki ortam değişkenleri ile sistemi özelleştirebilirsiniz:

| Değişken | Açıklama |
| --- | --- |
| `SECRET_KEY` | Oturumlar için gizli anahtar. |
| `DATABASE_URL` | Varsayılan olarak `instance/app.db` SQLite veritabanı kullanılır. |
| `MAIL_SENDER` | E-posta kayıtlarında kullanılacak gönderen adresi. |
| `TELEGRAM_BOT_TOKEN` | Telegram bildirimleri için bot anahtarı. |
| `TELEGRAM_CHAT_ID` | Bildirim gönderilecek sohbet ID'si. |
| `DEFAULT_ADMIN_PASSWORD` | Otomatik oluşturulan admin kullanıcısının şifresi. |

## Geliştirme Notları

- E-posta ve Telegram gönderimleri geliştirme ortamında `email_logs` ve `telegram_logs` tablolarına kaydedilir. Gerçek servis entegrasyonu için `app/services` altındaki yardımcıları güncellemeniz yeterlidir.
- Veritabanı şeması SQLAlchemy ile yönetilir; ilk çalıştırmada `instance/app.db` dosyası otomatik oluşur.

## Lisans

Bu proje örnek amaçlı hazırlanmıştır.
