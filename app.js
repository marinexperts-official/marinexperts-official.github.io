const navigationEntry = performance.getEntriesByType('navigation')[0];
if (navigationEntry?.type === 'reload') {
  history.scrollRestoration = 'manual';
  history.replaceState(null, '', `${location.pathname}${location.search}`);
  window.scrollTo(0, 0);
}

const menuButton = document.querySelector('.menu-toggle');
const topbar = menuButton?.closest('.topbar');
const setMenuOpen = open => {
  if (!menuButton || !topbar) return;
  topbar.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
};
if (menuButton && topbar) {
  menuButton.addEventListener('click', () => setMenuOpen(!topbar.classList.contains('menu-open')));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && topbar.classList.contains('menu-open')) {
      setMenuOpen(false);
      menuButton.focus();
    }
  });
}

const heroVideo = document.querySelector('.hero-background-video');
// The welcome video can be a YouTube embed instead of a video element.
if (heroVideo && heroVideo.tagName === 'VIDEO') {
  const mobileLayout = window.matchMedia('(max-width: 640px)');
  const updateHeroVideo = () => {
    const source = mobileLayout.matches ? heroVideo.dataset.mobileSrc : heroVideo.dataset.desktopSrc;
    if (heroVideo.getAttribute('src') === source) return;
    heroVideo.setAttribute('src', source);
    heroVideo.load();
    heroVideo.play().catch(() => {});
  };
  updateHeroVideo();
  if (mobileLayout.addEventListener) mobileLayout.addEventListener('change', updateHeroVideo);
  else mobileLayout.addListener(updateHeroVideo);
}

const campaignImpact = document.querySelector('.campaign-impact');
const campaignCounters = [...document.querySelectorAll('[data-count-up]')];
if (campaignImpact && campaignCounters.length) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const startCampaignCount = () => {
    if (reducedMotion) return;
    const formatter = new Intl.NumberFormat();
    const counters = campaignCounters.map(element => ({
      element,
      target: Number(element.dataset.target),
      suffix: element.dataset.suffix || ''
    }));
    counters.forEach(({ element, suffix }) => { element.textContent = `0${suffix}`; });
    const startedAt = performance.now();
    const duration = 4200;
    const update = now => {
      const progress = Math.min((now - startedAt) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      counters.forEach(({ element, target, suffix }) => {
        element.textContent = `${formatter.format(Math.floor(target * eased))}${suffix}`;
      });
      if (progress < 1) requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
  };
  if ('IntersectionObserver' in window) {
    const campaignObserver = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        campaignObserver.disconnect();
        startCampaignCount();
      }
    }, { threshold: .2 });
    campaignObserver.observe(campaignImpact);
  } else {
    startCampaignCount();
  }
}

topbar?.querySelectorAll('.nav-links a').forEach(link => link.addEventListener('click', () => setMenuOpen(false)));

const revealItems = document.querySelectorAll('.intro-body,.stat-band,.vehicle-card,.recognition-card,.school-photo,.school-teaser-copy,.school-gallery-preview,.school-gallery-group,.person-card,.gallery-tile,.value-grid article');
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); }
  }), { threshold: .1 });
  revealItems.forEach((item, index) => { item.classList.add('reveal'); item.style.transitionDelay = `${(index % 4) * 70}ms`; observer.observe(item); });
}

document.querySelectorAll('.vehicle-image').forEach(panel => {
  const name = panel.classList.contains('image-mako') ? 'mako' : panel.classList.contains('image-orca') ? 'orca' : null;
  if (!name) return;
  panel.querySelector('.mini-rov')?.remove();
  const image = document.createElement('img');
  image.className = 'vehicle-cutout';
  image.src = name === 'mako' ? 'assets/mako.webp' : 'assets/orca.webp';
  image.alt = `${name === 'orca' ? 'Orca' : 'Mako'}, MarineXperts remotely operated vehicle`;
  panel.append(image);
});

const journeyTrack = document.querySelector('.journey-track');
if (journeyTrack) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) {
    journeyTrack.style.setProperty('--journey-progress', '100%');
  } else {
    let queued = false;
    const updateJourneyProgress = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        const rect = journeyTrack.getBoundingClientRect();
        const point = window.innerHeight * 0.68;
        const progress = Math.min(1, Math.max(0, (point - rect.top) / Math.max(1, rect.height)));
        journeyTrack.style.setProperty('--journey-progress', `${Math.round(progress * 100)}%`);
        queued = false;
      });
    };
    window.addEventListener('scroll', updateJourneyProgress, { passive: true });
    window.addEventListener('resize', updateJourneyProgress);
    updateJourneyProgress();
  }
}

