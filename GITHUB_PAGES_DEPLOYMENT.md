# Đưa web lên GitHub Pages

## 1. Đẩy mã nguồn
Tạo repository **public**, ví dụ `iso-app`, không tích tạo README. Giải nén ZIP, rồi trong thư mục `iso-app`:
```bash
git init
git add .
git commit -m "ISO app"
git branch -M main
git remote add origin https://github.com/<tencuaanh>/iso-app.git
git push -u origin main
```
Hoặc dùng GitHub Desktop (**Add local repository → Publish**). **Đừng kéo-thả trên web**: dễ sót thư mục ẩn `.github` nên web sẽ không tự deploy.

Lần chạy tự động đầu tiên có thể báo đỏ vì Pages chưa bật; làm tiếp mục 2–4.

## 2. Bật Pages
Repo → **Settings → Pages → Source = GitHub Actions**.

## 3. Khai báo biến
Repo → **Settings → Secrets and variables → Actions → tab Variables → New repository variable**:

| Tên | Ví dụ |
|---|---|
| VITE_FIREBASE_API_KEY | AIza... |
| VITE_FIREBASE_AUTH_DOMAIN | haic-iso.firebaseapp.com |
| VITE_FIREBASE_PROJECT_ID | haic-iso |
| VITE_FIREBASE_APP_ID | 1:123:web:abc |
| VITE_WORKER_URL | https://iso-file-api.xxx.workers.dev |

## 4. Deploy
**Actions → Deploy to GitHub Pages → Run workflow**. Xong mở `https://<tencuaanh>.github.io/iso-app/`.

Đường dẫn gốc (base path) được tính tự động theo tên repo; `404.html` giúp tải lại trang con không lỗi. Dùng tên miền riêng thì đặt `BASE_PATH=/` trong `deploy.yml` và thêm tên miền vào `ALLOWED_ORIGINS` + Authorized domains.

## Lỗi thường gặp
| Hiện tượng | Cách xử lý |
|---|---|
| "chưa cấu hình / not configured" | Thiếu biến ở mục 3 (phải là Variables); chạy lại workflow |
| "Failed to fetch" khi tải tệp | `ALLOWED_ORIGINS` sai; sửa và deploy lại Worker |
| "Missing or insufficient permissions" | Chưa dán Rules, hoặc chưa đăng nhập lại sau khi cấp Admin |
| Đăng nhập thất bại | Sai mật khẩu, chưa bật Email/Password, hoặc chưa thêm Authorized domain |
| Trang trắng | Kiểm tra Pages Source = GitHub Actions |
