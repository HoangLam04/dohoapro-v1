# DoHoa Pro | Nền tảng chia sẻ tài nguyên đồ hoạ Việt Nam

Ứng dụng web chia sẻ tài nguyên đồ hoạ xây dựng bằng **React + Vite**, tối ưu triển khai trên **Cloudflare Pages + Cloudflare Pages Functions + Cloudflare D1** và tích hợp **Google Drive API** phía backend để bảo vệ tài nguyên VIP.

---

## Kiến trúc hệ thống

- **Frontend (`/src`)**: React 19 + Vite + React Router + TypeScript, giữ nguyên 100% giao diện, bố cục Masonry, Header kiểu Apple, Mega Menu, Search tức thì, Dark Mode, Lịch/Thời tiết, Dynamic Island badge, Footer 5 cột và giao diện bài viết (Standard / Product / Software) của website mẫu.
- **Backend (`/functions`)**: Cloudflare Pages Functions chuẩn Web Standards API (`crypto.subtle`, `Request`, `Response`, `fetch`, không dùng API Node-only), quản lý xác thực, phân quyền `FREE / VIP / ADMIN`, giao dịch VIP, webhook thanh toán ký HMAC-SHA256 và proxy tải tệp Google Drive API.
- **Database (`/migrations`)**: Cloudflare D1 (SQLite) gồm 14 bảng có đầy đủ khóa ngoại và index (`users`, `sessions`, `plans`, `subscriptions`, `transactions`, `permissions`, `resources`, `resource_categories`, `downloads`, `blog_posts`, `password_reset_tokens`, `audit_logs`, `comments`, `rate_limits`).
- **Môi trường phát triển local (`server.ts`)**: Chạy Express + Vite + adapter SQLite tương thích D1 trên cổng `3000`, thực thi cùng một `handleApiRequest` với Cloudflare Pages Functions.

---

## 1. Chạy thử trên máy cục bộ (Local Development)

```bash
npm install
cp .env.example .env
npm run dev
```

Máy chủ chạy tại `http://localhost:3000`. Database SQLite cục bộ được tự động khởi tạo và chạy migration từ `/migrations/*.sql` vào thư mục `.local-d1/dohoapro.sqlite`.

---

## 2. Triển khai lên Cloudflare Pages & Cloudflare D1

> Dự án **không sử dụng** `_redirects` hay `_headers`. SPA routing được xử lý tự động bởi Cloudflare Pages cùng catch-all API function tại `/functions/api/[[route]].ts`.

### Bước 1: Tạo cơ sở dữ liệu Cloudflare D1

```bash
npx wrangler login
npx wrangler d1 create dohoapro-db
```

Sao chép `database_id` được trả về và điền vào file `wrangler.toml`:

```toml
[[d1_databases]]
binding = "DB"
database_name = "dohoapro-db"
database_id = "<YOUR_D1_DATABASE_ID>"
migrations_dir = "migrations"
```

### Bước 2: Chạy Migration SQL lên D1

```bash
# Chạy thử local với Wrangler
npm run cf:d1:migrate:local

# Áp dụng lên D1 Production
npm run cf:d1:migrate:remote
```

### Bước 3: Cấu hình biến môi trường (Secrets) trên Cloudflare Pages

Vào **Cloudflare Dashboard → Workers & Pages → Dự án của bạn → Settings → Environment variables** và thiết lập các biến (tương ứng `.env.example`):

