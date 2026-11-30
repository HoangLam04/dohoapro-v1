import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { BlogPostSummary } from '../../lib/types';

interface ProductPackage {
  id: string;
  name: string;
  flag?: string;
  desc: string;
  sup?: string;
  originalPrice?: string;
  price: string;
  planSlug?: string;
}

interface ProductContent {
  badge?: string;
  subtitle?: string;
  galleryImage?: string;
  packages?: ProductPackage[];
}

export function ProductPostView({ post }: { post: BlogPostSummary }) {
  const data = (post.content || {}) as ProductContent;
  const packages: ProductPackage[] = data.packages?.length
    ? data.packages
    : [
        {
          id: '1',
          name: 'Vĩnh viễn',
          flag: 'Phổ biến',
          desc: '1 máy · Cập nhật miễn phí',
          sup: '1',
          originalPrice: '499.000đ',
          price: '299.000đ',
          planSlug: 'vip-6-thang',
        },
        {
          id: '2',
          name: '1 năm',
          desc: '1 máy · Cập nhật trong 12 tháng',
          price: '149.000đ',
          planSlug: 'vip-1-thang',
        },
        {
          id: '3',
          name: '6 tháng',
          desc: '1 máy · Dùng thử dài hạn',
          price: '89.000đ',
          planSlug: 'vip-1-thang',
        },
        {
          id: '4',
          name: 'Vĩnh viễn - 3 máy',
          desc: '3 máy · Dùng cho cả nhóm',
          sup: '1',
          price: '699.000đ',
          planSlug: 'vip-1-nam',
        },
      ];

  const [selectedOs, setSelectedOs] = useState<'mac' | 'win'>('mac');
  const [selectedPkgId, setSelectedPkgId] = useState<string>(packages[0].id);

  const selectedPkg = packages.find((p) => p.id === selectedPkgId) || packages[0];
  const osLabel = selectedOs === 'mac' ? 'macOS' : 'Windows';
  const buyUrl = `/vip?plan=${encodeURIComponent(selectedPkg.planSlug || 'vip-6-thang')}&os=${selectedOs}`;

  return (
    <div className="pd">
      {/* 1. ĐẦU TRANG */}
      <div className="pd-hero">
        <span className="pd-badge">{data.badge || 'Mới'}</span>
        <h2 className="pd-title">{post.title}</h2>
        <p className="pd-sub">
          {data.subtitle || 'Tải về ngay sau khi thanh toán. Mỗi giấy phép dùng cho 1 máy.'}
        </p>
      </div>

      {/* 2. KHU MUA HÀNG */}
      <div className="pd-buy">
        <div className="pd-gallery">
          <img alt={post.title} src={data.galleryImage || post.featuredImage} />
        </div>

        <div className="pd-steps">
          <div className="pd-step">
            <h3 className="pd-step-h">
              Nền tảng. <span>Bạn dùng hệ điều hành nào?</span>
            </h3>
            <div className="pd-choice two">
              <label className="pd-ch pd-os">
                <input
                  type="radio"
                  name="pd-os"
                  value="mac"
                  checked={selectedOs === 'mac'}
                  onChange={() => setSelectedOs('mac')}
                />
                <span className="pd-box">
                  <i className="fab fa-apple" />
                  <b>macOS</b>
                  <small>Apple Silicon và Intel</small>
                </span>
              </label>
              <label className="pd-ch pd-os">
                <input
                  type="radio"
                  name="pd-os"
                  value="win"
                  checked={selectedOs === 'win'}
                  onChange={() => setSelectedOs('win')}
                />
                <span className="pd-box">
                  <i className="fab fa-windows" />
                  <b>Windows</b>
                  <small>Windows 10 trở lên</small>
                </span>
              </label>
            </div>
          </div>

          <div className="pd-step">
            <h3 className="pd-step-h">
              Gói bản quyền. <span>Chọn thời hạn phù hợp với bạn.</span>
            </h3>
            <div className="pd-choice">
              {packages.map((pkg) => (
                <label className="pd-ch pd-pkg" key={pkg.id}>
                  <input
                    type="radio"
                    name="pd-pkg"
                    value={pkg.id}
                    checked={selectedPkgId === pkg.id}
                    onChange={() => setSelectedPkgId(pkg.id)}
                  />
                  <span className="pd-box">
                    <span>
                      <span className="pd-pkg-name">
                        {pkg.name}
                        {pkg.flag && <span className="pd-flag">{pkg.flag}</span>}
                      </span>
                      <span className="pd-pkg-desc">
                        {pkg.desc}
                        {pkg.sup && (
                          <>
                            {' '}
                            <sup>{pkg.sup}</sup>
                          </>
                        )}
                      </span>
                    </span>
                    <span className="pd-pkg-price">
                      {pkg.originalPrice && <s>{pkg.originalPrice}</s>}
                      {pkg.price}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="pd-sum">
            <span className="pd-sum-name">
              {selectedPkg.name} · {osLabel}
            </span>
            <div className="pd-sum-price">{selectedPkg.price}</div>
            <Link className="pd-btn" to={buyUrl}>
              Mua ngay
            </Link>
            <p className="pd-sum-note">Tải về ngay sau khi thanh toán được xác nhận.</p>
          </div>
        </div>
      </div>

      {/* 3. CÂU HỎI THƯỜNG GẶP */}
      <div className="pd-sec">
        <h2 className="pd-h2">Câu Hỏi Thường Gặp</h2>
        <details className="pd-faq">
          <summary>Mua xong nhận phần mềm như thế nào?</summary>
          <div className="pd-faq-a">
            Sau khi thanh toán được xác nhận qua hệ thống, tài khoản của bạn sẽ tự động kích hoạt VIP để tải trực tiếp file gốc qua Google Drive bảo mật.
          </div>
        </details>
        <details className="pd-faq">
          <summary>Giấy phép dùng được cho mấy máy?</summary>
          <div className="pd-faq-a">
            Mỗi giấy phép dùng cho 1 máy. Nếu đổi máy, bạn liên hệ để được hỗ trợ chuyển giấy phép.
          </div>
        </details>
        <details className="pd-faq">
          <summary>Có hỗ trợ cài đặt không?</summary>
          <div className="pd-faq-a">
            Có. Chúng tôi hướng dẫn cài đặt từ xa miễn phí cho mọi gói.
          </div>
        </details>
        <details className="pd-faq">
          <summary>Phần mềm có chạy được trên máy của tôi không?</summary>
          <div className="pd-faq-a">
            Xem mục &quot;Yêu cầu hệ thống&quot; bên dưới. Nếu chưa chắc, hãy nhắn cho chúng tôi cấu hình máy để được tư vấn.
          </div>
        </details>
      </div>

      {/* 4. QUYỀN LỢI ĐI KÈM */}
      <div className="pd-sec">
        <h2 className="pd-h2">
          Mua kèm nhiều lợi ích. <span>Dùng là thích.</span>
        </h2>
        <p className="pd-lead">
          Hỗ trợ cài đặt miễn phí khi mua giấy phép. <sup>2</sup>
        </p>
        <div className="pd-perks">
          <div className="pd-perk">
            <i className="fal fa-download" />
            <b>Tải về tức thì</b>
            <span>Nhận link ngay sau khi thanh toán.</span>
          </div>
          <div className="pd-perk">
            <i className="fal fa-sync-alt" />
            <b>Cập nhật miễn phí</b>
            <span>Nhận bản cập nhật trong thời hạn giấy phép.</span>
          </div>
          <div className="pd-perk">
            <i className="fal fa-headset" />
            <b>Hỗ trợ cài đặt</b>
            <span>Hướng dẫn từ xa qua Zalo, miễn phí.</span>
          </div>
        </div>
      </div>

      {/* 5. SO SÁNH PHIÊN BẢN */}
      <div className="pd-sec">
        <h2 className="pd-h2">
          Phiên bản nào <span>phù hợp với bạn?</span>
        </h2>
        <div className="pd-cols">
          <div className="pd-col">
            <p className="pd-col-os">
              <i className="fab fa-apple" />
              <i className="fab fa-windows" />
            </p>
            <h3>Bản Cơ Bản</h3>
            <p className="pd-col-desc">Đủ dùng cho thiết kế hằng ngày.</p>
            <p className="pd-col-price">Từ 89.000đ</p>
            <Link className="pd-btn" to="/vip?plan=vip-1-thang">
              Mua ngay
            </Link>
            <ul className="pd-specs">
              <li><b>Giấy phép</b>6 tháng hoặc 1 năm</li>
              <li><b>Số máy</b>1 máy</li>
              <li><b>Bộ công cụ</b>Công cụ cơ bản</li>
              <li className="no">Không có bộ plugin mở rộng</li>
              <li className="no">Không có hỗ trợ ưu tiên</li>
            </ul>
          </div>

          <div className="pd-col">
            <p className="pd-col-os">
              <i className="fab fa-apple" />
              <i className="fab fa-windows" />
            </p>
            <h3>Bản Pro</h3>
            <p className="pd-col-desc">Đầy đủ tính năng cho người làm nghề.</p>
            <p className="pd-col-price">Từ 299.000đ</p>
            <Link className="pd-btn" to="/vip?plan=vip-6-thang">
              Mua ngay
            </Link>
            <ul className="pd-specs">
              <li><b>Giấy phép</b>Vĩnh viễn</li>
              <li><b>Số máy</b>1 máy</li>
              <li><b>Bộ công cụ</b>Toàn bộ công cụ</li>
              <li><b>Plugin mở rộng</b>Có kèm bộ plugin</li>
              <li className="no">Không có hỗ trợ ưu tiên</li>
            </ul>
          </div>

          <div className="pd-col">
            <p className="pd-col-os">
              <i className="fab fa-apple" />
              <i className="fab fa-windows" />
            </p>
            <h3>Bản Studio</h3>
            <p className="pd-col-desc">Dành cho nhóm và studio.</p>
            <p className="pd-col-price">Từ 699.000đ</p>
            <Link className="pd-btn" to="/vip?plan=vip-1-nam">
              Mua ngay
            </Link>
            <ul className="pd-specs">
              <li><b>Giấy phép</b>Vĩnh viễn</li>
              <li><b>Số máy</b>3 máy</li>
              <li><b>Bộ công cụ</b>Toàn bộ công cụ</li>
              <li><b>Plugin mở rộng</b>Có kèm bộ plugin</li>
              <li><b>Hỗ trợ</b>Ưu tiên, phản hồi trong ngày</li>
            </ul>
          </div>
        </div>
      </div>

      {/* 6. YÊU CẦU HỆ THỐNG */}
      <div className="pd-sec">
        <h2 className="pd-h2">Yêu cầu hệ thống</h2>
        <div className="pd-cols">
          <div className="pd-col">
            <h3>Windows</h3>
            <ul className="pd-specs">
              <li><b>Hệ điều hành</b>Windows 10 (64-bit) trở lên</li>
              <li><b>Bộ xử lý</b>Intel Core i5 hoặc tương đương</li>
              <li><b>RAM</b>Tối thiểu 8GB, khuyến nghị 16GB</li>
              <li><b>Dung lượng trống</b>5GB</li>
            </ul>
          </div>
          <div className="pd-col">
            <h3>macOS</h3>
            <ul className="pd-specs">
              <li><b>Hệ điều hành</b>macOS 12 trở lên</li>
              <li><b>Bộ xử lý</b>Chip Apple Silicon hoặc Intel</li>
              <li><b>RAM</b>Tối thiểu 8GB, khuyến nghị 16GB</li>
              <li><b>Dung lượng trống</b>5GB</li>
            </ul>
          </div>
        </div>
      </div>

      {/* 7. CHÚ THÍCH */}
      <div className="pd-notes">
        <h3>Chú Thích Chân Trang</h3>
        <ol>
          <li>Giấy phép vĩnh viễn gắn với 1 máy cho mỗi giấy phép. Bản cập nhật lớn có thể phải nâng cấp riêng.</li>
          <li>Hỗ trợ cài đặt từ xa trong giờ hành chính. Giá đã bao gồm VAT và có thể thay đổi mà không báo trước.</li>
        </ol>
      </div>
    </div>
  );
}
