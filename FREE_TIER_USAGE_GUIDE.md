# Hạn mức miễn phí (tham khảo, kiểm tra lại trang chính thức vì có thể thay đổi)

| Dịch vụ | Miễn phí | Khi vượt |
|---|---|---|
| Firestore (Spark) | 1 GiB; 50.000 đọc, 20.000 ghi, 20.000 xoá mỗi ngày | Từ chối yêu cầu, ứng dụng báo đã chạm giới hạn |
| Workers Free | 100.000 request/ngày; 10 ms CPU/request | Từ chối yêu cầu |
| Workers KV | 1 GB; mỗi ngày 100.000 đọc, 1.000 ghi, 1.000 xoá, 1.000 liệt kê | Từ chối yêu cầu (gói Free) |
| GitHub Pages | Trang ≤ 1 GB, băng thông mềm 100 GB/tháng | GitHub liên hệ/giới hạn |

Nguồn: https://developers.cloudflare.com/kv/platform/limits/ · https://developers.cloudflare.com/workers/platform/pricing/ · https://firebase.google.com/pricing · https://docs.github.com/pages

## Biện pháp sẵn có
- Worker từ chối tải lên khi kho sẽ vượt `STORAGE_CAP_GB` (0,9 GB). Nhiều lượt tải đồng thời có thể vượt nhẹ.
- Mỗi lần tải lên, xuất bản hoặc gỡ tốn lượt ghi; mỗi lần tải lên và đo dung lượng tốn lượt liệt kê.
- Giới hạn tệp 25 MB; giới hạn tần suất theo IP; dữ liệu công khai được nhớ trong phiên để giảm lượt đọc.
- Không có bước nào tự nâng cấp gói trả phí.

Không ai có thể cam kết mọi mức sử dụng luôn miễn phí. Lưu lượng bất thường (bot) có thể làm hết hạn mức ngày.

## Theo dõi
- Trong app: **Quản trị → Dung lượng lưu trữ** (ước tính; nút "Đo dung lượng kho" đếm tệp thật, nhưng vẫn không phải số tính phí).
- Chính thức: Cloudflare → Storage & Databases → KV, Workers → Metrics, Billing; Firebase Console → Usage and billing.

## Tiết kiệm
Nén PDF trước khi tải; xoá phiên bản nháp không dùng; chỉ xoá phiên bản cũ khi quy định lưu hồ sơ ISO cho phép.
