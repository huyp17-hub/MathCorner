# THIẾT KẾ LẠI GIAO DIỆN — cho đỡ trống

> Dành cho Claude Code. Đọc cùng `CLAUDE.md` (bảng màu, font, token đã chốt ở mục "Thiết kế giao diện").
> Mục tiêu: các trang hiện tại (VD `/student`, trang lớp "Toán 10", `/teacher/classes`) đang **một cột hẹp, thẻ trắng lẻ loi giữa nền trơn, nhiều khoảng trống không có thông tin**.
> Làm lại để mỗi màn hình **có đủ thông tin hữu ích, bố cục cân, nền có chiều sâu** — nhưng **không thêm dữ liệu giả, không nhồi trang trí**.
> Phần **pet chưa làm** (để sau).

Ảnh mẫu (người dùng xuất từ bảng thiết kế vào `design/mau/`):
| File | Màn |
|---|---|
| `trang-chu-hs.png` | Trang chủ học sinh – làm lại |
| `lop-hoc-hs.png` | Trang lớp của học sinh (tab Bài tập / Bài học / Điểm danh / Bảng điểm) |
| `bai-hoc-gv.png` | Quản lý bài học (giáo viên) |
Có ảnh thì làm **đúng bố cục ảnh**; màu/font theo `CLAUDE.md`. Không có ảnh thì làm theo mô tả dưới đây.

---

## 1. Vì sao đang trống — và cách sửa chung

| Vấn đề hiện tại | Cách sửa |
|---|---|
| Nội dung một cột hẹp ở giữa, hai bên trống | Khung rộng tối đa **1200px**, trên máy tính chia **2 cột**: cột chính `minmax(0,1fr)` + cột phụ **360px** (gap 28px). Dưới 1024px cột phụ xuống dưới. |
| Nền trơn một màu, thẻ trắng "trôi" | Nền `cham-bi` + **dải màu vai trò ở đầu trang** (cao ~320px, gradient từ màu vai trò → trong suốt). Học sinh `#FFF1EC`, giáo viên `#E8EFE8`, phụ huynh `#EFEDF4`. |
| Lời chào nhỏ, không có tiêu đề rõ | Mỗi trang có **khối đầu trang**: dòng viết tay nhỏ (Patrick Hand, màu `#E8655A`) + **H1 to 36–40px** + một dòng tóm tắt có số liệu thật ("Bạn còn **1 bài** cần làm · hạn gần nhất **01/12**"). |
| Ô điều hướng to chiếm chỗ (lặp lại menu) | Bỏ các ô chỉ để điều hướng. Thay bằng **ô số liệu** (chuyên cần, buổi đã học, điểm TB…) — vừa lấp chỗ vừa có ích. |
| Thẻ bài tập chỉ có tên + nút | Thẻ đủ thông tin: icon loại bài, nhãn (môn · loại · số câu), nhãn hạn ("Còn 7 ngày"), tên bài to, hạn nộp đầy đủ, **thanh tiến độ** x/y câu, **một nút chính** rõ ("Làm tiếp" / "Bắt đầu" / "Xem điểm"). Cả thẻ bấm được. |
| Danh sách rỗng hiện khoảng trắng | **Empty state** có khung viền đứt, chữ viết tay + một câu hướng dẫn (mục 5). Không bao giờ để trắng. |
| Tab to, kéo dài hết chiều ngang | Tab dạng **viên thuốc gọn** (rộng tối đa ~620px), có **số đếm** trong nhãn: "Bài tập · 1", "Bài học · 7". |

---

## 2. Khung chung cho mọi trang trong app

```
<NenTrangTri kieu="cham-bi" />            // lớp nền cố định
<HeaderApp />                              // logo + menu viên thuốc + avatar/tên/vai trò + nút đăng xuất
<DaiDauTrang vaiTro="student" />           // dải gradient màu vai trò, absolute, cao 320px, sau nội dung
<main class="max-w-[1200px] mx-auto px-8 pt-10 pb-16">
  <KhoiDauTrang />                         // chữ viết tay + H1 + dòng tóm tắt (+ huy hiệu bên phải nếu có)
  <div class="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-7 mt-8">
    <CotChinh />  <CotPhu />
  </div>
</main>
```

