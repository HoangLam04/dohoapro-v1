import { useEffect, useMemo, useState } from 'react';

const MONTHS = [
  'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6',
  'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12',
];
const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const FIX_HOLIDAYS: Record<number, [number, string][]> = {
  0: [[1, 'Tết Dương lịch']],
  1: [[2, 'Ngày Đất ngập nước thế giới'], [4, 'Ngày Ung thư thế giới'], [14, 'Valentine']],
  2: [[8, 'Quốc tế Phụ nữ'], [15, 'Quyền người tiêu dùng thế giới'], [20, 'Ngày Quốc tế Hạnh phúc'], [22, 'Ngày Nước thế giới']],
  3: [[1, 'Cá tháng Tư'], [7, 'Ngày Sức khỏe thế giới'], [22, 'Ngày Trái Đất'], [23, 'Ngày Sách thế giới']],
  4: [[1, 'Quốc tế Lao động'], [3, 'Ngày Tự do báo chí thế giới'], [31, 'Ngày Thế giới không thuốc lá']],
  5: [[1, 'Quốc tế Thiếu nhi'], [5, 'Ngày Môi trường thế giới'], [21, 'Ngày Quốc tế Yoga']],
  6: [[11, 'Ngày Dân số thế giới'], [30, 'Ngày Quốc tế Hữu nghị']],
  7: [[12, 'Ngày Quốc tế Thanh niên'], [19, 'Ngày Nhân đạo thế giới']],
  8: [[8, 'Ngày Quốc tế Xóa mù chữ'], [21, 'Ngày Quốc tế Hòa bình'], [27, 'Ngày Du lịch thế giới']],
  9: [[1, 'Quốc tế Người cao tuổi'], [5, 'Ngày Nhà giáo thế giới'], [10, 'Ngày Sức khỏe tâm thần thế giới'], [16, 'Ngày Lương thực thế giới'], [24, 'Ngày Liên Hợp Quốc'], [31, 'Halloween']],
  10: [[19, 'Quốc tế Nam giới'], [20, 'Ngày Quyền trẻ em thế giới']],
  11: [[1, 'Ngày Thế giới phòng chống AIDS'], [10, 'Ngày Nhân quyền quốc tế'], [24, 'Đêm Giáng sinh'], [25, 'Giáng sinh'], [31, 'Đêm Giao thừa']],
};

function nthWeekday(y: number, m: number, weekday: number, n: number): number {
  const first = new Date(y, m, 1).getDay();
  return 1 + ((weekday - first + 7) % 7) + 7 * (n - 1);
}

function getMonthHolidays(y: number, m: number): [number, string][] {
  const list = (FIX_HOLIDAYS[m] || []).slice();
  if (m === 4) list.push([nthWeekday(y, 4, 0, 2), 'Ngày của Mẹ']);
  if (m === 5) list.push([nthWeekday(y, 5, 0, 3), 'Ngày của Cha']);
  list.sort((a, b) => a[0] - b[0]);
  return list;
}

const WEATHER_LABEL: Record<number, string> = {
  0: 'Trời quang', 1: 'Ít mây', 2: 'Có mây', 3: 'Nhiều mây', 45: 'Sương mù', 48: 'Sương mù',
  51: 'Mưa phùn nhẹ', 53: 'Mưa phùn', 55: 'Mưa phùn dày', 56: 'Mưa phùn lạnh', 57: 'Mưa phùn lạnh',
  61: 'Mưa nhẹ', 63: 'Mưa vừa', 65: 'Mưa to', 66: 'Mưa lạnh', 67: 'Mưa lạnh',
  71: 'Tuyết nhẹ', 73: 'Tuyết', 75: 'Tuyết dày', 77: 'Hạt tuyết',
  80: 'Mưa rào nhẹ', 81: 'Mưa rào', 82: 'Mưa rào lớn', 85: 'Tuyết rào', 86: 'Tuyết rào',
  95: 'Dông', 96: 'Dông kèm mưa đá', 99: 'Dông kèm mưa đá',
};

