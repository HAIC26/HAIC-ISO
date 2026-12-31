# Cấp quyền Admin (chỉ làm một lần, trên máy của anh)

1. Firebase Console → **Authentication → Users → Add user**: nhập email và mật khẩu mạnh.
2. **Project settings → Service accounts → Generate new private key** → lưu tệp `.json` **ở ngoài thư mục dự án** (ví dụ `D:\keys\iso.json`).
3. Chạy:
```bash
cd scripts
npm ci
node set-admin.mjs "D:\keys\iso.json" admin@congty.com
```
4. Đăng nhập lại trên web (nếu đang đăng nhập thì đăng xuất trước).
5. **Xoá tệp khoá** sau khi xong: ai có tệp này sẽ toàn quyền dự án Firebase. Không gửi qua chat/email, không đưa lên GitHub. Nếu lỡ lộ: Google Cloud Console → IAM → Service Accounts → Keys → xoá khoá đó.

Thêm Admin khác: lặp lại bước 1 và 3. Gỡ quyền: thêm `--remove` vào cuối lệnh.
