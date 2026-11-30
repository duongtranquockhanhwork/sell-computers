import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useCart } from '../lib/cart';
import { useShopping } from '../lib/shopping';
import { CompareBar, FloatingWidgets, MiniCart } from './Widgets';
import { vnd } from '../lib/format';
import Logo from './Logo';

function SearchBox() {
  const navigate = useNavigate();
  const location = useLocation();
  const [q, setQ] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (location.pathname === '/products') setQ(params.get('q') || '');
  }, [location]);

  useEffect(() => {
    if (q.trim().length < 2) return setSuggestions([]);
    const t = setTimeout(() => {
      api.get(`/search/suggest?q=${encodeURIComponent(q.trim())}`).then((r) => setSuggestions(r.suggestions || [])).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const close = (e) => boxRef.current && !boxRef.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const submit = (e) => {
    e.preventDefault();
    setOpen(false);
    navigate(`/products?q=${encodeURIComponent(q.trim())}`);
  };

  return (
    <form className="search-box position-relative flex-grow-1" onSubmit={submit} ref={boxRef} role="search">
      <div className="input-group">
        <input
          className="form-control"
          type="search"
          placeholder="Search laptops, GPUs, SSDs..."
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          aria-label="Search products"
        />
        <button className="btn btn-primary" type="submit" aria-label="Search"><i className="bi bi-search" /><span className="d-none d-xl-inline ms-2">Search</span></button>
      </div>
      {open && suggestions.length > 0 && (
        <div className="list-group position-absolute w-100 shadow suggest-list">
          {suggestions.map((s) => (
            <Link key={s.slug} to={`/products/${s.slug}`} className="list-group-item list-group-item-action d-flex justify-content-between" onClick={() => setOpen(false)}>
              <span className="text-truncate">{s.name}</span>
              {s.price ? <span className="text-muted small ms-2 text-nowrap">{vnd(s.price)}</span> : null}
            </Link>
          ))}
        </div>
      )}
    </form>
  );
}

export function Header() {
  const { user, logout } = useAuth();
  const { count } = useCart();
  const { wishIds } = useShopping();
  const navigate = useNavigate();
  const [cats, setCats] = useState([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  useEffect(() => { api.get('/categories').then((r) => setCats(r.categories)).catch(() => {}); }, []);
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  return (
    <header className="site-header sticky-top">
      <div className="topbar d-none d-lg-block">
        <div className="container d-flex justify-content-between align-items-center">
          <span>
            Free delivery from 5,000,000₫<span className="sep">/</span>10% back in loyalty points<span className="sep">/</span>Genuine warranty
          </span>
          <span>
            <Link to="/track-order">Track an order</Link><span className="sep">/</span><a href="tel:19000000">Hotline 1900 0000</a>
          </span>
        </div>
      </div>
      <nav className="navbar navbar-expand-lg">
        <div className="container gap-2 gap-lg-4">
          <Link to="/" className="brand" aria-label="TechHaven home"><Logo size={34} /></Link>
          <div className="d-none d-lg-flex flex-grow-1"><SearchBox /></div>
          <div className="d-flex align-items-center gap-1 ms-auto">
            <Link to="/wishlist" className="header-action" aria-label="Wish list">
              <i className="bi bi-heart" /><span className="d-none d-xl-inline">Wish list</span>
              {wishIds.length > 0 && <span className="count">{wishIds.length}</span>}
            </Link>
            {user ? (
              <div className="dropdown">
                <button className="header-action dropdown-toggle" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen}>
                  <i className="bi bi-person" /> <span className="d-none d-md-inline">{user.fullName.split(' ').slice(-1)[0]}</span>
                </button>
                <ul className={`dropdown-menu dropdown-menu-end ${menuOpen ? 'show' : ''}`}>
                  <li className="dropdown-header">{user.email}</li>
                  {user.role === 'admin' && <li><Link className="dropdown-item" to="/admin"><i className="bi bi-speedometer2 me-2" />Admin dashboard</Link></li>}
                  <li><Link className="dropdown-item" to="/account"><i className="bi bi-person me-2" />My profile</Link></li>
                  <li><Link className="dropdown-item" to="/account/orders"><i className="bi bi-receipt me-2" />My orders</Link></li>
                  <li><span className="dropdown-item-text small text-muted"><i className="bi bi-gem me-2" />{user.loyaltyPoints} points</span></li>
                  <li><hr className="dropdown-divider" /></li>
                  <li><button className="dropdown-item" onClick={async () => { await logout(); navigate('/'); }}><i className="bi bi-box-arrow-right me-2" />Sign out</button></li>
                </ul>
              </div>
            ) : (
              <Link to="/login" className="header-action" aria-label="Sign in"><i className="bi bi-person" /><span className="d-none d-md-inline">Sign in</span></Link>
            )}
            <Link to="/cart" className="header-action" aria-label="Shopping cart">
              <i className="bi bi-bag" /><span className="d-none d-md-inline">Cart</span>
              {count > 0 && <span className="count">{count}</span>}
            </Link>
          </div>
          <div className="w-100 d-lg-none"><SearchBox /></div>
        </div>
      </nav>
      <div className="catbar">
        <div className="container d-flex overflow-auto">
          <NavLink to="/products" end className="catbar-link">All products</NavLink>
          {cats.map((c) => (
            <NavLink key={c.slug} to={`/category/${c.slug}`} className="catbar-link">{c.name}</NavLink>
          ))}
          <Link to="/products?onSale=true&sort=discount" className="catbar-link deals ms-auto ps-3"><i className="bi bi-tag me-1" />Deals</Link>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer mt-5">
      <div className="container pt-5 pb-4">
        <div className="row g-4">
          <div className="col-md-4">
            <Link to="/" className="brand mb-3"><Logo size={34} inverted /></Link>
            <p className="mb-0" style={{ maxWidth: '34ch' }}>Computers and computer components with genuine warranty, fast delivery and honest advice.</p>
          </div>
          <div className="col-6 col-md-2">
            <h6>Shop</h6>
            <ul className="list-unstyled">
              <li><Link to="/category/laptops">Laptops</Link></li>
              <li><Link to="/category/desktop-pcs">Desktop PCs</Link></li>
              <li><Link to="/category/graphics-cards">Graphics cards</Link></li>
              <li><Link to="/category/storage">Storage</Link></li>
            </ul>
          </div>
          <div className="col-6 col-md-3">
            <h6>Customer care</h6>
            <ul className="list-unstyled">
              <li><Link to="/track-order">Track an order</Link></li>
              <li><Link to="/wishlist">Wish list</Link></li>
              <li><Link to="/compare">Compare products</Link></li>
              <li><Link to="/cart">Shopping cart</Link></li>
              <li><Link to="/forgot-password">Recover password</Link></li>
            </ul>
          </div>
          <div className="col-md-3">
            <h6>Contact</h6>
            <ul className="list-unstyled">
              <li>19 Nguyen Huu Tho, District 7, HCMC</li>
              <li><a href="tel:19000000">1900 0000</a> · 8:00 - 21:00 daily</li>
            </ul>
          </div>
        </div>
        <div className="footer-bottom mt-4 pt-3 d-flex flex-wrap justify-content-between gap-2">
          <span>© {new Date().getFullYear()} TechHaven</span>
          <span>Web Programming with Node.js · 502070</span>
        </div>
      </div>
    </footer>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="d-flex flex-column min-vh-100">
      <Header />
      <main className="flex-grow-1">
        <Outlet />
      </main>
      <Footer />
      <MiniCart />
      <CompareBar />
      <FloatingWidgets />
    </div>
  );
}
