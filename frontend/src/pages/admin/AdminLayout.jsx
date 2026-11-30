import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { Spinner } from '../../components/common';
import Logo from '../../components/Logo';

const NAV = [
  ['/admin', 'speedometer2', 'Dashboard', true],
  ['/admin/products', 'box-seam', 'Products'],
  ['/admin/categories', 'tags', 'Categories'],
  ['/admin/orders', 'receipt', 'Orders'],
  ['/admin/users', 'people', 'Users'],
  ['/admin/discounts', 'percent', 'Discount codes'],
];

export default function AdminLayout() {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login?redirect=/admin" replace />;
  if (user.role !== 'admin') return <Navigate to="/" replace />;

  return (
    <div className="admin-shell">
      <aside className={`admin-sidebar ${open ? 'open' : ''}`}>
        <Link to="/admin" className="brand text-white px-3 py-3"><Logo size={30} inverted /> <span className="badge fs-7 mono" style={{ background: 'var(--accent)' }}>ADMIN</span></Link>
        <nav className="nav flex-column px-2">
          {NAV.map(([to, icon, label, end]) => (
            <NavLink key={to} to={to} end={end} className="nav-link"><i className={`bi bi-${icon} me-2`} />{label}</NavLink>
          ))}
        </nav>
        <div className="mt-auto p-3 small">
          <Link to="/" className="d-block text-white-50 mb-2"><i className="bi bi-shop me-2" />View store</Link>
          <button className="btn btn-sm btn-outline-light w-100" onClick={logout}><i className="bi bi-box-arrow-right me-1" />Sign out</button>
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <button className="btn btn-link d-lg-none" onClick={() => setOpen((o) => !o)} aria-label="Toggle menu"><i className="bi bi-list fs-4" /></button>
          <div className="ms-auto small text-muted"><i className="bi bi-person-badge me-1" />{user.fullName}</div>
        </header>
        <div className="p-3 p-md-4"><Outlet /></div>
      </div>
      {open && <div className="admin-backdrop d-lg-none" onClick={() => setOpen(false)} />}
    </div>
  );
}
