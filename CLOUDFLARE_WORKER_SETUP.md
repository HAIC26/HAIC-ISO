# Cài đặt Cloudflare Worker (API tệp)

1. Sửa `worker/wrangler.toml`:
```toml
FIREBASE_PROJECT_ID = "haic-iso"
ALLOWED_ORIGINS = "https://tencuaanh.github.io,http://localhost:5173"
```
Origin chỉ gồm giao thức + tên miền: **không** có `/iso-app`, không có dấu `/` cuối, chữ thường.
Khi vận hành thật có thể bỏ `http://localhost:5173`.

Đã làm [CLOUDFLARE_KV_SETUP.md](CLOUDFLARE_KV_SETUP.md) và dán id của kho vào `wrangler.toml`.

2. Deploy:
```bash
cd worker
npm ci
npx wrangler login
npx wrangler deploy
```
Lần đầu Cloudflare có thể hỏi đặt tên miền `workers.dev`. Ghi lại URL, ví dụ `https://iso-file-api.tencuaanh.workers.dev`.

3. Thử: mở `<URL>/api/health` → `{"ok":true,...}`; mở `<URL>/api/usage` → lỗi 401 là đúng.

Nếu deploy báo lỗi ở phần `ratelimits`, xoá 2 khối `[[ratelimits]]` rồi deploy lại (mất giới hạn tần suất, phần còn lại hoạt động bình thường).

## API

| Phương thức | Đường dẫn | Quyền |
|---|---|---|
| GET | /api/health | công khai |
| POST | /api/files/upload | Admin |
| GET | /api/files/public/:objectKey | công khai, chỉ `published/` |
| GET | /api/files/private/:objectKey | Admin |
| POST | /api/files/publish, /api/files/unpublish | Admin |
| DELETE | /api/files/:objectKey | Admin |
| GET | /api/files/metadata/:objectKey | Admin |
| GET | /api/usage | Admin |

Upload gửi nội dung tệp thô, kèm header `Authorization`, `Content-Type`, `X-Document-Id`, `X-File-Name` (đã URL-encode).

## Tham số
`MAX_UPLOAD_MB` (mặc định và tối đa 25) · `STORAGE_CAP_GB` (mặc định 0.9). Sửa xong phải `npx wrangler deploy` lại.

Xem log: `npx wrangler tail`.
