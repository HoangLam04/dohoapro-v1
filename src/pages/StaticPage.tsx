import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';

export type StaticPageType =
  | 'download-guide'
  | 'activation-guide'
  | 'support'
  | 'report-bug'
  | 'sales-policies'
  | 'legal'
  | 'sitemap';

const CONTENT_MAP: Record<
  StaticPageType,
  { title: string; breadcrumb: string; sections: { heading: string; body: string[] }[] }
> = {
  'download-guide': {
    title: 'Hướng dẫn tải xuống tài nguyên trên DoHoa Pro',
    breadcrumb: 'Hướng dẫn tải xuống',
    sections: [
      {
        heading: '1. Tải tài nguyên miễn phí (FREE)',
        body: [
          'Các bài viết có chấm xanh lá (Free) cho phép bạn tải trực tiếp hoàn toàn miễn phí.',
          'Mở bài viết hoặc vào trang Danh mục kho đồ hoạ, sau đó nhấn nút Tải xuống để nhận tệp gốc.',
        ],
      },
      {
        heading: '2. Tải tài nguyên cao cấp (VIP / Premium)',
        body: [
          'Các bài viết có chấm cam (Premium) yêu cầu tài khoản VIP còn hiệu lực.',
          'Sau khi đăng nhập tài khoản VIP, hệ thống sẽ tự động xác thực phiên đăng nhập ở máy chủ và truyền trực tiếp file từ Google Drive bảo mật mà không cần qua trang trung gian hay chờ đợi.',
        ],
      },
      {
        heading: '3. Khắc phục lỗi khi tải xuống',
        body: [
          'Nếu trình duyệt chặn tải tệp, vui lòng cho phép tải xuống từ tên miền DoHoa Pro và kiểm tra trạng thái gói VIP tại trang Tài khoản của tôi.',
        ],
      },
    ],
  },
  'activation-guide': {
    title: 'Hướng dẫn kích hoạt gói VIP DoHoa Pro',
    breadcrumb: 'Hướng dẫn kích hoạt',
    sections: [
      {
        heading: 'Quy trình nâng cấp tự động',
        body: [
          'Bước 1: Đăng nhập hoặc đăng ký tài khoản DoHoa Pro.',
          'Bước 2: Truy cập trang Gói VIP (/vip), chọn gói thời hạn phù hợp (1 tháng, 6 tháng hoặc 1 năm) và tạo đơn hàng.',
          'Bước 3: Chuyển khoản đúng số tiền và đúng mã đơn hàng theo hướng dẫn hiển thị trên màn hình.',
          'Bước 4: Ngay khi cổng thanh toán gửi xác nhận webhook hợp lệ về máy chủ, quyền VIP sẽ được kích hoạt tự động trên tài khoản của bạn.',
        ],
      },
    ],
  },
  support: {
    title: 'Trung tâm trợ giúp & Liên hệ hỗ trợ',
    breadcrumb: 'Hỗ trợ',
    sections: [
      {
        heading: 'Kênh hỗ trợ chính thức',
        body: [
          'Hotline / Zalo hỗ trợ kỹ thuật & cài đặt: 0865.777.671 (Giờ hành chính 08:00 – 21:00).',
          'Hỗ trợ cài đặt phần mềm đồ hoạ (SketchUp Pro, CorelDRAW) từ xa cho thành viên VIP.',
        ],
      },
      {
        heading: 'Câu hỏi thường gặp',
        body: [
          'Tài khoản VIP hết hạn có tự gia hạn không? Không — hệ thống sẽ tự động chuyển về tài khoản FREE khi hết thời hạn gói, bạn chủ động gia hạn bất kỳ lúc nào.',
          'Tôi đổi máy tính có mất gói VIP không? Không — quyền VIP gắn liền với tài khoản của bạn và có thể quản lý phiên đăng nhập tại mục Tài khoản.',
        ],
      },
    ],
  },
  'report-bug': {
    title: 'Báo lỗi hệ thống hoặc tệp tải xuống',
    breadcrumb: 'Báo lỗi',
    sections: [
      {
        heading: 'Gửi thông tin báo lỗi nhanh',
        body: [
          'Nếu bạn gặp sự cố tệp giải nén, liên kết tải xuống không phản hồi hoặc lỗi giao dịch VIP, vui lòng gửi mã đơn hàng / đường dẫn bài viết qua Zalo 0865.777.671 hoặc để lại nhận xét ngay dưới bài viết.',
          'Đội ngũ quản trị DoHoa Pro sẽ kiểm tra log hệ thống và xử lý trong thời gian sớm nhất.',
        ],
      },
    ],
  },
  'sales-policies': {
    title: 'Chính sách bán hàng và hoàn tiền',
    breadcrumb: 'Bán hàng và hoàn tiền',
    sections: [
      {
        heading: '1. Minh bạch thanh toán',
        body: [
          'Mọi đơn hàng nâng cấp gói VIP đều được lưu lịch sử chi tiết trong tài khoản cá nhân với các trạng thái: Pending (Chờ thanh toán), Success (Thành công), Failed (Thất bại) và Expired (Hết hạn).',
          'DoHoa Pro chỉ kích hoạt gói VIP sau khi nhận được xác thực giao dịch hợp lệ từ cổng thanh toán.',
        ],
      },
      {
        heading: '2. Chính sách hỗ trợ & hoàn tiền',
        body: [
          'Hoàn tiền 100% trong vòng 24 giờ nếu hệ thống phát sinh lỗi kỹ thuật khiến tài khoản VIP không thể tải xuống tài nguyên đã cam kết.',
        ],
      },
    ],
  },
  legal: {
    title: 'Pháp lý, Quyền riêng tư & Điều khoản sử dụng',
    breadcrumb: 'Pháp lý',
    sections: [
      {
        heading: 'Bảo mật dữ liệu người dùng',
        body: [
          'Mật khẩu tài khoản được băm bằng thuật toán PBKDF2-SHA256 kèm salt ngẫu nhiên. DoHoa Pro tuyệt đối không lưu mật khẩu dạng văn bản thuần.',
          'Phiên đăng nhập sử dụng cookie HttpOnly bảo mật, chống giả mạo CSRF và giới hạn tần suất truy cập (Rate Limiting).',
        ],
      },
      {
        heading: 'Điều khoản sử dụng tài nguyên',
        body: [
          'Thành viên được phép sử dụng tài nguyên đồ hoạ cho mục đích học tập, thiết kế ấn phẩm và công việc cá nhân/doanh nghiệp. Nghiêm cấm chia sẻ lại tệp VIP công khai hoặc bán lại trái phép.',
        ],
      },
    ],
  },
  sitemap: {
    title: 'Sơ đồ trang web — DoHoa Pro',
    breadcrumb: 'Sơ đồ trang web',
    sections: [
      {
        heading: 'Các khu vực chính của nền tảng',
        body: [
          'Khám phá nhanh toàn bộ bài viết, kho tài nguyên Google Drive, gói nâng cấp VIP và trang tài khoản cá nhân bên dưới.',
        ],
      },
    ],
  },
};

