# Tạo kho lưu tệp Cloudflare Workers KV (không cần thẻ)

1. Tạo tài khoản tại https://dash.cloudflare.com (gói Workers Free). Không cần đăng ký R2.
2. Trên máy, trong thư mục dự án:
```bash
cd worker
npm ci
npx wrangler login
npx wrangler kv namespace create FILES
```
3. Lệnh in ra một đoạn có `id = "..."`. Chép chuỗi id vào `worker/wrangler.toml`, thay `REPLACE_WITH_KV_NAMESPACE_ID`, giữ `binding = "FILES"`. Nếu được hỏi có tự thêm vào cấu hình không, chọn **No** để tránh bị ghi trùng.

Kho KV không có đường link công khai; mọi truy cập đi qua Worker.

## Đặc điểm cần biết
- Miễn phí: 1 GB; mỗi ngày 100.000 lượt đọc, 1.000 lượt ghi, 1.000 lượt xoá, 1.000 lượt liệt kê.
- Tệp tối đa 25 MB.
- KV đồng bộ chậm giữa các khu vực: sau khi tải lên, xuất bản hoặc gỡ, thay đổi có thể trễ khoảng 1 phút hoặc hơn. Gặp "File not found" ngay sau khi tải lên thì đợi rồi thử lại. Khi cần gỡ gấp, đừng coi là đã ẩn ngay lập tức.

Giới hạn chính thức: https://developers.cloudflare.com/kv/platform/limits/
