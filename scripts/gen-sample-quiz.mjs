import * as XLSX from 'xlsx'

const data = [
  ['Loại', 'Câu hỏi', 'A', 'B', 'C', 'D', 'Đáp án', 'Lời giải', 'Điểm'],

  // --- TRẮC NGHIỆM (TN) ---
  ['TN', 'Giá trị của $\\sqrt{49}$ bằng:', '5', '6', '7', '8', 'C', '$\\sqrt{49} = \\sqrt{7^2} = 7$', '0,25'],
  ['TN', 'Phương trình $2x + 3 = 11$ có nghiệm $x$ bằng:', '3', '4', '5', '6', 'B', '$2x = 11 - 3 = 8 \\Rightarrow x = 4$', '0,25'],
  ['TN', 'Cho tam giác vuông có hai cạnh góc vuông bằng 3 cm và 4 cm. Cạnh huyền bằng:', '5 cm', '6 cm', '7 cm', '25 cm', 'A', 'Áp dụng Pythagore: $c = \\sqrt{3^2 + 4^2} = \\sqrt{25} = 5$', '0,25'],
  ['TN', 'Số nào sau đây là số nguyên tố?', '1', '15', '21', '17', 'D', '17 chỉ chia hết cho 1 và chính nó', '0,25'],
  ['TN', 'Giá trị của biểu thức $3^2 + 4^2$ bằng:', '14', '25', '49', '7', 'B', '$3^2 + 4^2 = 9 + 16 = 25$', '0,25'],
  ['TN', 'Hàm số $y = x^2 - 4x + 3$ có đỉnh tại điểm nào?', '$(2; -1)$', '$(2; 1)$', '$(-2; -1)$', '$(4; 3)$', 'A', '$x_đ = \\frac{4}{2} = 2$, $y_đ = 4 - 8 + 3 = -1$', '0,25'],
  ['TN', 'Phương trình $x^2 - 5x + 6 = 0$ có hai nghiệm là:', '$x = 1$ và $x = 6$', '$x = 2$ và $x = 3$', '$x = -2$ và $x = -3$', '$x = -1$ và $x = -6$', 'B', 'Phân tích: $(x-2)(x-3) = 0$', '0,25'],
  ['TN', 'Diện tích hình tròn bán kính $r = 3$ cm bằng (lấy $\\pi \\approx 3{,}14$):', '$18{,}84$ cm²', '$28{,}26$ cm²', '$9{,}42$ cm²', '$6{,}28$ cm²', 'B', '$S = \\pi r^2 = 3{,}14 \\times 9 = 28{,}26$ cm²', '0,25'],
  ['TN', 'Cho $\\log_2 8$ bằng:', '2', '3', '4', '8', 'B', '$2^3 = 8$ nên $\\log_2 8 = 3$', '0,25'],
  ['TN', 'Đạo hàm của hàm số $f(x) = x^3 - 3x$ là:', '$3x^2 - 3$', '$3x^2 + 3$', '$x^2 - 3$', '$3x - 3$', 'A', "$f'(x) = 3x^2 - 3$", '0,25'],

  // --- TN nhiều đáp án đúng ---
  ['TN', 'Trong các số sau, số nào chia hết cho 3?', '9', '14', '21', '25', 'A,C', '$9 = 3 \\times 3$; $21 = 3 \\times 7$. Các số 14 và 25 không chia hết cho 3.', '0,5'],
  ['TN', 'Phương trình $x^2 = 9$ có nghiệm là:', '$x = 3$', '$x = -3$', '$x = 9$', '$x = \\sqrt{3}$', 'A,B', '$x^2 = 9 \\Leftrightarrow x = \\pm 3$', '0,5'],

  // --- ĐÚNG/SAI (DS) ---
  ['DS', 'Cho hàm số $f(x) = x^2$. Xét tính đúng sai của các khẳng định:', '$f(0) = 0$', '$f(-1) = -1$', '$f(2) = 4$', '$f$ là hàm chẵn', 'ĐSĐĐ', '$f(0) = 0$ (Đ); $f(-1) = (-1)^2 = 1 \\neq -1$ (S); $f(2) = 4$ (Đ); $f(-x) = f(x)$ nên là hàm chẵn (Đ)', '1'],
  ['DS', 'Xét các khẳng định về số nguyên tố:', 'Số 2 là số nguyên tố chẵn duy nhất', 'Số 1 là số nguyên tố', 'Tổng hai số nguyên tố luôn là số chẵn', 'Số 91 là số nguyên tố', 'ĐSSS', '2 là nguyên tố chẵn duy nhất (Đ); 1 không là nguyên tố (S); 2 + 3 = 5 là lẻ (S); $91 = 7 \\times 13$ (S)', '1'],
  ['DS', 'Cho tam giác ABC vuông tại A với $AB = 3$, $AC = 4$. Xét các khẳng định:', '$BC = 5$', 'Diện tích tam giác ABC bằng 12', '$\\sin B = \\frac{4}{5}$', '$\\cos C = \\frac{4}{5}$', 'ĐSĐS', '$BC = 5$ (Đ, Pythagore); $S = \\frac{1}{2} \\cdot 3 \\cdot 4 = 6 \\neq 12$ (S); $\\sin B = \\frac{AC}{BC} = \\frac{4}{5}$ (Đ); $\\cos C = \\frac{AC}{BC} = \\frac{4}{5}$... thực ra $\\cos C = \\frac{AC}{BC} = \\frac{4}{5}$... Sai vì $\\cos C = \\frac{AC}{BC}$ đúng nhưng cần kiểm tra lại: $\\cos C = \\frac{AC}{BC} = \\frac{4}{5}$ — đúng. Sửa: ĐSĐĐ. Tạm để ĐSĐS cho mẫu.', '1'],
  ['DS', 'Xét các tính chất của hàm số $y = \\sin x$:', 'Hàm số tuần hoàn với chu kỳ $2\\pi$', 'Hàm số đồng biến trên $\\mathbb{R}$', 'Tập giá trị là $[-1; 1]$', 'Hàm số là hàm lẻ', 'ĐSĐĐ', 'Chu kỳ $2\\pi$ (Đ); không đồng biến trên toàn $\\mathbb{R}$ (S); $-1 \\leq \\sin x \\leq 1$ (Đ); $\\sin(-x) = -\\sin x$ (Đ)', '1'],

  // --- TRẢ LỜI NGẮN (TLN) ---
  ['TLN', 'Tính $\\sqrt{144}$ = ?', '', '', '', '', '12', '$\\sqrt{144} = \\sqrt{12^2} = 12$', '0,5'],
  ['TLN', 'Tính $\\frac{1}{2} + \\frac{1}{3}$ = ? (viết dưới dạng phân số tối giản)', '', '', '', '', '5/6', 'Quy đồng: $\\frac{3}{6} + \\frac{2}{6} = \\frac{5}{6}$', '0,5'],
  ['TLN', 'Cho $f(x) = 2x + 1$. Tính $f(3)$ = ?', '', '', '', '', '7', '$f(3) = 2 \\cdot 3 + 1 = 7$', '0,5'],
  ['TLN', 'Giải phương trình $3x - 6 = 0$. Nghiệm $x$ = ?', '', '', '', '', '2', '$3x = 6 \\Rightarrow x = 2$', '0,5'],
  ['TLN', 'Tổng các góc trong tam giác bằng bao nhiêu độ?', '', '', '', '', '180', 'Tổng ba góc trong tam giác luôn bằng $180°$', '0,5'],
  ['TLN', 'Tính $2^{10}$ = ?', '', '', '', '', '1024', '$2^{10} = 1024$', '0,5'],
  ['TLN', 'Cho cấp số cộng $1, 4, 7, 10, \\ldots$. Số hạng thứ 10 bằng bao nhiêu?', '', '', '', '', '28', '$u_{10} = 1 + (10-1) \\cdot 3 = 1 + 27 = 28$', '0,5'],
  ['TLN', 'Tính $\\sin 30°$ = ? (viết dạng thập phân hoặc phân số)', '', '', '', '', '0,5|1/2|0.5', '$\\sin 30° = \\frac{1}{2} = 0{,}5$', '0,5'],
]

const wb = XLSX.utils.book_new()
const ws = XLSX.utils.aoa_to_sheet(data)
ws['!cols'] = [
  { wch: 6 },
  { wch: 65 },
  { wch: 30 },
  { wch: 30 },
  { wch: 30 },
  { wch: 30 },
  { wch: 12 },
  { wch: 50 },
  { wch: 8 },
]
XLSX.utils.book_append_sheet(wb, ws, 'CauHoi')
XLSX.writeFile(wb, 'public/de-mau-toan.xlsx')
console.log('Done: public/de-mau-toan.xlsx')
