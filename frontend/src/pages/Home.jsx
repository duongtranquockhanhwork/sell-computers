import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { vnd } from '../lib/format';
import { usePageMeta } from '../lib/seo';
import { recentlyViewed } from '../lib/shopping';
import { PagedProducts } from '../components/common';
import { HeroWords, useHeroEntrance } from '../lib/motion';

const ICONS = { laptop: 'laptop', desktop: 'pc-display', monitor: 'display', cpu: 'cpu', gpu: 'gpu-card', ram: 'memory', storage: 'device-ssd', motherboard: 'motherboard', psu: 'plug' };

const NEEDS = [
  ['controller', 'Gaming', '/products?tag=gaming'], ['briefcase', 'Office', '/products?tag=office'],
  ['mortarboard', 'Students', '/products?tag=student'], ['palette', 'Creators', '/products?tag=creator'],
  ['pc-display-horizontal', 'Workstation', '/products?tag=workstation'], ['piggy-bank', 'Budget picks', '/products?tag=budget&sort=price_asc'],
];

const PERKS = [
  ['truck', 'Fast delivery', 'Free from 5,000,000₫'],
  ['shield-check', 'Genuine warranty', 'Up to 36 months'],
  ['coin', '10% back', 'As loyalty points'],
  ['person-check', 'Guest checkout', 'No account needed'],
];

// Biggest current discount
function DealOfTheDay() {
  const [p, setP] = useState(null);
  useEffect(() => {
    api.get('/products?onSale=true&sort=discount&limit=1').then((r) => setP(r.items[0] || null)).catch(() => {});
  }, []);
  if (!p) return <div className="deal-card" aria-hidden="true" />;
  return (
    <Link to={`/products/${p.slug}`} className="deal-card">
      <div className="d-flex justify-content-between align-items-center">
        <span className="deal-label">Biggest discount today</span>
        <span className="badge text-bg-danger mono">-{p.discountPercent}%</span>
      </div>
      <div className="deal-img"><img src={p.image} alt={p.name} data-hero-photo /></div>
      <div className="deal-name">{p.name}</div>
      <div className="d-flex align-items-baseline gap-2 mt-1">
        <span className="deal-price">{vnd(p.price)}</span>
        {p.compareAtPrice && <del>{vnd(p.compareAtPrice)}</del>}
      </div>
      <div className="go"><span>View the deal</span><i className="bi bi-arrow-right" /></div>
    </Link>
  );
}

function Hero({ productCount, brandCount }) {
  const scope = useRef(null);
  useHeroEntrance(scope);
  return (
    <section className="home-hero" ref={scope}>
      <div className="container">
        <div className="row g-3">
          <div className="col-lg-8">
            <div className="hero-panel">
              <h1 className="hero-title"><HeroWords text="Computers and parts for gaming, study and work" /></h1>
              <p className="hero-lead" data-hero-follow>
                {productCount > 0 ? `${productCount} laptops, desktop PCs, monitors and components` : 'Laptops, desktop PCs, monitors and components'}
                {brandCount > 0 ? ` from ${brandCount} brands` : ''}, each listed with its full specifications and the official manufacturer warranty
              </p>
              <div className="d-flex gap-2 flex-wrap" data-hero-follow>
                <Link to="/products" className="btn btn-primary btn-lg">Browse all products</Link>
                <Link to="/products?onSale=true&sort=discount" className="btn btn-outline-primary btn-lg">See current deals</Link>
              </div>
            </div>
          </div>
          <div className="col-lg-4"><DealOfTheDay /></div>
        </div>
        <div className="perks mt-3">
          {PERKS.map(([icon, title, text]) => (
            <div className="perk" key={title}><i className={`bi bi-${icon}`} /><div><b>{title}</b><span>{text}</span></div></div>
          ))}
        </div>
      </div>
    </section>
  );
}

