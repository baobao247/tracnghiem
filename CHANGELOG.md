# Changelog — Luyện Trắc Nghiệm Pro

## [4.1.0] - 2026-12-15 (Impeccable Exam UI Craft & Contrast Polish)
- **Khắc phục 100% cảnh báo Impeccable trên cả 2 tab nhập đề & phòng thi:**
  - Chuyển hệ font sang **Be Vietnam Pro** (tiếng Việt rõ dấu), **Bricolage Grotesque** (tiêu đề) và **JetBrains Mono** (mã câu, đồng hồ, thống kê).
  - Tách bạch token màu chữ (`--primary`, `--success`, `--danger`) với màu nền nút đặc (`--primary-solid: #0369a1`, `--success-solid: #047857`, `--danger-solid: #be123c`) để chữ trắng `#ffffff` trên `button.input-tab.active`, `#startQuizBtn`, `#processBtn` và thanh tiến độ đạt chuẩn WCAG AA (`≥ 5.4:1`–`7.5:1`) ở cả Light/Dark mode; bỏ toàn bộ gradient và nền radial tím/indigo.
  - Phẳng hóa cấu trúc thẻ lồng (`#dropzone`, `.sample-box`, `.opt-check`, `.opt-select-row`, `.preview-list`) và bỏ sọc viền trái (`side-tab`) ở màn hình làm bài/xem lại, nâng độ tương phản placeholder lên `100%` (`opacity: 1`), nâng `.opt-check .desc` đạt `12px`, bổ sung hỗ trợ `?tab=file|paste` & `?theme=light|dark`.
  - **Sửa lỗi Parser v4 (`quiz-parser.js`):** Khóa nhận diện câu Đúng/Sai THPT (`RE_TF_LINE`) chỉ khớp chữ thường `a-d` (không để `/i` cướp nhầm đáp án trắc nghiệm `*A.`), đồng thời hỗ trợ cả ký hiệu `*Đ` / `*S` đứng ngay sau `a)` (như đề mẫu `Kiến thức & Đúng/Sai` và phần trợ giúp).

---

## [4.0.0] - 2026-12-01 (Meta 2026 Parser v4 & Exam Room Rebuild)
### Sửa lỗi nghiêm trọng (P0)
- **Sửa Stale Closure `#startQuizBtn`**: Chuyển sang đọc trực tiếp từ bộ nhớ đề mới nhất vừa phân tích (nạp đề thứ 2 không còn chạy lại đề thứ 1).
- **Hiển thị lại thanh `#reviewFilterBar`**: Lọc nhanh Tất cả / Câu sai / Câu đúng / Bỏ trống / Cắm cờ ngay sau khi nộp bài.
- **Chống rò rỉ sự kiện & Nộp bài đúp**: Giữ duy nhất 1 delegated listener trên `#questionsContainer` và khóa nút Nộp bài sau khi chấm.
- **Chống XSS trong `toast()`**: Thay `innerHTML` bằng DOM `textContent`.
- **Sửa dữ liệu mẫu sai lệch**: Sửa đáp án thủ đô Việt Nam thành `*A. Hà Nội` và cập nhật độ cao Fansipan chuẩn 2019 (`3.147,3 m`).
- **Sửa Ôn lại câu sai & Phím tắt**: Loại bỏ câu lỗi khỏi danh sách ôn lại mà vẫn bảo toàn đề gốc (`fullExamQuestions`); phím `1-9` bám đúng câu đang xem thay vì nhảy nhầm về Câu 1; thêm nút mở lại Bản đồ câu hỏi sau khi thu gọn.

### Nâng cấp chuẩn 2026
- **Parser v4 thông minh**:
  - Tự động nhận diện đáp án **in đậm / gạch chân** khi đọc file `.docx` qua `mammoth.convertToHtml` + `DOMParser`.
  - Hỗ trợ phương án viết ngang cùng dòng (`A. ... B. ... C. ... D. ...`), phương án nhiều dòng, dòng `Giải thích:`, và **Bảng đáp án cuối file (`1A 2B 3C...`)**.
  - Hỗ trợ định dạng **Câu hỏi Đúng/Sai 4 ý (THPT 2025)**.
  - Mở rộng đọc thêm file `.txt`, `.md`, `.json`; lazy-load `Mammoth` và `PDF.js 3.11.174` khi cần.
- **Phòng thi thực chiến**: Đồng hồ đếm ngược (15/30/45/50/90 phút + cảnh báo 5 phút cuối + tự nộp khi hết giờ), Cắm cờ câu phân vân (`F`), Chế độ Tập trung (1 câu/trang), Kho đề cục bộ & Lịch sử điểm thi.
- **Web Platform & PWA**: Zero-FOUC `color-scheme`, native `<dialog closedby="any">`, icon SVG nội tuyến, `IntersectionObserver` cho bản đồ câu hỏi `O(1)`, `manifest.webmanifest` và `sw.js`.