export function StaticPage({ type }: { type: StaticPageType }) {
  const page = CONTENT_MAP[type];

  useEffect(() => {
    document.title = `${page.title} — DoHoa Pro`;
    window.scrollTo({ top: 0 });
  }, [page.title]);

  return (
    <AppLayout showSidebars={false} breadcrumbCurrent={page.breadcrumb}>
      <div className="item-page">
        <h1 className="item-title">{page.title}</h1>
        <div className="item-body">
          {page.sections.map((sec) => (
            <div key={sec.heading} style={{ marginBottom: 22 }}>
              <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8, color: 'var(--ink)' }}>
                {sec.heading}
              </h2>
              {sec.body.map((p, idx) => (
                <p key={idx} style={{ marginBottom: 8, color: 'var(--muted)', fontSize: 15 }}>
                  {p}
                </p>
              ))}
            </div>
          ))}

          {type === 'sitemap' && (
            <div className="dp-grid-3" style={{ marginTop: 18 }}>
              <div className="dp-card" style={{ marginBottom: 0 }}>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Khám phá</h3>
                <ul style={{ display: 'grid', gap: 6, fontSize: 13 }}>
                  <li><Link to="/" style={{ color: 'var(--brand)' }}>Trang chủ</Link></li>
                  <li><Link to="/resources" style={{ color: 'var(--brand)' }}>Danh mục kho đồ hoạ</Link></li>
                  <li><Link to="/vip" style={{ color: 'var(--brand)' }}>Gói thành viên VIP</Link></li>
                  <li><Link to="/p/yeu-thich.html" style={{ color: 'var(--brand)' }}>Danh sách yêu thích</Link></li>
                </ul>
              </div>
              <div className="dp-card" style={{ marginBottom: 0 }}>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Chủ đề nổi bật</h3>
                <ul style={{ display: 'grid', gap: 6, fontSize: 13 }}>
                  <li><Link to="/search/label/Free" style={{ color: 'var(--brand)' }}>Tài nguyên Free</Link></li>
                  <li><Link to="/search/label/Premium" style={{ color: 'var(--brand)' }}>Tài nguyên Premium</Link></li>
                  <li><Link to="/search/label/Product" style={{ color: 'var(--brand)' }}>Phần mềm (Product)</Link></li>
                  <li><Link to="/search/label/PNG" style={{ color: 'var(--brand)' }}>Ảnh PNG</Link></li>
                  <li><Link to="/search/label/Backdrop" style={{ color: 'var(--brand)' }}>Backdrop</Link></li>
                </ul>
              </div>
              <div className="dp-card" style={{ marginBottom: 0 }}>
                <h3 style={{ fontSize: 15, fontWeight: 600, marginBottom: 10 }}>Tài khoản &amp; Hỗ trợ</h3>
                <ul style={{ display: 'grid', gap: 6, fontSize: 13 }}>
                  <li><Link to="/login" style={{ color: 'var(--brand)' }}>Đăng nhập</Link></li>
                  <li><Link to="/register" style={{ color: 'var(--brand)' }}>Đăng ký tài khoản</Link></li>
                  <li><Link to="/p/account.html" style={{ color: 'var(--brand)' }}>Quản lý tài khoản</Link></li>
                  <li><Link to="/p/huong-dan-tai-xuong.html" style={{ color: 'var(--brand)' }}>Hướng dẫn tải xuống</Link></li>
                  <li><Link to="/p/support.html" style={{ color: 'var(--brand)' }}>Trung tâm trợ giúp</Link></li>
                </ul>
              </div>
            </div>
          )}

          <div style={{ marginTop: 26, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <Link to="/vip" className="dp-btn">
              Xem gói VIP
            </Link>
            <Link to="/resources" className="dp-btn dp-btn-soft">
              Kho tài nguyên
            </Link>
            <Link to="/" className="dp-btn dp-btn-outline">
              Về trang chủ
            </Link>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
