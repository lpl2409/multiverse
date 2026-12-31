# Quy tắc phát triển Game 2D (HTML5 Canvas / JavaScript)

## 1. Cấu trúc & Công nghệ
- Chỉ sử dụng HTML5 Canvas, CSS3 và Vanilla JavaScript (ES6+) thuần — không tự ý cài thêm thư viện ngoài nếu chưa được yêu cầu.
- Tách biệt rõ 3 file: `index.html` (chứa canvas & UI overlay), `style.css` (căn chỉnh, hiệu ứng UI, responsive), `script.js` (toàn bộ logic game).
- Tất cả hình ảnh/âm thanh tùy chỉnh đặt trong thư mục `assets/`. Nếu file chưa tải xong hoặc lỗi, luôn vẽ hình khối dự phòng (fallback) để game không bị crash.

## 2. Vòng lặp Game & Trạng thái (Game Loop & State)
- Luôn sử dụng `requestAnimationFrame` kết hợp với `deltaTime` (được giới hạn mức tối đa, ví dụ `Math.min(dt, 0.05)`) để tốc độ game mượt và đồng nhất trên mọi màn hình.
- Tách riêng 2 hàm: `update(dt)` (xử lý logic, vật lý, va chạm) và `draw(ctx)` (chỉ lo vẽ đồ họa).
- Quản lý rõ 4 trạng thái game: `MENU`, `PLAYING`, `PAUSED`, `GAME_OVER`. Tuyệt đối không để logic chơi tiếp khi đang ở `MENU` hoặc `GAME_OVER`.
- Có nút hoặc phím tắt chơi lại (`Restart`) giúp reset toàn bộ điểm số, vị trí, vận tốc và hiệu ứng về trạng thái ban đầu sạch sẽ.

## 3. Tương tác & Điều khiển (Input & Interaction)
- Hỗ trợ mượt cả bàn phím (mũi tên / WASD / Space), chuột và cảm ứng (touch events) trên điện thoại.
- Tránh để phím Space hoặc phím mũi tên làm cuộn trang trình duyệt (`e.preventDefault()`).
- Vùng tương tác (hitbox) phải khớp hợp lý với hình ảnh hiển thị, có thể chênh nhỏ (hào phóng hơn cho người chơi) để cảm giác điều khiển dễ chịu.

## 4. Hiệu ứng hình ảnh & Cảm giác chơi ("Game Feel")
- Mọi tương tác quan trọng (nhặt vật phẩm, va chạm, ghi điểm, trúng đòn) phải có phản hồi thị giác ngay lập tức:
  - Hệ thống hạt (**particles**): tia sáng, bụi, mảnh vỡ nhỏ tan dần theo thời gian.
  - **Screen shake** (rung nhẹ khung hình trong 0.1–0.2s) khi va chạm mạnh.
  - **Floating text** (chữ/số điểm bay lên và mờ dần).
  - Hiệu ứng **easing** mượt mà khi chuyển cảnh, mở popup hoặc nhấn nút UI.
- Ưu tiên hỗ trợ âm thanh nhẹ bằng **Web Audio API** (tạo tiếng bíp, nổ, ting đơn giản bằng code) để có phản hồi âm thanh ngay mà không phụ thuộc file mp3 ngoài.

## 5. Hiển thị & Tối ưu
- Canvas phải tự co giãn gọn gàng theo kích thước màn hình (không xuất hiện thanh cuộn ngang/dọc), hỗ trợ độ nét cao với `window.devicePixelRatio`.
- Dọn dẹp các đối tượng đã ra khỏi màn hình hoặc hết vòng đời (hạt particle, đạn, chữ bay) khỏi mảng để tránh tụt FPS khi chơi lâu.

## 6. Quy tắc làm việc của AI
- Khi sửa một tính năng mới, không được làm hỏng vòng lặp game, UI hoặc các tính năng cũ đang chạy ổn.
- Sau khi sửa logic va chạm hoặc tính điểm, luôn tự kiểm tra lại các trường hợp biên: nhân vật đi xuyên tường, điểm bị cộng lặp liên tục, hoặc reset game bị sót biến cũ.
- Giải thích ngắn gọn thay đổi bằng tiếng Việt và hướng dẫn cách test nhanh sau mỗi lần cập nhật code.
