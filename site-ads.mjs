const row = document.createElement('aside');
row.setAttribute('aria-label', 'Advertisements');
row.style.cssText = 'width:min(1100px,96%);margin:1.5rem auto;display:grid;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr))';
for (const index of [3, 4, 5]) {
  const card = document.createElement('div');
  card.className = 'google-adsense-unit-card';
  card.dataset.adsenseCard = '';
  card.dataset.adSlotIdx = index;
  card.innerHTML = `
    <div class="google-adsense-topbar">Advertisement</div>
    <ins style="display:block" data-ad-client="ca-pub-9780378328307996"
         data-ad-slot="8678438813" data-ad-format="auto"></ins>
    <a class="google-adsense-fallback-body ext-ad-link" target="_blank" rel="noopener noreferrer sponsored">
      <strong class="google-adsense-title ext-ad-title"></strong>
      <span class="google-adsense-desc ext-ad-desc"></span>
      <span class="google-adsense-url ext-ad-domain"></span>
      <span class="google-adsense-cta ext-ad-cta"></span>
    </a>`;
  row.append(card);
}

let enabled = false;
let loader;
let loaderReady = false;
const slotObserver = new ResizeObserver(() => initGoogleAdsenseUnit());
export function initGoogleAdsenseUnit() {
  if (!enabled || localStorage.getItem('canplaychess_cookie_consent') !== 'accepted_all') return;
  const slots = document.querySelectorAll('ins[data-ad-slot]:not([data-adsense-initialized]):not([data-adsbygoogle-status])');
  for (const slot of slots) slotObserver.observe(slot);
  if (!loader) {
    loader = document.createElement('script');
    loader.async = true;
    loader.crossOrigin = 'anonymous';
    loader.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9780378328307996';
    loader.onload = () => {
      loaderReady = true;
      initGoogleAdsenseUnit();
    };
    loader.onerror = () => console.warn('AdSense unavailable. Showing promotional cards.');
    document.head.append(loader);
  }
  if (!loaderReady) return;
  for (const slot of slots) {
    if (!slot.offsetWidth) continue;
    try {
      slot.classList.add('adsbygoogle');
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      slot.dataset.adsenseInitialized = 'true';
      slotObserver.unobserve(slot);
    } catch (error) {
      slot.classList.remove('adsbygoogle');
      console.warn('AdSense slot unavailable:', error);
    }
  }
}
window.initGoogleAdsenseUnit = initGoogleAdsenseUnit;

export function setAdAudience(user) {
  enabled = user?.hasAds !== false && !['no-ads', 'noads_yearly', 'noads_monthly'].includes(user?.plan);
  document.body.classList.toggle('cpc-no-ads', !enabled);
  if (!enabled) {
    row.remove();
    return;
  }
  if (!row.isConnected) document.querySelector('.home-footer').before(row);
  syncPartnerAdCards();
  initGoogleAdsenseUnit();
}