| Biến môi trường | Bắt buộc | Mô tả |
|---|---|---|
| `APP_URL` | Khuyến nghị | URL chính thức của website (VD: `https://dohoapro.pages.dev`) |
| `SESSION_SECRET` | **Bắt buộc** | Chuỗi bí mật ngẫu nhiên ≥ 32 ký tự để bảo vệ phiên đăng nhập |
| `CSRF_SECRET` | **Bắt buộc** | Chuỗi bí mật ngẫu nhiên ≥ 32 ký tự cho CSRF protection |
| `ADMIN_BOOTSTRAP_SECRET` | Khuyến nghị | Mã bảo vệ cho bước khởi tạo tài khoản Quản trị viên đầu tiên |
| `PAYMENT_WEBHOOK_SECRET` | **Bắt buộc (VIP)** | Khóa bí mật HMAC-SHA256 để xác thực webhook từ cổng thanh toán |
| `PAYMENT_GATEWAY_PROVIDER` | Tùy chọn | Tên cổng thanh toán (mặc định `VietQR / Bank Transfer`) |
| `PAYMENT_BANK_CODE` | Tùy chọn | Mã ngân hàng VietQR (VD: `MB`, `VCB`, `TCB`) |
| `PAYMENT_BANK_ACCOUNT` | Tùy chọn | Số tài khoản ngân hàng nhận thanh toán |
| `PAYMENT_BANK_OWNER` | Tùy chọn | Tên chủ tài khoản ngân hàng |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | **Bắt buộc (Drive)** | Email Service Account Google Cloud có quyền đọc thư mục Drive |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | **Bắt buộc (Drive)** | Private Key PEM của Service Account (giữ nguyên `\n`) |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_DRIVE_REFRESH_TOKEN` | Thay thế | Hoặc dùng OAuth2 Refresh Token nếu không dùng Service Account |

### Bước 4: Build & Deploy Cloudflare Pages

- **Build command**: `npm run build`
- **Build output directory**: `dist`
- **D1 binding**: Binding name `DB` trỏ tới database `dohoapro-db`.

Hoặc deploy trực tiếp qua CLI:

```bash
npm run build
npx wrangler pages deploy dist
```

---

## 3. Khởi tạo tài khoản ADMIN đầu tiên

Hệ thống **không chứa mật khẩu admin cứng trong mã nguồn**. Sau khi deploy:

1. Truy cập `/admin`.
2. Khi chưa có tài khoản `ADMIN` nào trong D1, màn hình **Khởi tạo Quản trị viên đầu tiên** sẽ xuất hiện.
3. Nhập email, tên hiển thị, mật khẩu mạnh (và `ADMIN_BOOTSTRAP_SECRET` nếu bạn đã cấu hình trong env).
4. Ngay sau khi tạo thành công, API khởi tạo tự động khóa vĩnh viễn.

---

## 4. Cấu hình Google Drive API (Tải tài nguyên bảo mật)

1. Tạo dự án trên Google Cloud Console và bật **Google Drive API**.
2. Tạo **Service Account**, tải file JSON key (`client_email` và `private_key`).
3. Chia sẻ thư mục/tệp tài nguyên trên Google Drive với quyền **Viewer (Người xem)** cho `client_email` của Service Account (không cần bật chia sẻ công khai link VIP).
4. Điền `GOOGLE_SERVICE_ACCOUNT_EMAIL` và `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` vào biến môi trường Cloudflare Pages.
5. Trong trang `/admin` → tab **Tài nguyên**, nhập `Google Drive File ID` cho từng tài nguyên. ID này được lưu riêng ở backend D1 và **không bao giờ** trả về frontend.

---

## 5. Tích hợp Webhook Thanh toán (Cấp VIP tự động)

Đơn hàng được tạo từ `/vip` luôn có trạng thái ban đầu là `Pending`. Hệ thống **chỉ cấp/gia hạn VIP** khi nhận được webhook hợp lệ tại:

- **Endpoint**: `POST /api/payments/webhook`
- **Header chữ ký**: `X-Webhook-Signature: <HMAC-SHA256 hex của raw request body dùng PAYMENT_WEBHOOK_SECRET>`
- **Body JSON mẫu**:

```json
{
  "orderCode": "DHP261130XXXXXX",
  "status": "Success",
  "amountVnd": 99000,
  "providerTxId": "FT26334000123456"
}
```

Ví dụ kiểm thử chữ ký HMAC-SHA256 hợp lệ bằng `curl` (sau khi thiết lập `PAYMENT_WEBHOOK_SECRET` trong `.env`):

```bash
PAYLOAD='{"orderCode":"DHP...","status":"Success","amountVnd":99000,"providerTxId":"TX001"}'
SIG=$(printf '%s' "$PAYLOAD" | openssl dgst -sha256 -hmac "$PAYMENT_WEBHOOK_SECRET" | awk '{print $2}')

curl -X POST http://localhost:3000/api/payments/webhook \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Signature: $SIG" \
  -d "$PAYLOAD"
```

- Khi `status = "Success"` và khớp số tiền (`amountVnd`), hệ thống tự động cập nhật giao dịch sang `Success`, tạo/cộng dồn thời hạn trong bảng `subscriptions`, nâng vai trò user lên `VIP` và ghi `audit_logs`.
- Khi gói hết hạn, backend tự động kiểm tra `expires_at` ở mọi yêu cầu xác thực và thu hồi quyền `VIP` về `FREE`.