- **Header:** nền `rgba(253,252,248,.85)` + `backdrop-blur`, viền dưới `#EFE9E0`. Menu là các viên thuốc cao 44px, mục đang chọn nền `#FFE4E1` (học sinh) / `#E8EFE8` (giáo viên) / `#EFEDF4` (phụ huynh). Bên phải: avatar tròn chữ cái đầu (nền màu vai trò, viền trắng 2px) + tên + dòng phụ "Học sinh · Toán 10".
- **Thẻ:** `rounded-[2rem]`, nền trắng, bóng `0 4px 20px -2px rgba(0,0,0,.05)`, padding 24–28px. Hover (thẻ bấm được): nhấc 2px + bóng `0 14px 30px -12px rgba(41,37,36,.18)`.
- **Thẻ nhấn mạnh** (việc quan trọng nhất trên trang): thêm viền `2px #FFE4E1`.
- **Ô số liệu:** nền màu nhạt (sage / peach / lavender luân phiên), bo 24px, nhãn 13px đậm → số 30px đậm 800 `tabular-nums` → dòng phụ 13px màu `#6B625C`.
- **Ghi chú của giáo viên:** nền `#FFF8E7`, viền `#F5E6C4`, nhãn "Lời nhắn của cô" 13px `#8A5A00`, nội dung Patrick Hand 21px. Chỉ hiện khi giáo viên có nhập lời nhắn.
- **Hiệu ứng vào trang:** các khối hiện dần lần lượt (opacity + dịch lên 16px, 0.55s, mỗi khối trễ 50ms). Tắt khi `prefers-reduced-motion`.

---

## 3. Từng trang

### 3.1 Trang chủ học sinh `/student`  (mẫu `trang-chu-hs.png`)
**Khối đầu trang:** "Chào buổi tối," (viết tay, theo giờ) + H1 họ tên + "Bạn còn **n bài** cần làm · hạn gần nhất **dd/MM**". Bên phải: huy hiệu viên thuốc trắng có icon lửa — "**4 buổi** liên tiếp đi học đầy đủ" (tính từ `attendance`).

**Cột chính**
1. **Thẻ "Tuần này"** — dải 7 ô (T2→CN), ô hôm nay nền san hô; mỗi ô có chấm trạng thái: xanh lá = đã đi học, lam = có lớp (chưa tới), đỏ nhạt = vắng; chú thích nhỏ góc phải.
2. **"Bài tập"** + tab viên thuốc **Cần làm · n / Đã nộp · n** (chuyển tab tại chỗ).
   - Cần làm: các thẻ bài theo khuôn mục 1, sắp theo hạn gần nhất; bài đang làm hiện tiến độ và nút **Làm tiếp**.
   - Đã nộp: thẻ gọn hơn có điểm (nếu đã chấm) hoặc nhãn "Đã nộp".

**Cột phụ (360px)**
1. Lưới 2×2 ô số liệu: **Buổi đã học** (tháng này, "còn x buổi"), **Chuyên cần** (%), **Điểm trung bình** (chiếm 2 cột; chưa có điểm thì "—" + "chưa có bài được chấm"). Nếu lớp tính học phí theo gói: thay một ô bằng **Buổi còn lại trong gói** (từ `tuition_summary`).
2. **Điểm danh tháng này** — lưới ô vuông 36px mỗi buổi, màu theo trạng thái (có `title` "dd/MM · Có mặt"), link "Xem hết"; dòng lịch học bên dưới.
3. **Lời nhắn của cô** (nếu có).