const OTHER_PEOPLES_PARTNER_ADS = [
  {
    sponsor: 'NBA • LA Lakers',
    icon: '🏀',
    bg: 'linear-gradient(135deg,#552583,#fdb927)',
    title: 'Los Angeles Lakers — Official NBA Tickets & Gear',
    desc: 'Watch Live NBA Games, Schedule, Scores & Official Team Store',
    domain: 'www.nba.com/lakers',
    url: 'https://www.nba.com/lakers',
    cta: 'View Schedule ↗'
  },
  {
    sponsor: 'Amazon Prime',
    icon: '📦',
    bg: 'linear-gradient(135deg,#ea580c,#0f172a)',
    title: 'Amazon Prime — Fast Free Same-Day Delivery & Deals',
    desc: 'Shop Electronics, Home, Fashion & Stream Prime Video',
    domain: 'www.amazon.com',
    url: 'https://www.amazon.com/',
    cta: 'Shop Deals ↗'
  },
  {
    sponsor: 'Apple Store',
    icon: '🍎',
    bg: 'linear-gradient(135deg,#2563eb,#0f172a)',
    title: 'Apple — iPhone 16 Pro, MacBook Air & iPad Pro',
    desc: 'Trade In Your Device & Experience Apple Intelligence',
    domain: 'www.apple.com',
    url: 'https://www.apple.com/',
    cta: 'Explore Apple ↗'
  },
  {
    sponsor: 'Expedia Travel',
    icon: '✈️',
    bg: 'linear-gradient(135deg,#0284c7,#0f172a)',
    title: 'Expedia — Flights, Hotels, Resorts & Car Rentals',
    desc: 'Save Up to 30% When You Bundle Flights + Hotels Worldwide',
    domain: 'www.expedia.com',
    url: 'https://www.expedia.com/',
    cta: 'Book Trip ↗'
  },
  {
    sponsor: 'Nike Sportswear',
    icon: '👟',
    bg: 'linear-gradient(135deg,#dc2626,#0f172a)',
    title: 'Nike — Air Jordan, Running Shoes & Pro Gear',
    desc: "New Arrivals in Men's, Women's & Kids' Footwear",
    domain: 'www.nike.com',
    url: 'https://www.nike.com/',
    cta: 'Shop Nike ↗'
  },
  {
    sponsor: 'Tesla Motors',
    icon: '🚗',
    bg: 'linear-gradient(135deg,#059669,#0f172a)',
    title: 'Tesla — Model Y, Model 3 & Cybertruck Electric',
    desc: 'Schedule a Demo Drive & Explore Clean Solar Energy',
    domain: 'www.tesla.com',
    url: 'https://www.tesla.com/',
    cta: 'Order Now ↗'
  },
  {
    sponsor: 'Netflix Streaming',
    icon: '🎬',
    bg: 'linear-gradient(135deg,#b91c1c,#0f172a)',
    title: 'Netflix — Watch Hit Movies, TV Series & Live Events',
    desc: 'Stream Unlimited 4K Ultra HD Shows on Any Device',
    domain: 'www.netflix.com',
    url: 'https://www.netflix.com/',
    cta: 'Watch Now ↗'
  },
  {
    sponsor: 'DoorDash Delivery',
    icon: '🍔',
    bg: 'linear-gradient(135deg,#e11d48,#0f172a)',
    title: 'DoorDash — Local Restaurants & Groceries Delivered',
    desc: '$0 Delivery Fee on Your First Month with DashPass',
    domain: 'www.doordash.com',
    url: 'https://www.doordash.com/',
    cta: 'Order Food ↗'
  },
  {
    sponsor: 'Spotify Premium',
    icon: '🎧',
    bg: 'linear-gradient(135deg,#16a34a,#0f172a)',
    title: 'Spotify Premium — Ad-Free Music, Podcasts & Books',
    desc: 'Listen Offline with High-Fidelity Audio Everywhere',
    domain: 'www.spotify.com',
    url: 'https://www.spotify.com/',
    cta: 'Listen Free ↗'
  },
  {
    sponsor: 'Booking.com',
    icon: '🏨',
    bg: 'linear-gradient(135deg,#1d4ed8,#0f172a)',
    title: 'Booking.com — Worldwide Hotels, Homes & Vacation Stays',
    desc: 'Free Cancellation on Most Rooms & Genius Member Discounts',
    domain: 'www.booking.com',
    url: 'https://www.booking.com/',
    cta: 'Find Stays ↗'
  },
  {
    sponsor: 'Samsung Galaxy',
    icon: '📺',
    bg: 'linear-gradient(135deg,#4f46e5,#0f172a)',
    title: 'Samsung — 8K Neo QLED TVs & Galaxy S25 Ultra',
    desc: 'Save Big on Smart TVs, Appliances & Galaxy Tablets',
    domain: 'www.samsung.com',
    url: 'https://www.samsung.com/',
    cta: 'Shop Samsung ↗'
  },
  {
    sponsor: 'Rolex Timepieces',
    icon: '⌚',
    bg: 'linear-gradient(135deg,#047857,#0f172a)',
    title: 'Rolex — Official Perpetual Swiss Luxury Watches',
    desc: 'Explore the Submariner, Daytona & Datejust Collections',
    domain: 'www.rolex.com',
    url: 'https://www.rolex.com/',
    cta: 'Discover ↗'
  }
];
function syncPartnerAdCards() {
  document.querySelectorAll('[data-adsense-card][data-ad-slot-idx]').forEach((card) => {
    const slotIdx = Number(card.getAttribute('data-ad-slot-idx')) || 0;
    const ad = OTHER_PEOPLES_PARTNER_ADS[(partnerAdRotOffset + slotIdx) % OTHER_PEOPLES_PARTNER_ADS.length];
    const sponsorEl = card.querySelector('.ext-ad-sponsor');
    const bgEl = card.querySelector('.ext-ad-bg');
    const iconEl = card.querySelector('.ext-ad-icon');
    const titleEl = card.querySelector('.ext-ad-title');
    const descEl = card.querySelector('.ext-ad-desc');
    const domainEl = card.querySelector('.ext-ad-domain');
    const ctaEl = card.querySelector('.ext-ad-cta');
    const linkEl = card.querySelector('.ext-ad-link');
    if (sponsorEl) sponsorEl.textContent = ad.sponsor;
    if (bgEl) bgEl.style.background = ad.bg;
    if (iconEl) iconEl.textContent = ad.icon;
    if (titleEl) titleEl.textContent = ad.title;
    if (descEl) descEl.textContent = ad.desc;
    if (domainEl) domainEl.textContent = ad.domain;
    if (ctaEl) ctaEl.textContent = ad.cta;
    if (linkEl) linkEl.href = ad.url;
  });
}
let partnerAdRotOffset = 0;
setInterval(() => {
  if (!enabled || document.hidden) return;
  partnerAdRotOffset = (partnerAdRotOffset + 1) % OTHER_PEOPLES_PARTNER_ADS.length;
  syncPartnerAdCards();
}, 6000);

if (document.querySelector('script[src^="./site-ads.mjs"]')) {
  try {
    setAdAudience(JSON.parse(localStorage.getItem('canplaychess_user_profile') || 'null'));
  } catch (error) {
    console.warn('Cannot determine the saved ad preference:', error);
  }
}