// Every card is its own gallery. It shows one of its photos at a time, changes
// to the next every three seconds, and opens the whole set when a visitor taps it.
const galleryCards = [...document.querySelectorAll('.mosaic-tile, .photo-card')]
  .map(tile => ({ tile, photos: [...tile.querySelectorAll('img.mosaic-photo')] }))
  .filter(card => card.photos.length);

if (galleryCards.length) {
  const STEP_MS = 3000;

  galleryCards.forEach(({ tile, photos }) => {
    photos.forEach((photo, index) => {
      photo.classList.toggle('is-current', index === 0);
    });
    tile.dataset.photoCount = String(photos.length);
    if (photos.length > 1) tile.classList.add('has-slides');
    tile.tabIndex = 0;
    tile.setAttribute('role', 'button');
    tile.setAttribute('aria-label', `${(tile.querySelector('b')?.textContent || 'Photo').trim()}, ${photos.length} photo${photos.length === 1 ? '' : 's'}`);
  });

  // One clock for the page: each card moves on its own beat, staggered a little
  // so the row does not flash in unison.
  let cardIndex = 0;
  let held = false;
  let resumeTimer = null;
  const advanceAll = () => {
    if (held || document.hidden || document.body.classList.contains('lightbox-open')) return;
    galleryCards.forEach(({ tile, photos }) => {
      if (photos.length < 2) return;
      if (!tile.dataset.visible || tile.dataset.visible === 'false') return;
      const current = photos.findIndex(photo => photo.classList.contains('is-current'));
      const next = (current + 1) % photos.length;
      photos[current]?.classList.remove('is-current');
      photos[next]?.classList.add('is-current');
    });
    cardIndex += 1;
  };
  const hold = () => {
    held = true;
    if (resumeTimer) clearTimeout(resumeTimer);
    resumeTimer = setTimeout(() => { held = false; }, 9000);
  };
  galleryCards.forEach(({ tile }) => {
    ['pointerdown', 'touchstart', 'mouseenter', 'focusin'].forEach(type => {
      tile.addEventListener(type, hold, { passive: true });
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        entries.forEach(entry => { tile.dataset.visible = entry.isIntersecting ? 'true' : 'false'; });
      }, { threshold: 0.35 }).observe(tile);
    }
  });
  setInterval(advanceAll, STEP_MS);

  // The full set, full screen.
  const lightbox = document.createElement('div');
  lightbox.className = 'gallery-lightbox';
  lightbox.hidden = true;
  lightbox.innerHTML = '<div class="gallery-lightbox-inner" role="dialog" aria-modal="true" aria-label="Photos on this card">'
    + '<button class="gallery-lightbox-close" type="button" aria-label="Close the photos">✕</button>'
    + '<p class="gallery-lightbox-count" aria-live="polite"></p>'
    + '<div class="gallery-lightbox-strip"></div>'
    + '<button class="gallery-lightbox-arrow is-prev" type="button" aria-label="Previous photo">‹</button>'
    + '<button class="gallery-lightbox-arrow is-next" type="button" aria-label="Next photo">›</button>'
    + '</div>';
  document.body.append(lightbox);
  const strip = lightbox.querySelector('.gallery-lightbox-strip');
  const counter = lightbox.querySelector('.gallery-lightbox-count');
  let opener = null;

  const cardsInLightbox = () => [...strip.children];
  const updateCounter = () => {
    const cards = cardsInLightbox();
    if (!cards.length) return;
    const width = cards[0].getBoundingClientRect().width || 1;
    const index = Math.min(cards.length, Math.round(strip.scrollLeft / width) + 1);
    counter.textContent = `${index} / ${cards.length}`;
  };
  const stepLightbox = direction => {
    const cards = cardsInLightbox();
    if (!cards.length) return;
    const width = cards[0].getBoundingClientRect().width || strip.clientWidth;
    strip.scrollBy({ left: direction * width, behavior: 'smooth' });
  };
  const renderLightbox = (entries, startIndex, openerEl, label, mode) => {
    strip.replaceChildren();
    entries.forEach((entry, index) => {
      const figure = document.createElement('figure');
      figure.className = 'gallery-lightbox-card';
      const image = document.createElement('img');
      image.src = entry.src;
      image.alt = entry.alt || '';
      figure.append(image);
      const text = document.createElement('figcaption');
      text.textContent = `${entry.caption || ''}${entries.length > 1 ? `${entry.caption ? ' · ' : ''}${index + 1}` : ''}`;
      figure.append(text);
      strip.append(figure);
    });
    lightbox.querySelector('.gallery-lightbox-inner').setAttribute('aria-label', label || 'Photos in this gallery');
    if (mode) lightbox.dataset.mode = mode; else delete lightbox.dataset.mode;
    lightbox.hidden = false;
    document.body.classList.add('lightbox-open');
    opener = openerEl || null;
    const cards = [...strip.children];
    const target = cards[Math.max(0, Math.min(cards.length - 1, startIndex))];
    strip.scrollLeft = target ? target.offsetLeft - strip.offsetLeft : 0;
    updateCounter();
    lightbox.querySelector('.gallery-lightbox-close').focus();
  };

  // Every photo in one gallery, in page order, so a whole section reads as an
  // album instead of one card at a time.
  const albumEntries = mosaic => [...mosaic.querySelectorAll('.mosaic-tile')].flatMap(tile => {
    const caption = tile.querySelector('b')?.textContent?.trim() || '';
    return [...tile.querySelectorAll('img.mosaic-photo')].map(image => ({
      src: image.getAttribute('src'),
      alt: image.getAttribute('alt') || caption,
      caption
    }));
  });

  const openAlbum = (mosaic, startIndex = 0) => {
    const entries = albumEntries(mosaic);
    if (!entries.length) return;
    renderLightbox(entries, startIndex, mosaic, 'Photos in this album', 'album');
  };

  const closeLightbox = () => {
    lightbox.hidden = true;
    document.body.classList.remove('lightbox-open');
    strip.replaceChildren();
    if (opener) opener.focus();
  };
  const openLightbox = tile => {
    const photos = [...tile.querySelectorAll('img.mosaic-photo')];
    if (!photos.length) return;
    const caption = tile.querySelector('b')?.textContent?.trim() || '';
    renderLightbox(photos.map(image => ({
      src: image.getAttribute('src'),
      alt: image.getAttribute('alt') || caption,
      caption
    })), 0, tile, 'Photos on this card');
  };

  galleryCards.forEach(({ tile }) => {
    let downAt = null;
    tile.addEventListener('pointerdown', event => { downAt = { x: event.clientX, y: event.clientY }; }, { passive: true });
    tile.addEventListener('click', event => {
      if (downAt && Math.abs(event.clientX - downAt.x) + Math.abs(event.clientY - downAt.y) > 12) return;
      openLightbox(tile);
    });
    tile.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      openLightbox(tile);
    });
  });

  // A gallery is a set, so it says so: a count on the cover tile, a small
  // expand icon on every tile, and one quiet button under the section.
  document.querySelectorAll('.school-mosaic').forEach(mosaic => {
    const tiles = [...mosaic.querySelectorAll('.mosaic-tile')];
    const counted = tiles.map(tile => ({ tile, photos: [...tile.querySelectorAll('img.mosaic-photo')] }));
    const total = counted.reduce((sum, item) => sum + item.photos.length, 0);
    if (total < 2) return;

    const cover = counted.find(item => item.photos.length);
    if (cover && !cover.tile.querySelector('.album-badge')) {
      const badge = document.createElement('span');
      badge.className = 'album-badge';
      badge.textContent = `+${total - 1} photos`;
      cover.tile.append(badge);
    }

    let start = 0;
    counted.forEach(item => {
      if (item.photos.length) {
        const from = start;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'album-expand';
        button.tabIndex = -1;
        button.setAttribute('aria-hidden', 'true');
        button.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6.2 2.2H2.2v4M9.8 13.8h4v-4M2.2 2.2l4.4 4.4M13.8 13.8l-4.4-4.4" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>';
        button.addEventListener('click', event => {
          event.preventDefault();
          event.stopPropagation();
          openAlbum(mosaic, from);
        });
        item.tile.append(button);
      }
      start += item.photos.length;
    });

    if (!mosaic.nextElementSibling || !mosaic.nextElementSibling.classList.contains('album-row')) {
      const row = document.createElement('div');
      row.className = 'album-row';
      const open = document.createElement('button');
      open.type = 'button';
      open.className = 'album-open';
      const label = document.createElement('span');
      label.textContent = 'See our albums';
      const count = document.createElement('span');
      count.className = 'album-open-count';
      count.textContent = String(total);
      open.append(label, count);
      open.addEventListener('click', () => openAlbum(mosaic, 0));
      row.append(open);
      mosaic.after(row);
    }
  });

  lightbox.querySelector('.gallery-lightbox-close').addEventListener('click', closeLightbox);
  lightbox.querySelector('.is-prev').addEventListener('click', () => stepLightbox(-1));
  lightbox.querySelector('.is-next').addEventListener('click', () => stepLightbox(1));
  lightbox.addEventListener('click', event => { if (event.target === lightbox) closeLightbox(); });
  strip.addEventListener('scroll', updateCounter, { passive: true });
  document.addEventListener('keydown', event => {
    if (lightbox.hidden) return;
    if (event.key === 'Escape') { closeLightbox(); return; }
    if (event.key === 'ArrowRight') { event.preventDefault(); stepLightbox(1); }
    if (event.key === 'ArrowLeft') { event.preventDefault(); stepLightbox(-1); }
  });
}
