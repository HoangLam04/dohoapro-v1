import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';

interface FooterProps {
  breadcrumbCurrent?: string;
}

export function Footer({ breadcrumbCurrent }: FooterProps) {
  const { toast } = useToast();
  const [regionName, setRegionName] = useState('Việt Nam');
  const [mapOpen, setMapOpen] = useState(false);
  const [mapLoading, setMapLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [coords, setCoords] = useState<{ lat: string; lng: string } | null>(null);

  const mapQuery = 'cửa hàng bán lẻ';
  const year = new Date().getFullYear();

  useEffect(() => {
    const showCode = (code: string) => {
      if (!code) return;
      try {
        const name = new Intl.DisplayNames(['vi'], { type: 'region' }).of(code.toUpperCase());
        if (name) setRegionName(name);
      } catch {
        setRegionName(code.toUpperCase());
      }
    };

    try {
      const saved = sessionStorage.getItem('apng-country');
      if (saved) {
        showCode(saved);
        return;
      }
    } catch {
      // ignore
    }

    const timer = setTimeout(() => {
      fetch('https://api.country.is/')
        .then((r) => r.json())
        .then((d: { country?: string }) => {
          if (d?.country) {
            try {
              sessionStorage.setItem('apng-country', d.country);
            } catch {
              // ignore
            }
            showCode(d.country);
          }
        })
        .catch(() => {});
    }, 2500);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!mapOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMapOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mapOpen]);

  const embedUrl = `https://www.google.com/maps?output=embed&hl=vi&q=${encodeURIComponent(mapQuery)}${
    coords ? `&ll=${coords.lat},${coords.lng}&z=14` : ''
  }`;
  const openUrl = `https://www.google.com/maps/search/${encodeURIComponent(mapQuery)}${
    coords ? `/@${coords.lat},${coords.lng},14z` : ''
  }`;

  const handleLocate = () => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({
          lat: p.coords.latitude.toFixed(5),
          lng: p.coords.longitude.toFixed(5),
        });
        setMapLoading(true);
        setLocating(false);
      },
      () => {
        setLocating(false);
        toast(
          'Không lấy được vị trí của bạn. Hãy cho phép truy cập vị trí trên trình duyệt rồi thử lại.',
          { type: 'warn', duration: 3500, id: 'map' }
        );
      },
      { timeout: 8000, maximumAge: 300000 }
    );
  };

  return (
    <>
      <footer className="site-footer">
        <div className="sf-inner">
          <nav aria-label="Vị trí hiện tại" className="sf-crumb">
            <Link aria-label="Trang chủ" className="crumb-logo" to="/">
              <img
                alt=""
                className="logo-mark"
                decoding="async"
                height={28}
                width={28}
                loading="lazy"
                src="https://tongxuantrung.github.io/Blogger/SVG/logodoahoapro.svg"
              />
            </Link>
            {breadcrumbCurrent && breadcrumbCurrent !== 'Trang chủ' ? (
              <>
                <Link className="crumb-link" to="/">
                  Trang chủ
                </Link>
                <i className="fas fa-chevron-right" />
                <span className="crumb-current">{breadcrumbCurrent}</span>
              </>
            ) : (
              <span className="crumb-current">Trang chủ</span>
            )}
          </nav>

          <div className="sf-cols section" id="footer-cols">
            <div className="widget HTML" id="HTML3">
              <div className="sf-col">
                <h4>Mua Sắm</h4>
                <ul>
                  <li><Link to="/search/label/Premium">Tài Nguyên Premium</Link></li>
                  <li><Link to="/vip">Gói Tài Nguyên VIP</Link></li>
                  <li><Link to="/resources">Kho Tài Nguyên</Link></li>
                  <li><Link to="/vip">Ưu Đãi &amp; Khuyến Mãi</Link></li>
                  <li><Link to="/search/label/Product">Phần Mềm Bản Quyền</Link></li>
                  <li><Link to="/p/huong-dan-tai-xuong.html">Hướng Dẫn Tải File</Link></li>
                </ul>
                <h4>Tìm Hiểu</h4>
                <ul>
                  <li><Link to="/p/legal.html">Về Chúng Tôi</Link></li>
                  <li><Link to="/p/support.html">Câu Hỏi Thường Gặp</Link></li>
                  <li><Link to="/p/legal.html">Điều Khoản Sử Dụng</Link></li>
                  <li><Link to="/p/legal.html">Chính Sách Bản Quyền</Link></li>
                </ul>
              </div>
            </div>

            <div className="widget HTML" id="HTML4">
              <div className="sf-col">
                <h4>Tài Khoản</h4>
                <ul>
                  <li><Link to="/p/account.html">Trạng Thái Tài Khoản</Link></li>
                  <li><Link to="/p/account.html">Tài Nguyên Đã Tải</Link></li>
                  <li><Link to="/p/yeu-thich.html">Yêu thích</Link></li>
                </ul>
                <h4>Tài Nguyên Đồ Hoạ</h4>
                <ul>
                  <li><Link to="/resources">Tất Cả Tài Nguyên</Link></li>
                  <li><Link to="/search/label/Vector">Vector</Link></li>
                  <li><Link to="/search/label/PNG">PNG</Link></li>
                  <li><Link to="/search/label/Backdrop">Backdrop</Link></li>
                  <li><Link to="/search/label/PCCC">PCCC &amp; ATGT</Link></li>
                </ul>
              </div>
            </div>

            <div className="widget HTML" id="HTML5">
              <div className="sf-col">
                <h4>Dành Cho Nhà Thiết Kế</h4>
                <ul>
                  <li><Link to="/2026/11/sketchup-pro-2022.html">Phần Mềm Thiết Kế</Link></li>
                  <li><Link to="/2026/10/corel-2026.html">Corel 2026</Link></li>
                  <li><Link to="/p/huong-dan-tai-xuong.html">Tài Liệu Học Thiết Kế</Link></li>
                </ul>
                <h4>Cộng Đồng</h4>
                <ul>
                  <li><Link to="/p/support.html">Đóng Góp Tài Nguyên</Link></li>
                  <li><Link to="/p/support.html">Yêu Cầu Tài Nguyên</Link></li>
                  <li><Link to="/p/support.html">Cộng Tác Cùng Chúng Tôi</Link></li>
                  <li><Link to="/p/support.html">Theo Dõi Chúng Tôi</Link></li>
                </ul>
              </div>
            </div>

            <div className="widget HTML" id="HTML6">
              <div className="sf-col">
                <h4>Hỗ Trợ</h4>
                <ul>
                  <li><Link to="/p/support.html">Trung Tâm Trợ Giúp</Link></li>
                  <li><Link to="/p/huong-dan-tai-xuong.html">Hướng Dẫn Tải Xuống</Link></li>
                  <li><Link to="/p/huong-dan-kich-hoat.html">Hướng Dẫn Kích Hoạt</Link></li>
                  <li><Link to="/p/bao-loi.html">Báo Lỗi</Link></li>
                  <li><Link to="/p/support.html">Liên Hệ Hỗ Trợ</Link></li>
                </ul>
                <h4>Dành Cho Khách Hàng Thân Thiết</h4>
                <ul>
                  <li><Link to="/vip">Ưu Đãi Dành Riêng Cho Bạn</Link></li>
                  <li><Link to="/search/label/Premium">Tài Nguyên Độc Quyền</Link></li>
                  <li><Link to="/vip">Quà Tặng Thành Viên</Link></li>
                </ul>
              </div>
            </div>

            <div className="widget HTML" id="HTML7">
              <div className="sf-col">
                <h4>Giá Trị Cốt Lõi Của DoHoa Pro</h4>
                <ul>
                  <li><Link to="/p/legal.html">Sáng Tạo</Link></li>
                  <li><Link to="/p/legal.html">Chất Lượng</Link></li>
                  <li><Link to="/p/legal.html">Chia Sẻ</Link></li>
                  <li><Link to="/p/legal.html">Tiện Lợi</Link></li>
                </ul>
                <h4>Về DoHoa Pro</h4>
                <ul>
                  <li><Link to="/p/legal.html">Lịch Sử Hình Thành</Link></li>
                  <li><Link to="/p/legal.html">Tác Giả Của DoHoa Pro</Link></li>
                  <li><Link to="/p/legal.html">Đạo Đức &amp; Quy Tắc</Link></li>
                  <li><Link to="/p/support.html">Liên Hệ Chúng Tôi</Link></li>
                </ul>
              </div>
            </div>
          </div>

          <div className="sf-note section" id="footer-note">
            <div className="widget HTML" id="HTML8">
              Xem thêm cách để mua hàng:{' '}
              <a
                href="#store-map"
                onClick={(e) => {
                  e.preventDefault();
                  setMapLoading(true);
                  setMapOpen(true);
                }}
              >
                Tìm cửa hàng bán lẻ
              </a>{' '}
              gần bạn. Hoặc gọi 0865.777.671
            </div>
          </div>

          <div className="sf-bottom">
            <div className="sf-bottom-top">
              <p>
                Bản quyền © <span id="getYear">{year}</span> ·{' '}
                <Link to="/">DoHoa Pro</Link> · Bảo lưu mọi quyền.
              </p>
              <p className="sf-region">
                <i className="fal fa-location-arrow" />
                <span id="region-name">{regionName}</span>
              </p>
            </div>
            <div className="sf-legal-wrap section" id="footer-legal">
              <div className="widget LinkList" id="LinkList4">
                <ul className="sf-legal">
                  <li><Link to="/p/legal.html">Chính Sách Quyền Riêng Tư</Link></li>
                  <li><Link to="/p/legal.html">Điều Khoản Sử Dụng</Link></li>
                  <li><Link to="/p/salespolicies.html">Bán Hàng và Hoàn Tiền</Link></li>
                  <li><Link to="/p/legal.html">Pháp Lý</Link></li>
                  <li><Link to="/p/sitemap.html">Sơ Đồ Trang Web</Link></li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* POPUP GOOGLE MAPS */}
      {mapOpen && (
        <div
          className="map-modal is-open"
          role="dialog"
          aria-modal="true"
          aria-labelledby="map-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMapOpen(false);
          }}
        >
          <div className="map-card">
            <div className="map-head">
              <h3 className="map-title" id="map-modal-title">
                Cửa hàng bán lẻ gần bạn
              </h3>
              <button
                type="button"
                className="map-x"
                aria-label="Đóng bản đồ"
                onClick={() => setMapOpen(false)}
              >
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <line x1="2" y1="2" x2="14" y2="14" />
                  <line x1="14" y1="2" x2="2" y2="14" />
                </svg>
              </button>
            </div>
            <div className="map-body">
              {mapLoading && <div className="map-load">Đang tải Google Maps…</div>}
              <iframe
                title="Bản đồ cửa hàng bán lẻ gần bạn"
                src={embedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                onLoad={() => setMapLoading(false)}
              />
            </div>
            <div className="map-foot">
              <button
                type="button"
                className="map-loc"
                disabled={locating}
                onClick={handleLocate}
              >
                {locating ? 'Đang định vị…' : 'Dùng vị trí hiện tại của tôi'}
              </button>
              <a
                className="map-open"
                href={openUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Mở trên Google Maps
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
