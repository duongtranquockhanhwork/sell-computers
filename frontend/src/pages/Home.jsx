import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { vnd } from '../lib/format';
import { usePageMeta } from '../lib/seo';
import { recentlyViewed } from '../lib/shopping';
import { PagedProducts } from '../components/common';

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

const pad = (n) => String(n).padStart(2, '0');

// The biggest discount of the moment, taken from the live catalogue.
function DealOfTheDay() {
  const [p, setP] = useState(null);
  useEffect(() => {
    api.get('/products?onSale=true&sort=discount&limit=1').then((r) => setP(r.items[0] || null)).catch(() => {});
  }, []);
  if (!p) return <div className="deal-card" aria-hidden="true" />;
  return (
    <Link to={`/products/${p.slug}`} className="deal-card">
      <div className="d-flex justify-content-between align-items-center">
        <span className="eyebrow"><span className="dot" />Deal of the day</span>
        <span className="badge text-bg-danger mono">-{p.discountPercent}%</span>
      </div>
      <div className="deal-img"><img src={p.image} alt={p.name} /></div>
      <div className="deal-name">{p.name}</div>
      <div className="d-flex align-items-baseline gap-2 mt-1">
        <span className="deal-price">{vnd(p.price)}</span>
        {p.compareAtPrice && <del>{vnd(p.compareAtPrice)}</del>}
      </div>
      <div className="go"><span>View the deal</span><i className="bi bi-arrow-right" /></div>
    </Link>
  );
}

function Hero({ productCount, categoryCount }) {
  return (
    <section className="home-hero">
      <div className="container">
        <div className="row g-3">
          <div className="col-lg-8">
            <div className="hero-panel">
              <div className="eyebrow">Computers &amp; components store</div>
              <h1 className="hero-title">The right hardware, <em>without the guesswork.</em></h1>
              <p className="hero-lead">Laptops, desktop PCs, monitors and every part to build or upgrade one. Clear specifications, honest prices, delivered across Vietnam.</p>
              <div className="d-flex gap-2 flex-wrap mt-4">
                <Link to="/products" className="btn btn-primary btn-lg px-4">Shop all products</Link>
                <Link to="/products?onSale=true&sort=discount" className="btn btn-outline-primary btn-lg px-4">Today&apos;s deals</Link>
              </div>
              <div className="hero-facts">
                <div><b>{productCount || '-'}</b><span>products in stock</span></div>
                <div><b>{categoryCount || '-'}</b><span>categories</span></div>
                <div><b>36 mo</b><span>max. warranty</span></div>
                <div><b>10%</b><span>back in points</span></div>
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

function SectionHead({ index, title, sub, link, extra }) {
  return (
    <div className="section-head">
      {index && <span className="section-index">{pad(index)}</span>}
      <h2 className="section-title">{title}</h2>
      {sub && <span className="section-sub d-none d-md-inline">{sub}</span>}
      <div className="d-flex align-items-center gap-3 ms-auto">
        {extra}
        {link && <Link to={link} className="section-link">View all <i className="bi bi-arrow-right" /></Link>}
      </div>
    </div>
  );
}

function Section({ index, title, sub, link, query, items, perPage = 4, extra }) {
  return (
    <section className="home-section">
      <SectionHead index={index} title={title} sub={sub} link={link} extra={extra} />
      <PagedProducts query={query} items={items} perPage={perPage} />
    </section>
  );
}

// Category block with brand tabs to narrow it down without leaving the page.
function CategorySection({ cat, index }) {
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
    <Section index={index} title={cat.name} link={`/category/${cat.slug}`} extra={tabs}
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
      <Hero productCount={productCount} categoryCount={cats.length} />
      <div className="container">
        <section className="home-section mt-4">
          <SectionHead index={1} title="Shop by category" link="/products" />
          <div className="cat-grid">
            {cats.map((c, i) => (
              <Link key={c.slug} to={`/category/${c.slug}`} className="cat-tile">
                <span className="num">{pad(i + 1)}</span>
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

        <Section index={2} title="New Products" sub="Just arrived in the store" link="/products?sort=newest" query={{ sort: 'newest' }} />
        <Section index={3} title="Best Sellers" sub="What other customers buy most" link="/products?sort=best_selling" query={{ sort: 'best_selling' }} />
        <Section index={4} title="On sale now" sub="Biggest discounts first" link="/products?onSale=true&sort=discount" query={{ onSale: 'true', sort: 'discount' }} />
        {sectionCats.map((c, i) => <CategorySection key={c.slug} cat={c} index={5 + i} />)}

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