### 3.2 Trang lớp của học sinh `/student/classes/:id`  (mẫu `lop-hoc-hs.png`)
- Link quay lại "‹ Danh sách lớp" (viên thuốc, 44px).
- **Thẻ thông tin lớp** nền sage `#E8EFE8`, bo 32px: chữ viết tay "Lớp của bạn" + H1 tên lớp; hàng thông tin có icon trong ô trắng mờ: **Giáo viên**, **Lịch học**, **Phòng/ghi chú**. Bên phải 2 ô trắng: "**0/1** bài đã nộp", "**90%** chuyên cần".
- **Tab gọn có số đếm:** Bài tập · n | Bài học · n | Điểm danh · n | Bảng điểm.
- Lưới 2 cột như mục 2:
  - **Bài tập:** nhóm "Đang mở" (thẻ đầy đủ: nhãn loại + "Đang làm", tên, 3 cột *Hạn nộp · Còn lại · Đã làm*, thanh tiến độ, nút **Làm tiếp** + chú thích "Bài được lưu tự động") và nhóm "Đã nộp" (empty state nếu rỗng).
  - **Bài học:** theo mục 3c của `CLAUDE.md` (ô tìm không dấu, chip chương, nhóm theo chương, dòng file có nhãn màu).
  - **Điểm danh:** danh sách buổi, mỗi dòng "dd/MM · Thứ · giờ" + nhãn trạng thái.
  - **Bảng điểm:** bảng điểm từng bài; rỗng → empty state.
  - Cột phụ: **Buổi học tiếp theo** (thứ, ngày to 26px + giờ, phòng) và **Lời nhắn của cô**.

### 3.3 Danh sách lớp của giáo viên `/teacher/classes`
Đang là danh sách thưa → đổi thành **lưới thẻ lớp** (2 cột máy tính, 1 cột điện thoại):
- Khối đầu trang: "Các lớp của bạn" + nút san hô **+ Tạo lớp** bên phải; dòng tóm tắt "3 lớp · 42 học sinh · **5 bài chờ chấm**".
- Mỗi **thẻ lớp**: dải màu nhỏ đầu thẻ (sage) + tên lớp to + môn/năm học; hàng 4 số nhỏ: **Học sinh**, **Buổi tiếp theo** (thứ, giờ), **Chờ chấm**, **Sắp hết gói** (đỏ nhạt nếu > 0); hàng nút: **Điểm danh hôm nay** (san hô, chỉ hiện nếu hôm nay có lịch) · Bài tập · Bài học · Học phí; góc phải mã lớp + nút sao chép.
- Thẻ cuối là ô **"+ Tạo lớp mới"** viền đứt (đỡ trống khi mới có 1 lớp).
- Cột phụ (máy tính): **Hôm nay** (danh sách buổi học hôm nay, nút điểm danh), **Việc cần làm** (bài chờ chấm, học sinh vắng nhiều, sắp hết gói — mỗi dòng có link).

### 3.4 Chi tiết lớp của giáo viên `/teacher/classes/:id`
- Thẻ thông tin lớp nền sage như 3.2 nhưng có thêm: mã lớp (sao chép, tạo lại), số học sinh, nút **Điểm danh hôm nay**.
- Tab: Học sinh · n | Bài tập · n | Bài học · n | Điểm danh | Học phí | Bảng điểm.
- Tab Bài học theo mẫu `bai-hoc-gv.png`: danh sách bài theo chương (kéo thả) bên trái 400px, khung sửa bên phải (vùng kéo thả file, nút "Thêm link", "Lưu" / "Đăng cho học sinh").

### 3.5 Trang chủ phụ huynh `/parent`
- Dải đầu trang lavender; khối đầu: "Chào anh/chị," + H1 tên phụ huynh; ô chọn con (nếu nhiều con) dạng viên thuốc có avatar.
- Mỗi con một **thẻ tóm tắt**: bài sắp hạn chưa nộp (nổi bật đỏ nhạt nếu quá hạn), điểm gần đây, chuyên cần tháng, buổi còn lại (gói).
- Cột phụ: lịch học tuần này, lời nhắn của giáo viên.

---

## 4. Lớp trang trí "vừa đủ" (đỡ trống nhưng không rối)
Áp dụng ngay ở bước này (không chờ bước 8):
1. **Nền:** `cham-bi` toàn app + dải màu vai trò đầu trang (mục 2).
2. **Chữ viết tay** chỉ ở: dòng chào, nhãn nhỏ trên H1, lời nhắn giáo viên, tiêu đề empty state.
3. **Icon trong ô màu** ở đầu mỗi thẻ (56×56, bo 18px, nền nhạt cùng màu loại) — thẻ không còn trơ.
4. **Nhãn viên thuốc** cho mọi thông tin phân loại (môn, loại bài, trạng thái, hạn).
5. **Không** thêm: hoạ tiết sau chữ, blob mờ trong trang dữ liệu, hình minh hoạ lớn, số liệu bịa cho "đầy".
6. Ưu tiên giữ khoảng thở: khoảng cách giữa khối 24–28px; chiều rộng đoạn văn ≤ 640px.

