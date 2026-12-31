# Firestore Security Rules

## Cách 1 – dán trên web (dễ nhất)
Firebase Console → **Firestore Database → Rules** → xoá hết → dán toàn bộ nội dung tệp `firestore.rules` → **Publish**.

## Cách 2 – dòng lệnh
```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore --project <PROJECT_ID>
```

## Luật làm gì

| Dữ liệu | Khách | Admin |
|---|---|---|
| documents, procedures, procedure_steps, work_instructions, checklist_*, standards, related_documents | Đọc bản `published` | Toàn quyền |
| document_categories | Đọc | Toàn quyền |
| company_settings/public, app_settings/public | Đọc | Toàn quyền |
| document_versions | Không | Toàn quyền |
| users | Không | Đọc; chỉ ghi hồ sơ của chính mình, không có trường quyền |
| activity_logs | Không | Đọc, thêm; không sửa/xoá |

Admin = `request.auth.token.admin == true` (Custom Claim). Người dùng không thể tự cấp quyền này. Mọi đường dẫn khác bị chặn.

Lưu ý: Admin đã đăng nhập vẫn sửa được dữ liệu trực tiếp qua SDK, nên chỉ cấp Admin cho người tin cậy.

## Kiểm thử luật (cần Java 21)
```bash
cd tests/rules
npm ci
npm test
```
GitHub Actions (workflow **Tests**) cũng tự chạy bước này.