function SectionHead({ title, sub, link, extra }) {
  return (
    <div className="section-head">
      <h2 className="section-title">{title}</h2>
      {sub && <span className="section-sub d-none d-md-inline">{sub}</span>}
      <div className="d-flex align-items-center gap-3 ms-auto">
        {extra}
        {link && <Link to={link} className="section-link">View all <i className="bi bi-arrow-right link-arrow" /></Link>}
      </div>
    </div>
  );
}

function Section({ title, sub, link, query, items, perPage = 4, extra }) {
  return (
    <section className="home-section">
      <SectionHead title={title} sub={sub} link={link} extra={extra} />
      <PagedProducts query={query} items={items} perPage={perPage} />
    </section>
  );
}

// Category section with brand tabs
function CategorySection({ cat }) {
  const [brands, setBrands] = useState([]);
  const [brand, setBrand] = useState('');
  useEffect(() => { api.get(`/brands?category=${cat.slug}`).then((r) => setBrands(r.brands.slice(0, 4))).catch(() => {}); }, [cat.slug]);
  const tabs = (
    <div className="brand-tabs d-none d-md-flex">
      <button className={!brand ? 'active' : ''} onClick={() => setBrand('')}>All</button>
      {brands.map((b) => <button key={b.name} className={brand === b.name ? 'active' : ''} onClick={() => setBrand(b.name)}>{b.name}</button>)}
    </div>
  );
  return (
    <Section title={cat.name} link={`/category/${cat.slug}`} extra={tabs}
      query={{ category: cat.slug, brand: brand || undefined, sort: 'best_selling' }} />
  );
}

export default function Home() {
  const [cats, setCats] = useState([]);
  const [brands, setBrands] = useState([]);
  const [recent, setRecent] = useState([]);
  usePageMeta({});

  useEffect(() => {
    api.get('/categories').then((r) => setCats(r.categories)).catch(() => {});
    api.get('/brands').then((r) => setBrands(r.brands)).catch(() => {});
    const slugs = recentlyViewed();
    if (slugs.length) api.get(`/products/by-slugs?slugs=${slugs.join(',')}`).then((r) => setRecent(r.items)).catch(() => {});
  }, []);

  const sectionCats = ['laptops', 'desktop-pcs', 'monitors', 'graphics-cards', 'storage'].map((s) => cats.find((c) => c.slug === s)).filter(Boolean);
  const productCount = cats.reduce((n, c) => n + (c.productCount || 0), 0);

  return (
    <>
      <Hero productCount={productCount} brandCount={brands.length} />
      <div className="container">
        <section className="home-section mt-4">
          <SectionHead title="Shop by category" link="/products" />
          <div className="cat-grid">
            {cats.map((c) => (
              <Link key={c.slug} to={`/category/${c.slug}`} className="cat-tile">
                <i className={`bi bi-${ICONS[c.icon] || 'box'}`} />
                <span className="name">{c.name}</span>
                <span className="count">{c.productCount} products</span>
              </Link>
            ))}
          </div>
          <div className="need-row">
            <span className="label">Shopping for</span>
            {NEEDS.map(([icon, label, to]) => (
              <Link key={label} to={to} className="need-tile"><i className={`bi bi-${icon}`} />{label}</Link>
            ))}
          </div>
        </section>

        <Section title="New products" sub="Added to the store most recently" link="/products?sort=newest" query={{ sort: 'newest' }} />
        <Section title="Best sellers" sub="Ranked by units sold" link="/products?sort=best_selling" query={{ sort: 'best_selling' }} />
        <Section title="On sale now" sub="Biggest discounts first" link="/products?onSale=true&sort=discount" query={{ onSale: 'true', sort: 'discount' }} />
        {sectionCats.map((c) => <CategorySection key={c.slug} cat={c} />)}

        {brands.length > 0 && (
          <section className="home-section">
            <SectionHead title="Shop by brand" />
            <div className="brand-strip">
              {brands.map((b) => <Link key={b.name} to={`/products?brand=${encodeURIComponent(b.name)}`} className="brand-pill">{b.name}<span>{b.count}</span></Link>)}
            </div>
          </section>
        )}

        {recent.length > 0 && <Section title="Recently viewed" items={recent} />}
      </div>
    </>
  );
}
