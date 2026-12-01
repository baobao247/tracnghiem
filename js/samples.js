/* ========== LUYỆN TRẮC NGHIỆM PRO — SAMPLE QUIZZES (ACCURATE FACTS + EXPLANATIONS) ========== */
(function (root) {
  'use strict';

  const SAMPLES = {
    eng: {
      title: 'Tiếng Anh THPT (Chuẩn ngữ pháp)',
      text: `Câu 1: If I _______ you, I would study harder for the upcoming exam.
A. was
B. were
C. had been
D. would be
Đáp án: B
Giải thích: Câu điều kiện loại 2 (trái với thực tế ở hiện tại) dùng "were" cho mọi ngôi.

Câu 2: The bridge was built _______ 1998 by a famous French architect.
A. on
B. at
C. in
D. for
Đáp án: C
Giải thích: Trước năm cụ thể (1998) ta dùng giới từ "in".

Câu 3: She suggested _______ a short break before continuing the project.
A. take
B. taking
C. to take
D. took
Đáp án: B
Giải thích: Cấu trúc "suggest + V-ing" diễn đạt lời đề nghị làm việc gì đó.

Câu 4: Neither Peter nor his friends _______ present at yesterday's meeting.
A. is
B. was
C. are
D. were
Đáp án: D
Giải thích: Với "Neither A nor B", động từ chia theo chủ ngữ gần nhất (his friends — số nhiều) ở quá khứ ("yesterday").

Câu 5: It is essential that every student _______ the regulations carefully.
A. follows
B. follow
C. followed
D. to follow
Đáp án: B
Giải thích: Cấu trúc giả định thức (Subjunctive): "It is essential that + S + V(nguyên thể không to)".`
    },

    web: {
      title: 'Lập trình Web & JavaScript',
      text: `Câu 1: Thẻ HTML nào dùng để tạo một danh sách có thứ tự đánh số?
A. <ul>
B. <ol>
C. <li>
D. <dl>
Đáp án: B
Giải thích: <ol> viết tắt của Ordered List (danh sách có thứ tự), còn <ul> là Unordered List.

Câu 2: Trong CSS Flexbox, thuộc tính nào căn giữa phần tử theo trục chính (main axis)?
A. align-items
B. justify-content
C. text-align
D. align-content
Đáp án: B
Giải thích: justify-content điều khiển căn chỉnh dọc theo main axis, align-items điều khiển cross axis.

Câu 3: Kết quả của biểu thức typeof null trong JavaScript là gì?
A. "null"
B. "undefined"
C. "object"
D. "boolean"
Đáp án: C
Giải thích: Đây là lỗi lịch sử nổi tiếng từ phiên bản đầu tiên của JavaScript vẫn được giữ lại để tương thích ngược.

Câu 4: Cú pháp nào dùng để khai báo biến hằng số không thể gán lại tham chiếu trong JS hiện đại?
A. var
B. let
C. const
D. static
Đáp án: C
Giải thích: const (block-scoped) ngăn việc gán lại (reassignment) biến sau khi khởi tạo.

Câu 5: Giao thức truyền tải web có mã hóa SSL/TLS an toàn có tên viết tắt là:
A. HTTP
B. FTP
C. HTTPS
D. SMTP
Đáp án: C
Giải thích: HTTPS = Hypertext Transfer Protocol Secure.`
    },

    gen: {
      title: 'Kiến thức tổng hợp & Địa lý VN',
      text: `Câu 1: Thủ đô của nước Cộng hòa Xã hội Chủ nghĩa Việt Nam là thành phố nào?
*A. Hà Nội
B. Đà Nẵng
C. TP. Hồ Chí Minh
D. Huế
Giải thích: Hà Nội là thủ đô của nước Việt Nam.

Câu 2: Kim loại nào dẫn điện và dẫn nhiệt tốt nhất ở điều kiện thường?
A. Vàng (Au)   B. Đồng (Cu)   *C. Bạc (Ag)   D. Nhôm (Al)
Giải thích: Bạc (Ag) đứng đầu bảng về độ dẫn điện và dẫn nhiệt ở nhiệt độ phòng.

Câu 3: Tác phẩm "Truyện Kiều" của đại thi hào Nguyễn Du gồm bao nhiêu câu thơ lục bát?
*A. 3.254 câu
B. 3.000 câu
C. 3.148 câu
D. 3.500 câu
Giải thích: Truyện Kiều (Đoạn trường tân thanh) gồm 3.254 câu thơ lục bát.

Câu 4: Đỉnh núi Fansipan — "Nóc nhà Đông Dương" theo số liệu công bố chính thức năm 2019 cao bao nhiêu?
A. 3.143 m
*B. 3.147,3 m
C. 3.150 m
D. 3.140 m
Giải thích: Cục Đo đạc, Bản đồ và Thông tin địa lý Việt Nam công bố độ cao chính xác của Fansipan năm 2019 là 3.147,3 m.

Câu 5: Đánh giá các nhận định sau về Trái Đất và Hệ Mặt Trời (Đúng/Sai):
a) *Đ Sao Mộc là hành tinh lớn nhất trong Hệ Mặt Trời.
b) *S Mặt Trăng tự phát ra ánh sáng nhìn thấy vào ban đêm.
c) *Đ Nước tinh khiết sôi ở 100°C tại áp suất khí quyển tiêu chuẩn (1 atm).
d) *S Trái Đất quay một vòng quanh Mặt Trời mất khoảng 24 giờ.
Giải thích: Mặt Trăng phản chiếu ánh sáng Mặt Trời; Trái Đất tự quay quanh trục mất ~24 giờ và quay quanh Mặt Trời mất ~365,25 ngày.`
    }
  };

  root.TracNghiem = root.TracNghiem || {};
  root.TracNghiem.Samples = SAMPLES;
})(window);
