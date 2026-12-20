NEXUS — FLOATING AUDIO VISUALIZER (Chrome Extension, Manifest V3)
=================================================================
YÊU CẦU: Google Chrome 116 trở lên (Windows).

CÀI ĐẶT
1. Giải nén file NEXUS.zip vào một thư mục cố định (ví dụ D:\NEXUS). Đừng xóa thư mục này sau khi cài.
2. Mở Chrome, vào:  chrome://extensions/
3. Bật "Developer mode" (góc trên bên phải).
4. Bấm "Load unpacked" và chọn thư mục NEXUS (thư mục chứa manifest.json).
5. (Tùy chọn) Ghim biểu tượng NEXUS lên thanh công cụ.

SỬ DỤNG
1. Mở https://www.youtube.com (hoặc music.youtube.com) và bật một bài nhạc/video.
2. Bấm vào biểu tượng NEXUS ngay trên tab đó, rồi bấm START VISUALIZER.
3. Hologram 4 thành phần (Core, Spectrum, Particles, Energy Rings) hiện nổi trên video. Âm thanh vẫn ra loa bình thường.
4. Thanh nhỏ phía trên overlay: kéo "⠿ NEXUS" để di chuyển (nhấp đúp = đặt lại vị trí), "–" thu nhỏ thành biểu tượng tròn (bấm để hiện lại), "×" đóng.
5. Popup: START / STOP / SHOW / HIDE / MINIMIZE / RESET POSITION. STOP sẽ dừng capture và giải phóng tài nguyên.

LƯU Ý KỸ THUẬT
- Phải bấm START trên đúng tab YouTube (Chrome chỉ cấp quyền capture theo thao tác người dùng).
- Mỗi lúc chỉ capture được một tab. START ở tab khác sẽ dừng phiên cũ.
- Khi capture, Chrome tắt tiếng gốc của tab; NEXUS phát lại âm thanh qua AudioContext nên bạn vẫn nghe bình thường.
  Chỉnh âm lượng bằng thanh âm lượng của YouTube vẫn có tác dụng (tín hiệu được lấy sau âm lượng player).
- Hiệu ứng "bloom" được mô phỏng bằng sprite phát sáng + additive blending (không dùng post-processing để nhẹ CPU/GPU).
- Three.js r149 được đóng gói sẵn trong lib/ (Manifest V3 cấm tải mã từ CDN).
- Tự giảm chất lượng (độ phân giải, số hạt, vệt sáng) nếu FPS thấp kéo dài.

XỬ LÝ LỖI THƯỜNG GẶP
- "Chưa có quyền capture": bấm biểu tượng NEXUS ngay trên tab YouTube rồi START lại.
- "Tab đang được capture": bấm STOP rồi START; hoặc tắt tiện ích khác đang capture tab.
- Overlay không hiện sau khi cài: tải lại (F5) tab YouTube.
- Không thấy chuyển động: kiểm tra video đang phát và không bị tắt tiếng bằng nút mute của YouTube.
- Trạng thái "AudioContext tạm dừng": bấm STOP rồi START lại.
- Sửa code: vào chrome://extensions và bấm nút tải lại (⟳) trên thẻ NEXUS.
