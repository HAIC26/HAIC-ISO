# Cài đặt Firebase (gói Spark miễn phí)

1. Vào https://console.firebase.google.com → **Create a project** (ví dụ `haic-iso`). Google Analytics: tắt. **Không** nâng lên gói Blaze.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**
3. **Authentication → Settings → User actions**: **bỏ chọn "Enable create (sign-up)"** để tắt tự đăng ký.
4. **Authentication → Settings → Authorized domains → Add domain**: `<tên-github>.github.io`.
5. **Build → Firestore Database → Create database** → *production mode* → vùng `asia-southeast1` (Singapore). Vùng không đổi được về sau.
6. **Project settings (bánh răng) → General → Your apps → Web (`</>`)** → đặt tên, không cần Hosting. Ghi lại:

| firebaseConfig | Biến môi trường |
|---|---|
| apiKey | `VITE_FIREBASE_API_KEY` |
| authDomain | `VITE_FIREBASE_AUTH_DOMAIN` |
| projectId | `VITE_FIREBASE_PROJECT_ID` |
| appId | `VITE_FIREBASE_APP_ID` |

Các giá trị này là định danh công khai, không phải mật khẩu; bảo mật nằm ở Security Rules và Worker. Ứng dụng **không** dùng Firebase Storage hay Cloud Functions.
