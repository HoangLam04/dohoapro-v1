import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../../context/ToastContext';
import { triggerProtectedDownload } from '../../lib/api';
import type { BlogPostSummary } from '../../lib/types';

interface SoftwareVersion {
  year: string;
  latest?: boolean;
  meta: string;
  available: boolean;
  resourceId?: string;
}

interface SoftwareContent {
  heroTitle?: string;
  lead?: string;
  screenshot?: string;
  versionSummary?: string;
  versions?: {
    win?: SoftwareVersion[];
    mac?: SoftwareVersion[];
  };
}

function detectInitialOs(): 'win' | 'mac' {
  const ua = `${navigator.userAgent || ''} ${navigator.platform || ''}`;
  return /Mac|iPhone|iPad/i.test(ua) && !/Windows/i.test(ua) ? 'mac' : 'win';
}

export function SoftwarePostView({ post }: { post: BlogPostSummary }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [os, setOs] = useState<'win' | 'mac'>(detectInitialOs);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const data = (post.content || {}) as SoftwareContent;
  const winVersions = data.versions?.win || [];
  const macVersions = data.versions?.mac || [];
  const activeVersions = os === 'win' ? winVersions : macVersions;

  const handleDownload = async (ver: SoftwareVersion) => {
    if (!ver.available || !ver.resourceId) return;
    const key = `${os}-${ver.year}`;
    setDownloadingKey(key);
    try {
      const res = await triggerProtectedDownload(ver.resourceId);
      if (res.ok) {
        toast(`Đang tải ${post.title} ${ver.year}...`, { type: 'success' });
      } else if (res.status === 401) {
        toast(res.error || 'Vui lòng đăng nhập để tải xuống.', {
          type: 'warn',
          duration: 6000,
          actions: [{ label: 'Đăng nhập', primary: true, onClick: () => navigate('/login') }],
        });
      } else if (res.status === 403) {
        toast(res.error || 'Tài nguyên này yêu cầu gói VIP.', {
          type: 'warn',
          duration: 6000,
          actions: [{ label: 'Nâng cấp VIP', primary: true, onClick: () => navigate('/vip') }],
        });
      } else {
        toast(res.error || 'Không thể tải tệp lúc này.', { type: 'error', duration: 6000 });
      }
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div className="dl" id="dl">
      {/* 1. GIỚI THIỆU */}
      <section aria-label="Giới thiệu" className="dl-hero">
        <div className="dl-hero-text">
          <div className="dl-hero-title">{data.heroTitle || post.title}</div>
          <p className="dl-lead">{data.lead || post.excerpt}</p>
          <div className="dl-chips">
            <span className="dl-chip">
              <svg aria-hidden="true" className="dl-logo" viewBox="0 0 24 24">
                <path d="M2.5 2.5h9.2v9.2H2.5zM12.8 2.5h8.7v9.2h-8.7zM2.5 12.8h9.2v8.7H2.5zM12.8 12.8h8.7v8.7h-8.7z" />
              </svg>
              Windows
            </span>
            <span className="dl-chip">
              <svg aria-hidden="true" className="dl-logo" viewBox="0 0 24 24">
                <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
              </svg>
              macOS
            </span>
            <span className="dl-chip">{data.versionSummary || '8 phiên bản · 2019 – 2026'}</span>
          </div>
          <a className="dl-cta" href="#dl-h-down">
            Tải xuống
            <svg viewBox="0 0 24 24">
              <path d="M12 4v12M7 11l5 5 5-5M5 20h14" />
            </svg>
          </a>
        </div>

        <figure className="dl-shot">
          <div className="dl-shot-bar">
            <i />
            <i />
            <i />
          </div>
          <div className="dl-shot-body">
            <img
              alt={post.title}
              decoding="async"
              src={data.screenshot || post.featuredImage}
            />
          </div>
        </figure>

        <div aria-hidden="true" className="dl-hero-art">
          <svg viewBox="0 0 400 320">
            <g className="f">
              <circle cx="320" cy="72" r="52" fill="rgba(255,255,255,.12)" />
              <rect
                x="44"
                y="204"
                width="96"
                height="96"
                rx="26"
                fill="rgba(255,255,255,.1)"
                transform="rotate(-14 92 252)"
              />
            </g>
            <path className="draw" d="M40 220C100 60 170 60 210 150S320 250 372 90" />
          </svg>
        </div>
      </section>

      {/* 2. TẢI XUỐNG */}
      <section aria-labelledby="dl-h-down">
        <h2 id="dl-h-down">Tải xuống</h2>
        <div aria-label="Chọn hệ điều hành" className="dl-os" role="tablist">
          <button
            aria-controls="dl-p-win"
            aria-selected={os === 'win'}
            id="dl-t-win"
            role="tab"
            type="button"
            onClick={() => setOs('win')}
          >
            <svg aria-hidden="true" className="dl-logo" viewBox="0 0 24 24">
              <path d="M2.5 2.5h9.2v9.2H2.5zM12.8 2.5h8.7v9.2h-8.7zM2.5 12.8h9.2v8.7H2.5zM12.8 12.8h8.7v8.7h-8.7z" />
            </svg>
            <span>
              <strong>Windows</strong>
              <small>Windows 10 / 11 (64-bit)</small>
            </span>
          </button>
          <button
            aria-controls="dl-p-mac"
            aria-selected={os === 'mac'}
            id="dl-t-mac"
            role="tab"
            type="button"
            onClick={() => setOs('mac')}
          >
            <svg aria-hidden="true" className="dl-logo" viewBox="0 0 24 24">
              <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
            </svg>
            <span>
              <strong>macOS</strong>
              <small>Apple Silicon &amp; Intel</small>
            </span>
          </button>
        </div>

        <div className="dl-card" role="tabpanel" id={os === 'win' ? 'dl-p-win' : 'dl-p-mac'}>
          <ul className="dl-vers">
            {activeVersions.map((ver) => {
              const key = `${os}-${ver.year}`;
              const isBusy = downloadingKey === key;
              return (
                <li className="dl-ver" key={key}>
                  <div className="dl-ver-info">
                    <strong>Phiên bản {ver.year}</strong>
                    {ver.latest && <span className="dl-badge">Mới nhất</span>}
                    <span className="dl-meta">{ver.meta}</span>
                  </div>
                  <span className="dl-act">
                    {ver.available && ver.resourceId ? (
                      <button
                        type="button"
                        className="dl-btn"
                        disabled={isBusy}
                        onClick={() => handleDownload(ver)}
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24">
                          <path d="M12 3v12M7 10.5l5 5 5-5M4.5 20h15" />
                        </svg>
                        <span>{isBusy ? 'Đang tải...' : 'Download'}</span>
                      </button>
                    ) : (
                      <span
                        className="dl-btn is-off"
                        role="link"
                        aria-disabled="true"
                        title="Chưa có file tải"
                      >
                        <svg aria-hidden="true" viewBox="0 0 24 24">
                          <path d="M12 3v12M7 10.5l5 5 5-5M4.5 20h15" />
                        </svg>
                        <span>Chưa có file</span>
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* 3. HƯỚNG DẪN CÀI ĐẶT */}
      <section aria-labelledby="dl-h-guide">
        <h2 id="dl-h-guide">Hướng dẫn cài đặt</h2>
        {os === 'win' ? (
          <div className="dl-card">
            <ol className="dl-steps">
              <li>
                <span className="dl-n">B1</span>
                <div>
                  <b>Tải file cài đặt</b>
                  <span className="t">Chọn đúng phiên bản ở mục Tải xuống rồi bấm Download.</span>
                </div>
              </li>
              <li>
                <span className="dl-n">B2</span>
                <div>
                  <b>Giải nén</b>
                  <span className="t">Chuột phải vào file vừa tải → Extract.</span>
                </div>
              </li>
              <li>
                <span className="dl-n">B3</span>
                <div>
                  <b>Chạy file cài đặt</b>
                  <span className="t">
                    Mở <code>Setup.exe</code> bằng quyền Administrator (chuột phải → Run as administrator).
                  </span>
                </div>
              </li>
              <li>
                <span className="dl-n">B4</span>
                <div>
                  <b>Chọn thư mục và cài đặt</b>
                  <span className="t">Giữ thư mục mặc định hoặc chọn ổ đĩa khác, bấm Next cho tới khi hoàn tất.</span>
                </div>
              </li>
              <li>
                <span className="dl-n">B5</span>
                <div>
                  <b>Khởi động lại và sử dụng</b>
                  <span className="t">Khởi động lại máy nếu được yêu cầu, sau đó mở phần mềm từ Start Menu.</span>
                </div>
              </li>
            </ol>
          </div>
        ) : (
          <div className="dl-card">
            <ol className="dl-steps">
              <li>
                <span className="dl-n">B1</span>
                <div>
                  <b>Tải file cài đặt</b>
                  <span className="t">Chọn đúng phiên bản ở mục Tải xuống rồi bấm Download.</span>
                </div>
              </li>
              <li>
                <span className="dl-n">B2</span>
                <div>
                  <b>Mở file .dmg</b>
                  <span className="t">
                    Bấm đúp vào file <code>.dmg</code> vừa tải để gắn ổ đĩa ảo.
                  </span>
                </div>
              </li>
              <li>
                <span className="dl-n">B3</span>
                <div>
                  <b>Kéo vào Applications</b>
                  <span className="t">Kéo biểu tượng phần mềm vào thư mục Applications.</span>
                </div>
              </li>
              <li>
                <span className="dl-n">B4</span>
                <div>
                  <b>Cho phép mở lần đầu</b>
                  <span className="t">
                    Nếu macOS cảnh báo: chuột phải vào ứng dụng → Open → Open, hoặc vào System Settings → Privacy &amp; Security → Open Anyway.
                  </span>
                </div>
              </li>
              <li>
                <span className="dl-n">B5</span>
                <div>
                  <b>Hoàn tất</b>
                  <span className="t">Mở phần mềm từ Launchpad và kiểm tra hoạt động.</span>
                </div>
              </li>
            </ol>
          </div>
        )}
      </section>

      {/* 4. YÊU CẦU HỆ THỐNG */}
      <section aria-labelledby="dl-h-req">
        <h2 id="dl-h-req">Yêu cầu hệ thống</h2>
        <div className="dl-req">
          <div className="dl-card">
            <h3>Windows</h3>
            <dl><dt>Hệ điều hành</dt><dd>Windows 10 (64-bit) trở lên</dd></dl>
            <dl><dt>Bộ xử lý</dt><dd>Intel Core i5 hoặc tương đương</dd></dl>
            <dl><dt>RAM</dt><dd>Tối thiểu 8GB, khuyến nghị 16GB</dd></dl>
            <dl><dt>Dung lượng trống</dt><dd>5GB</dd></dl>
          </div>
          <div className="dl-card">
            <h3>macOS</h3>
            <dl><dt>Hệ điều hành</dt><dd>macOS 12 trở lên</dd></dl>
            <dl><dt>Bộ xử lý</dt><dd>Chip Apple Silicon hoặc Intel</dd></dl>
            <dl><dt>RAM</dt><dd>Tối thiểu 8GB, khuyến nghị 16GB</dd></dl>
            <dl><dt>Dung lượng trống</dt><dd>5GB</dd></dl>
          </div>
        </div>
      </section>

      {/* 5. LƯU Ý */}
      <section aria-labelledby="dl-h-note" className="dl-note" role="note">
        <svg aria-hidden="true" viewBox="0 0 24 24">
          <path d="M12 3.2 2.6 19.5h18.8z" />
          <path d="M12 10v4.5M12 17.2v.1" />
        </svg>
        <div>
          <h3 id="dl-h-note">Lưu ý trước khi cài đặt</h3>
          <ul>
            <li>Nên quét file bằng phần mềm diệt virus trước khi cài đặt.</li>
            <li>Sao lưu dữ liệu quan trọng trước khi cài.</li>
            <li>File tải xuống được xác thực và phân phối trực tiếp từ hệ thống Google Drive bảo mật của DoHoa Pro.</li>
          </ul>
          <p style={{ marginTop: 10 }}>Cảm ơn các bạn đã ủng hộ!</p>
        </div>
      </section>
    </div>
  );
}
