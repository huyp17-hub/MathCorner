# Lớp học — Bài tập & Điểm danh

Web app cho giáo viên giao bài tập, điểm danh; học sinh làm bài; phụ huynh theo dõi việc học của con.

**Công nghệ:** React + Vite + TypeScript, Tailwind CSS, React Router, Supabase.

## Chạy local

Yêu cầu: Node.js 20 trở lên.

```bash
npm install
cp .env.example .env.local   # Windows: copy .env.example .env.local
# điền VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY (Supabase → Project Settings → API)
npm run dev
```

Mở http://localhost:5173.

> Chỉ dùng **anon key** ở frontend. Không bao giờ đưa `service_role` key vào `.env.local` hay code.

## Lệnh

| Lệnh | Mô tả |
|---|---|
| `npm run dev` | Chạy môi trường phát triển |
| `npm run build` | Kiểm tra kiểu và build bản production vào `dist/` |
| `npm run lint` | Kiểm tra code bằng oxlint |
| `npm run test:db` | Chạy migration + seed + test RLS trên PGlite (không cần Docker/Supabase) |
| `npm run preview` | Xem thử bản build |

## Cài đặt Supabase

### 1. Tạo project
1. Đăng nhập https://supabase.com → **New project**. Chọn region gần Việt Nam (ví dụ Singapore).
2. Lưu lại **mật khẩu database**.
3. Vào **Project Settings → API**, chép **Project URL** và **anon public key** vào `.env.local`.

### 2. Chạy migration

**Cách A — Supabase CLI (khuyên dùng):**

```bash
npx supabase login
npx supabase init                         # chỉ lần đầu, tạo supabase/config.toml
npx supabase link --project-ref <project-ref>   # project-ref nằm trong URL dashboard
npx supabase db push                      # áp dụng supabase/migrations/*
```

**Cách B — SQL Editor:** mở **SQL Editor** trên dashboard, lần lượt dán và chạy từng file trong
`supabase/migrations/` theo thứ tự tên file.

### 3. Deploy Edge Function `manage-students`

Cần cho chức năng **giáo viên tạo tài khoản học sinh hàng loạt** và **đặt lại mật khẩu học sinh**
(phải dùng quyền quản trị Auth nên chạy trên server Supabase, không chạy ở trình duyệt):

```bash
npx supabase functions deploy manage-students
```

Function tự dùng `SUPABASE_SERVICE_ROLE_KEY` có sẵn trên server — không cần (và không được) đưa key
này vào `.env.local`.

Học sinh được giáo viên tạo tài khoản mà không có email sẽ đăng nhập bằng **tên đăng nhập** (ví dụ
`hsab12cd`); trong Supabase Auth tài khoản này có email dạng `hsab12cd@hocsinh.local`. Giáo viên chỉ đặt
lại mật khẩu được cho loại tài khoản này, không cho tài khoản dùng email thật của học sinh.

### 4. Dữ liệu mẫu (chỉ cho môi trường thử nghiệm)

Dán nội dung `supabase/seed.sql` vào SQL Editor và chạy. Tài khoản mẫu (mật khẩu `matkhau123`):

| Vai trò | Email |
|---|---|
| Giáo viên | `gv@example.com` |
| Học sinh | `hs1@example.com` … `hs5@example.com` |
| Phụ huynh | `ph1@example.com` (con: hs1, hs2), `ph2@example.com` (con: hs3) |

Mã lớp mẫu: `TOAN10`.

> ⚠️ **Không chạy seed trên project production** — mật khẩu mẫu ai cũng biết.

### 5. Kiểm tra phân quyền (RLS)

Dán `supabase/tests/rls_test.sql` vào SQL Editor và chạy (cần đã có seed). Script chạy trong một
transaction rồi `ROLLBACK`, không để lại dữ liệu. Thành công khi thấy dòng `TẤT CẢ TEST RLS ĐỀU PASS`.

### 6. Cấu hình Auth
**Authentication → URL Configuration**: đặt **Site URL** là địa chỉ web (ví dụ `http://localhost:5173`
khi chạy local, domain Vercel khi deploy). Nếu muốn đăng ký xong dùng được ngay, tắt
**Authentication → Providers → Email → Confirm email**.

## Ghi chú bảo mật (cho người phát triển)

- Quyền truy cập dữ liệu nằm hoàn toàn ở RLS trong `supabase/migrations/`. Route guard ở frontend
  chỉ để điều hướng giao diện.
- Vai trò người dùng lấy từ bảng `profiles` (tạo bởi trigger khi đăng ký), **không** lấy từ
  `user_metadata` vì client tự sửa được.
- Bảng mới trong migration sau phải: `enable row level security`, `revoke all ... from anon`, và
  thêm test vào `supabase/tests/rls_test.sql`.
- Cột `profiles.parent_link_code` không đọc trực tiếp được; dùng RPC `my_parent_link_code()` (học
  sinh) hoặc `class_parent_link_codes(class_id)` (giáo viên). Khi đọc `profiles` phải liệt kê cột
  (`PROFILE_COLUMNS`), không dùng `select('*')`.
- Học sinh đọc đáp án qua view `choices_public` (không có `is_correct`); phụ huynh đọc bài nộp qua
  view `parent_submission_summary`.

## Cấu trúc thư mục

```
src/
  lib/           # supabase client, types, định dạng ngày giờ, thông báo lỗi
  hooks/         # useAuth, ...
  components/    # layout, UI dùng chung
  pages/         # auth/, teacher/, student/, parent/
  routes.tsx     # route bảo vệ theo vai trò
```

## Deploy Vercel

Sẽ được bổ sung ở bước hoàn thiện.
