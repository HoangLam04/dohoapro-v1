import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { useFavorites } from '../context/FavoritesContext';

export function FavoritesPage() {
  const { favorites, removeFavorite } = useFavorites();
  const keys = Object.keys(favorites).reverse();

  useEffect(() => {
    document.title = 'Yêu thích — DoHoa Pro';
  }, []);

  return (
    <AppLayout showSidebars={false} breadcrumbCurrent="Yêu thích">
      <div className="item-page">
        <h1 className="item-title">Danh sách yêu thích</h1>
        <div className="item-body" id="fav-page">
          {keys.length === 0 ? (
            <div className="fav-empty">
              Bạn chưa có mục yêu thích nào.
              <br />
              Bấm biểu tượng trái tim trên ảnh bài viết để lưu.
              <div style={{ marginTop: 18 }}>
                <Link to="/" className="dp-btn">
                  Khám phá tài nguyên
                </Link>
              </div>
            </div>
          ) : (
            <div className="fav-grid">
              {keys.map((url) => {
                const it = favorites[url];
                return (
                  <div className="fav-card" key={url}>
                    <Link to={url}>
                      {it.img && <img src={it.img} alt={it.title || ''} loading="lazy" />}
                      <span>{it.title || url}</span>
                    </Link>
                    <button type="button" onClick={() => removeFavorite(url)}>
                      Bỏ thích
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