function WeatherIconSvg({ code, isDay }: { code: number; isDay: boolean }) {
  const renderSun = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="dhpw-rays" stroke="#ffb400" strokeWidth={3} strokeLinecap="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <line key={deg} x1={0} y1={-15} x2={0} y2={-20} transform={`rotate(${deg})`} />
        ))}
      </g>
      <circle r={10} fill="url(#dhpw-gs)" />
    </g>
  );

  const renderMoon = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle r={11} fill="#ffc94a" mask="url(#dhpw-mm)" />
    </g>
  );

  const renderCloud = (x: number, y: number, s: number, grad: 'gc' | 'gd') => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g className="dhpw-cloud">
        <path
          d="M20 46a10 10 0 0 1 0-20 14 14 0 0 1 26-3 11 11 0 0 1 2 23z"
          fill={`url(#dhpw-${grad})`}
          stroke="rgba(110,125,140,.3)"
          strokeWidth={1}
        />
      </g>
    </g>
  );

  const renderDrops = (xs: number[], len: number) => (
    <g stroke="#3b9bff" strokeWidth={3} strokeLinecap="round">
      {xs.map((x, i) => (
        <line
          key={x}
          className="dhpw-drop"
          style={{ animationDelay: `${i * 0.3}s` }}
          x1={x}
          y1={50}
          x2={x - 2}
          y2={50 + len}
        />
      ))}
    </g>
  );

  const renderFlakes = (xs: number[]) => (
    <g fill="#7cc4ff">
      {xs.map((x, i) => (
        <circle
          key={x}
          className="dhpw-flake"
          style={{ animationDelay: `${i * 0.7}s` }}
          cx={x}
          cy={52 + (i % 2) * 3}
          r={2.2}
        />
      ))}
    </g>
  );

  let body;
  if (code === 0) {
    body = isDay ? renderSun(32, 32, 1.1) : renderMoon(32, 32, 1.4);
  } else if (code === 1 || code === 2) {
    body = (
      <>
        {isDay ? renderSun(24, 24, 0.8) : renderMoon(24, 24, 1)}
        {renderCloud(12, 22, 0.8, 'gc')}
      </>
    );
  } else if (code === 3) {
    body = renderCloud(-2, 6, 1, 'gc');
  } else if (code === 45 || code === 48) {
    body = (
      <>
        {renderCloud(-2, 0, 1, 'gc')}
        <g className="dhpw-fog" stroke="#b9c4d0" strokeWidth={3} strokeLinecap="round">
          <line x1={14} y1={52} x2={46} y2={52} />
          <line x1={22} y1={58} x2={54} y2={58} />
        </g>
      </>
    );
  } else if (code >= 51 && code <= 57) {
    body = (
      <>
        {renderCloud(-2, 0, 1, 'gc')}
        {renderDrops([26, 38], 5)}
      </>
    );
  } else if ((code >= 71 && code <= 77) || code === 85 || code === 86) {
    body = (
      <>
        {renderCloud(-2, 0, 1, 'gc')}
        {renderFlakes([24, 34, 44])}
      </>
    );
  } else if (code >= 95) {
    body = (
      <>
        {renderCloud(-2, 0, 1, 'gd')}
        <polygon className="dhpw-bolt" points="35,42 28,53 33,53 31,62 41,49 36,49 39,42" fill="#ffc400" />
      </>
    );
  } else {
    body = (
      <>
        {renderCloud(-2, 0, 1, 'gd')}
        {renderDrops([22, 32, 42], 8)}
      </>
    );
  }

  return (
    <svg className="dhpw-icon" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="dhpw-gc" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e4e9ef" />
          <stop offset="1" stopColor="#b9c4d0" />
        </linearGradient>
        <linearGradient id="dhpw-gd" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#aab5c1" />
          <stop offset="1" stopColor="#7a8693" />
        </linearGradient>
        <linearGradient id="dhpw-gs" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd84a" />
          <stop offset="1" stopColor="#ffa800" />
        </linearGradient>
        <mask id="dhpw-mm">
          <rect x="-20" y="-20" width="40" height="40" fill="#fff" />
          <circle cx="6" cy="-5" r="10" fill="#000" />
        </mask>
      </defs>
      {body}
    </svg>
  );
}

