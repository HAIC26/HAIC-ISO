# ISO – Hệ thống quản lý tài liệu ISO

React + TypeScript + Vite + Tailwind · Firestore · Firebase Auth (chỉ Admin) · Cloudflare Workers + Workers KV · GitHub Pages.

## Đọc trước khi cài (quan trọng)

1. **Tài liệu đã "Xuất bản" là công khai với bất kỳ ai có đường link**, không cần đăng nhập (đúng theo yêu cầu người dùng thường không cần tài khoản). Đừng xuất bản tài liệu mật.
2. **Kho tệp là Workers KV (không cần thẻ):** miễn phí 1 GB, tệp tối đa 25 MB, thay đổi có thể trễ khoảng 1 phút. Xem [FREE_TIER_USAGE_GUIDE.md](FREE_TIER_USAGE_GUIDE.md).
3. GitHub Pages gói miễn phí yêu cầu repository **public**. Mã nguồn sẽ công khai; khoá bí mật không nằm trong mã.

## Thứ tự cài đặt

| Bước | Tài liệu |
|---|---|
| 0 | Cài [Node.js 22 LTS](https://nodejs.org) và [Git](https://git-scm.com) (hoặc GitHub Desktop) |
| 1 | [FIREBASE_SETUP.md](FIREBASE_SETUP.md) – tạo dự án, đăng nhập, Firestore |
| 2 | [FIRESTORE_SECURITY_RULES.md](FIRESTORE_SECURITY_RULES.md) – dán luật bảo mật |
| 3 | [ADMIN_INITIALIZATION.md](ADMIN_INITIALIZATION.md) – cấp quyền Admin |
| 4 | [CLOUDFLARE_KV_SETUP.md](CLOUDFLARE_KV_SETUP.md) – tạo kho tệp |
| 5 | [CLOUDFLARE_WORKER_SETUP.md](CLOUDFLARE_WORKER_SETUP.md) – deploy API |
| 6 | [GITHUB_PAGES_DEPLOYMENT.md](GITHUB_PAGES_DEPLOYMENT.md) – đưa web lên |
| 7 | [HUONG_DAN_SU_DUNG.md](HUONG_DAN_SU_DUNG.md) – sử dụng |

## Cấu trúc

```
src/                 Giao diện React
worker/              Cloudflare Worker (API tệp) + test
scripts/set-admin.mjs Cấp quyền Admin (chạy trên máy anh)
firestore.rules      Luật bảo mật
tests/rules/         Test luật bảo mật (emulator)
.github/workflows/   Tự động test và deploy
```

## Chạy thử trên máy

```bash
npm ci
cp .env.example .env.local     # Windows: copy .env.example .env.local  → điền giá trị
npm run dev                    # http://localhost:5173
```

## Dữ liệu

`documents` giữ thông tin và bản đang công khai; `document_versions` (chỉ Admin) giữ mọi phiên bản và metadata tệp: `documentId, storageProvider, objectKey, originalFileName, mimeType, fileSize, revision, uploadedAt, uploadedBy, visibility, publishedAt`. Bảng con (`procedure_steps`, `checklist_sections`, `checklist_items`, `related_documents`) sao chép `status` của bản cha để luật bảo mật kiểm tra từng bản ghi. Không lưu tệp trong Firestore. Truy vấn chỉ dùng lọc bằng nên không cần composite index.

Khoá KV: `private/{documentId}/{uuid}-{tên}` ↔ `published/...`. Logo cũng đi qua `published/company-logo/`. Hai thư mục `company/`, `thumbnails/` trong đặc tả chưa dùng.

## Kiểm thử

| Nội dung | Tình trạng khi bàn giao |
|---|---|
| Worker: token sai/hết hạn, không phải admin, public/private, upload, publish/unpublish, xoá, Range, CORS, giới hạn dung lượng | Đã chạy, 14/14 đạt (`cd worker && npm test`) |
| Giao diện trên Chromium: đăng nhập, phiên bản, tải nhiều tệp, xem PDF khổ điện thoại, giữ theme/ngôn ngữ | Đã chạy, dùng Worker thật và **Firebase giả lập trong bộ nhớ** |
| Firestore Security Rules (`tests/rules`) | **Chưa chạy** – xem tab Actions sau lần push đầu (cần Java 21 nếu chạy tại máy) |
| Firebase thật, Cloudflare thật, GitHub Actions, iPhone/Android thật | **Chưa kiểm thử** – dùng danh sách dưới đây |

### Kiểm tra nghiệm thu sau khi cài
- [ ] Cửa sổ ẩn danh xem được nội dung đã xuất bản, không thấy bản nháp
- [ ] Đăng nhập Admin được; tài khoản không có quyền bị báo không phải Admin
- [ ] Tải lên, xuất bản, gỡ xuất bản, tạo phiên bản 02, xoá
- [ ] Sau khi gỡ xuất bản, mở lại link tệp cũ phải báo không tìm thấy
- [ ] `https://<worker>/api/usage` mở trực tiếp phải trả 401
- [ ] Xem PDF trên điện thoại; đổi theme/ngôn ngữ rồi tải lại trang

## Giới hạn đã biết
- Đặc tả ban đầu dùng R2; đã đổi sang Workers KV vì không có thẻ đăng ký R2.
- KV đồng bộ có độ trễ (khoảng 1 phút hoặc hơn) sau khi tải lên, xuất bản, gỡ, xoá.
- Word/Excel/PowerPoint chỉ tải về, không xem trước.
- Đánh dấu checklist chỉ lưu trên trình duyệt người dùng (không ghi nhận tập trung).
- Thu hồi quyền Admin có hiệu lực với Worker/Firestore sau tối đa khoảng 1 giờ (thời hạn token).
- Nếu mất mạng giữa lúc tải lên/xuất bản, có thể còn tệp thừa trong KV; bấm thao tác lại, hoặc so sánh "Đo dung lượng kho" với số tệp.