---

## 5. Empty state (chữ chuẩn)
Khung: viền đứt `2px dashed #E7E0D6`, nền trắng 60%, bo 32px, padding 40–48px, canh giữa; tiêu đề Patrick Hand 24px `#6B625C`; dòng phụ 14–15px.

| Chỗ | Tiêu đề | Dòng phụ |
|---|---|---|
| Bài cần làm rỗng | Hết bài rồi, nghỉ ngơi chút nhé! | Bài mới của cô sẽ hiện ở đây. |
| Đã nộp rỗng | Chưa có bài nào được nộp | Nộp xong, điểm và lời giải sẽ hiện ở đây. |
| Bảng điểm rỗng | Chưa có điểm | Điểm của từng bài sẽ được xếp ở đây sau khi chấm. |
| Bài học rỗng (HS) | Cô chưa đăng bài học nào | Tài liệu lí thuyết sẽ được đăng ở đây. |
| Tìm bài học không ra | Không thấy bài nào khớp "…" | Thử từ khoá ngắn hơn, hoặc chọn "Tất cả". |
| GV chưa có lớp | Tạo lớp đầu tiên của bạn | Nút **+ Tạo lớp** ngay trong khung. |
| GV lớp chưa có học sinh | Lớp chưa có học sinh | Mã lớp to + nút sao chép + "Thêm học sinh". |

---

## 6. Trên điện thoại (< 768px)
- Một cột; cột phụ xuống cuối trang (riêng ô số liệu đưa lên ngay dưới khối đầu trang, dạng hàng cuộn ngang).
- Menu thành **thanh điều hướng dưới** dạng viên thuốc nổi (đã có trong CLAUDE.md).
- H1 28px; thẻ padding 20px; nút chính rộng 100% trong thẻ bài.
- Tab cuộn ngang được, không xuống dòng.

---

## 7. Lấy dữ liệu (không thêm bảng mới)
| Khối | Nguồn |
|---|---|
| Bài cần làm / đã nộp, tiến độ x/y câu | `assignments` + `submissions` (+ đếm `answers` của submission đang làm) |
| Dải tuần, lưới điểm danh, chuyên cần, chuỗi buổi | `class_sessions` + `attendance` |
| Buổi còn lại trong gói | `rpc('tuition_summary', { p_class_id, p_month })` |
| Điểm TB, bảng điểm | `submissions.score / max_score` (status `graded`) |
| Bài học | `lessons` + `lesson_files` (migration 0009) |
| Lời nhắn của cô | **chưa có cột** → nếu làm thì thêm migration `0010`: `classes.teacher_note text` (giáo viên sửa trong trang lớp). Chưa có thì ẩn khối. |
| Lịch học, phòng | **chưa có cột** → nếu cần thêm vào `0010`: `classes.schedule_text text`, `classes.room text`. Chưa có thì ẩn dòng đó. |

Tạo hook dùng chung `useStudentOverview()` / `useClassOverview(classId)` gom các truy vấn, có skeleton khi tải.

---

## 8. Thứ tự làm & tiêu chí xong
1. `HeaderApp`, `DaiDauTrang`, `KhoiDauTrang`, `OSoLieu`, `TheBaiTap`, `EmptyState`, `TabVienThuoc` trong `src/components/` (cập nhật `/styleguide`).
2. Trang chủ học sinh → trang lớp học sinh → danh sách lớp giáo viên → chi tiết lớp giáo viên → trang chủ phụ huynh.
3. Migration `0010` chỉ khi người dùng đồng ý thêm lời nhắn/lịch học.

Xong khi:
- [ ] Ở 1440px không còn khoảng trống > 1/3 chiều ngang mà không có nội dung.
- [ ] Mọi danh sách rỗng đều có empty state.
- [ ] Không có số liệu giả; khối nào chưa có dữ liệu thì ẩn hoặc hiện "—" + lý do.
- [ ] Tương phản AA, vùng bấm ≥ 44px, có focus ring `#E8655A`.
- [ ] `npm run build` + `npm run lint` sạch; dừng lại cho người dùng duyệt.