function CalendarWidget() {
  const now = useMemo(() => new Date(), []);
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });

  const hol = useMemo(() => getMonthHolidays(view.y, view.m), [view.y, view.m]);
  const holMap = useMemo(() => {
    const m: Record<number, string> = {};
    hol.forEach(([d, name]) => {
      m[d] = name;
    });
    return m;
  }, [hol]);

  const isNow = view.y === now.getFullYear() && view.m === now.getMonth();
  const offset = (new Date(view.y, view.m, 1).getDay() + 6) % 7;
  const total = new Date(view.y, view.m + 1, 0).getDate();

  const prevMonth = () =>
    setView((v) => (v.m === 0 ? { y: v.y - 1, m: 11 } : { y: v.y, m: v.m - 1 }));
  const nextMonth = () =>
    setView((v) => (v.m === 11 ? { y: v.y + 1, m: 0 } : { y: v.y, m: v.m + 1 }));
  const goToday = () => setView({ y: now.getFullYear(), m: now.getMonth() });

  return (
    <div id="dhpc" className="dhpc">
      <div className="dhpc-head">
        <button className="dhpc-title" type="button" title="Về hôm nay" onClick={goToday}>
          <b>{MONTHS[view.m]}</b>
          <span>{view.y}</span>
        </button>
        <div className="dhpc-nav">
          <button type="button" aria-label="Tháng trước" onClick={prevMonth}>
            <svg viewBox="0 0 16 16">
              <path d="M10 3 5 8l5 5" />
            </svg>
          </button>
          <button type="button" aria-label="Tháng sau" onClick={nextMonth}>
            <svg viewBox="0 0 16 16">
              <path d="M6 3l5 5-5 5" />
            </svg>
          </button>
        </div>
      </div>

      <div className="dhpc-grid">
        {WD.map((w) => (
          <div key={w} className="dhpc-wd">
            {w}
          </div>
        ))}
        {Array.from({ length: offset }).map((_, idx) => (
          <div key={`e-${idx}`} />
        ))}
        {Array.from({ length: total }).map((_, idx) => {
          const d = idx + 1;
          const col = (offset + d - 1) % 7;
          const cls = [
            'dhpc-d',
            col > 4 ? 'we' : '',
            holMap[d] ? 'h' : '',
            isNow && d === now.getDate() ? 'today' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <div key={d} className={cls} title={holMap[d] || undefined}>
              <span className="n">{d}</span>
            </div>
          );
        })}
      </div>

      <ul className="dhpc-list">
        {hol.length === 0 ? (
          <li className="dhpc-empty">Không có ngày lễ quốc tế trong tháng này.</li>
        ) : (
          hol.map(([day, title]) => (
            <li key={`${day}-${title}`} className={isNow && day === now.getDate() ? 'now' : ''}>
              <i>{day}</i>
              <span>{title}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

interface WeatherData {
  city: string;
  temp: number;
  humidity: number;
  wind: number;
  code: number;
  isDay: boolean;
}

function WeatherWidget() {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('https://ipwho.is/')
      .then((r) => r.json())
      .then((d: { success?: boolean; latitude?: number; longitude?: number; city?: string }) => {
        if (!d.success || d.latitude === undefined || d.longitude === undefined) {
          return { lat: 21.0285, lon: 105.8542, name: 'Hà Nội' };
        }
        return { lat: d.latitude, lon: d.longitude, name: d.city || 'Việt Nam' };
      })
      .catch(() => ({ lat: 21.0285, lon: 105.8542, name: 'Hà Nội' }))
      .then((loc) => {
        const params = new URLSearchParams({
          latitude: String(loc.lat),
          longitude: String(loc.lon),
          current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
          timezone: 'auto',
        });
        return fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`)
          .then((r) => r.json())
          .then(
            (res: {
              current?: {
                temperature_2m: number;
                relative_humidity_2m: number;
                wind_speed_10m: number;
                weather_code: number;
                is_day: number;
              };
            }) => {
              if (cancelled || !res.current) return;
              setWeather({
                city: loc.name,
                temp: Math.round(res.current.temperature_2m),
                humidity: res.current.relative_humidity_2m,
                wind: Math.round(res.current.wind_speed_10m),
                code: res.current.weather_code,
                isDay: res.current.is_day === 1,
              });
            }
          );
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div id="dhpw" className="dhpw">
      {weather ? (
        <>
          <p className="dhpw-city">{weather.city}</p>
          <p className="dhpw-desc">{WEATHER_LABEL[weather.code] || 'Không rõ'}</p>
          <div className="dhpw-main">
            <span className="dhpw-temp">{weather.temp}°</span>
            <WeatherIconSvg code={weather.code} isDay={weather.isDay} />
          </div>
          <div className="dhpw-row">
            <span>
              Độ ẩm<b>{weather.humidity}%</b>
            </span>
            <span>
              Gió<b>{weather.wind} km/h</b>
            </span>
          </div>
        </>
      ) : error ? (
        <p className="dhpw-msg">Không tải được thời tiết. Vui lòng tải lại trang.</p>
      ) : (
        <p className="dhpw-msg">Đang xác định vị trí…</p>
      )}
    </div>
  );
}

interface LeftBarProps {
  isOpen: boolean;
}

export function LeftBar({ isOpen }: LeftBarProps) {
  return (
    <aside className={`left-bar ${isOpen ? 'is-open' : ''}`}>
      <div className="left-bar-section section" id="left-bar">
        <div className="widget HTML" id="HTML11">
          <h3 className="title">Lịch</h3>
          <div className="widget-content">
            <CalendarWidget />
          </div>
        </div>
        <div className="widget HTML" id="HTML10">
          <WeatherWidget />
        </div>
      </div>
    </aside>
  );
}
