/**
 * daily-view.js — Day-by-day programme view
 * Renders a full day: header, chips, timeline, hotel card, restaurant.
 *
 * dayIndex: 0-based array index into tripData.days[]
 */

var DailyView = (() => {

  /**
   * Render a day view into a container element.
   * @param {HTMLElement} container
   * @param {Object} tripData — { trip, days[], restaurants?, lists? }
   * @param {number} dayIndex — 0-based index into tripData.days[]
   */
  function render(container, tripData, dayIndex) {
    if (!container) return;

    if (!tripData || !tripData.days || !tripData.days.length) {
      container.innerHTML = `<div class="empty-state">
        <div class="empty-emoji">📅</div>
        <h3>Aucun programme</h3>
        <p>Les données du voyage ne sont pas encore chargées.</p>
      </div>`;
      return;
    }

    const days = tripData.days;
    const idx = Math.max(0, Math.min(dayIndex, days.length - 1));
    const day = DayHelpers.enrich(days[idx], tripData);

    if (!day) {
      container.innerHTML = `<div class="empty-state"><div class="empty-emoji">🗓️</div><h3>Jour introuvable</h3></div>`;
      return;
    }

    const totalDays = days.length;
    const hasPrev = idx > 0;
    const hasNext = idx < totalDays - 1;

    let html = '';

    // ── Navigation arrows ──────────────────────────────────────────────────
    html += `<div class="day-nav">
      <button onclick="App.goToDay(${idx - 1})" ${hasPrev ? '' : 'disabled'} aria-label="Jour précédent">◀</button>
      <span style="color:var(--muted);font-size:.8em">${idx + 1} / ${totalDays}</span>
      <button onclick="App.goToDay(${idx + 1})" ${hasNext ? '' : 'disabled'} aria-label="Jour suivant">▶</button>
    </div>`;

    // ── Countdown / Trip status banner ──────────────────────────────────────
    if (typeof DayResolver !== 'undefined' && tripData.trip) {
      const state = DayResolver.tripState(tripData.trip);
      const countdown = DayResolver.getCountdown(tripData.trip);
      let bannerText = '';
      let bannerGradient = '';
      if (state === 'before' && countdown && countdown.active) {
        if (countdown.days === 0) {
          bannerText = "C'est demain ! \ud83c\udf89";
        } else {
          bannerText = `J-${countdown.days} avant le d\u00e9part ! \ud83c\udf89`;
        }
        bannerGradient = 'linear-gradient(135deg, rgba(233,69,96,.15), rgba(78,205,196,.15))';
      } else if (state === 'during') {
        const dayNum = day.day !== undefined ? day.day : idx + 1;
        bannerText = `Jour ${dayNum} du voyage ! \ud83c\udf1f`;
        bannerGradient = 'linear-gradient(135deg, rgba(78,205,196,.15), rgba(88,166,255,.15))';
      } else if (state === 'after') {
        bannerText = `Voyage termin\u00e9 ! \ud83d\udcab ${days.length} jours de souvenirs`;
        bannerGradient = 'linear-gradient(135deg, rgba(139,92,246,.15), rgba(233,69,96,.15))';
      }
      if (bannerText) {
        html += `<div style="text-align:center;padding:12px 16px;margin-bottom:12px;border-radius:var(--radius);background:${bannerGradient};border:1px solid rgba(255,255,255,.08)">`;
        html += `<div style="font-size:1.1em;font-weight:700;color:var(--text)">${bannerText}</div>`;
        html += `</div>`;
      }
    }

    // ── Day header ─────────────────────────────────────────────────────────
    // day.day field (from seed) is 1-based display number, or we use idx+1
    const displayNum = day.day !== undefined ? day.day : idx + 1;
    // ── Hero image (data-driven) ──
    let heroUrl = day.heroImage || null;
    if (day.day === 0 && day.heroImages) {
      const userId = Store.get('user-id');
      const userCfg = userId && tripData.trip && tripData.trip.users ? tripData.trip.users[userId] : null;
      const city = userCfg ? userCfg.city : null;
      heroUrl = (city && day.heroImages[city]) || day.heroImages._default || heroUrl;
    }
    const heroClass = heroUrl ? ' has-hero' : '';
    
    html += `<div class="day-header${heroClass}">`;
    if (heroUrl) {
      html += `<div class="hero-bg" id="hero-bg-${day.day}"></div>`;
      html += `<div class="hero-overlay"></div>`;
    }
    html += `<div class="day-number">Jour ${displayNum}</div>
      <div class="day-date">${esc(day.dow || '')} ${esc(day.date || '')}</div>
      <div class="day-emoji">${esc(day.emoji || '📅')}</div>
      <div class="day-label">${esc(day.label || '')}</div>
    </div>`;

    // ── Info chips ─────────────────────────────────────────────────────────
    const hasChips = (day.from && day.to && day.from !== day.to)
                   || (day.dist && day.dist !== '0 km' && day.dist !== '-')
                   || (day.dur  && day.dur  !== '-');
    if (hasChips) {
      html += `<div class="info-chips">`;
      if (day.from && day.to && day.from !== day.to) {
        html += `<div class="info-chip">📍 ${esc(day.from)} → ${esc(day.to)}</div>`;
      } else if (day.from) {
        html += `<div class="info-chip">📍 ${esc(day.from)}</div>`;
      }
      if (day.dist && day.dist !== '0 km' && day.dist !== '-') {
        html += `<div class="info-chip">🛣️ ${esc(day.dist)}</div>`;
      }
      if (day.dur && day.dur !== '-') {
        html += `<div class="info-chip">⏱️ ${esc(day.dur)}</div>`;
      }
      html += `</div>`;
    }

    // ── Google Maps (trajet) + Étapes du jour (activités) ────────────────
    // City-stay days have no mapUrl — still show Étapes so the Maps links
    // are at the top of the jour, not buried under Programme.
    let stepsResult = null;
    if (typeof StepsMap !== 'undefined' && StepsMap.buildStepsUrl) {
      const hotels = tripData.hotels || {};
      const eveningPlace = hotelPlaceForDay(day, hotels);
      const morningPlace = idx > 0 ? hotelPlaceForDay(days[idx - 1], hotels) : null;
      stepsResult = StepsMap.buildStepsUrl(day.timeline || [], {
        startPlace: morningPlace,
        endPlace: eveningPlace
      });
    }

    if (day.mapUrl || stepsResult) {
      const dest = day.to || day.label || '';
      const dayPad = String(displayNum).padStart(2, '0');
      const tripId = window.Store ? Store.getCurrentTripId() : "";
      html += `<div class="card" style="padding:0;overflow:hidden">`;
      if (day.mapUrl && day.routeImage !== false) {
        html += `<a href="${escAttr(day.mapUrl)}" target="_blank" style="display:block">`;
        const ncq = localStorage.getItem('tripkit_nocache') === '1' ? '?nocache=1' : '';
        html += `<img src="/api/trips/${tripId}/assets/day-${dayPad}-route.jpg${ncq}" alt="Trajet ${esc(day.from)} \u2192 ${esc(day.to)}" style="width:100%;border-radius:var(--radius) var(--radius) 0 0;display:block;min-height:60px" onerror="this.onerror=null;this.parentElement.style.display='none'" loading="lazy">`;
        html += `</a>`;
      }
      if (day.mapUrl && day.from && day.to && day.from !== day.to) {
        html += `<div style="padding:8px 12px 4px;font-weight:600;font-size:.9em">${esc(day.from)} \u2192 ${esc(day.to)}</div>`;
        html += `<div style="padding:0 12px 8px;color:var(--muted);font-size:.78em">🚗 ${esc(day.dist)} \u2022 ${esc(day.dur)}</div>`;
      }
      html += `<div class="map-actions" style="margin:0;padding:8px 12px 12px">`;
      if (day.mapUrl) {
        html += `<a href="${escAttr(day.mapUrl)}" class="map-btn map-btn-primary" target="_blank">🗺️ Google Maps</a>`;
        html += `<a href="${escAttr(carplayUrl(day.mapUrl, dest))}" class="map-btn map-btn-secondary" target="_blank">🚗 CarPlay</a>`;
        html += `<a href="${escAttr(appleMapsUrl(dest))}" class="map-btn map-btn-secondary">🍎 Apple Maps</a>`;
      }
      html += renderStepsMapButtons(stepsResult);
      html += `</div>`;
      if (stepsResult) {
        html += `<div style="font-size:.72em;color:var(--muted);padding:0 12px 10px;text-align:center">${stepsMapHint(stepsResult)}</div>`;
      }
      html += `</div>`;
    }

    // ── Weather box (online only — offline = Jour sans météo) ──────────────
    if (day.geo && navigator.onLine) {
      html += `<div id="weatherBox" class="card" style="margin-top:12px;text-align:center;color:var(--muted);font-size:.85em">🌤️ Chargement météo…</div>`;
    }

    // ── Discovery (Autour de …) — collapsed; scope = this day ────────────
    html += `<div id="discovery-panel"></div>`;

    // ── Timeline ───────────────────────────────────────────────────────────
    if (day.timeline && day.timeline.length) {
      html += `<div class="section-title">📋 Programme</div>`;
      const homeTz = (typeof TzHelpers !== 'undefined')
        ? TzHelpers.homeTz(tripData.trip || {})
        : ((tripData.trip && tripData.trip.homeTz) || 'Europe/Paris');
      html += Timeline.render(day.timeline, {
        restaurants: tripData.restaurants || {},
        homeTz,
        dayDate: day._isoDate || '',
      });
    }

    // ── Activities for this day ────────────────────────────────────────────
    if (tripData.activities) {
      const dayNum = day.day !== undefined ? day.day : idx + 1;
      const dayActivities = Object.values(tripData.activities).filter(
        a => a && a.dayNum === dayNum
      );
      if (dayActivities.length) {
        html += `<div class="section-title">🎯 Activités</div>`;
        dayActivities.forEach(act => {
          const emoji = activityThemeEmoji(act.theme);
          const dur = activityDuration(act.durationMin);
          let statusHtml = '';
          if (act.bookingStatus && typeof HotelCard !== 'undefined') {
            statusHtml = HotelCard.renderStatusBadge(act.bookingStatus);
          }
          html += `<div class="card" style="padding:12px 14px;margin-bottom:8px">`;
          html += `<div style="display:flex;align-items:center;gap:8px">`;
          html += `<span style="font-size:1.2em">${emoji}</span>`;
          html += `<div style="flex:1">`;
          html += `<div style="font-weight:600;font-size:.92em">${esc(act.name)}</div>`;
          const chips = [];
          if (dur) chips.push(`⏱️ ${esc(dur)}`);
          if (act.price) chips.push(`💶 ${act.price} ${esc(act.currency || '')}`);
          if (chips.length) {
            html += `<div style="font-size:.8em;color:var(--muted);margin-top:2px">${chips.join(' · ')}</div>`;
          }
          html += `</div></div>`;
          if (statusHtml) html += statusHtml;
          if (act.bookingUrl) {
            html += `<div style="margin-top:6px"><a href="${escAttr(act.bookingUrl)}" target="_blank" class="hotel-link-btn" style="font-size:.82em">🔗 Réserver</a></div>`;
          }
          html += `</div>`;
        });
      }
    }

    // ── Highlights ─────────────────────────────────────────────────────────
    if (day.highlights && day.highlights.length) {
      html += `<div class="section-title">⭐ Points forts</div>`;
      html += `<div class="card"><ul class="highlights-list">`;
      day.highlights.forEach(h => {
        // Allow safe links through (internal #hash links stay same-page, external get target=_blank)
        const safe = h.replace(
          /<a\s+href="([^"]*)"[^>]*>([^<]*)<\/a>/g,
          (m, href, label) => href.startsWith('#')
            ? `<a href="${href}">${esc(label)}</a>`
            : `<a href="${href}" target="_blank">${esc(label)}</a>`
        ).replace(/<(?!\/a>)(?!a\s)[^>]+>/g, '');
        html += `<li>${safe}</li>`;
      });
      html += `</ul></div>`;
    }

    // ── Generic departure cards (from day.departures[]) ─────────────────
    if (day.departures && day.departures.length) {
      day.departures.forEach(dep => {
        const color = dep.color || '#f0a500';
        html += `<div class="departure-card" style="border-left-color:${escAttr(color)}">`;
        html += `<h3>${esc(dep.emoji || '✈️')} Départ ${esc(dep.traveler)}</h3>`;
        if (dep.subtitle) html += `<div style="font-size:.85em;color:var(--muted);margin-bottom:10px">${esc(dep.subtitle)}</div>`;
        if (dep.steps && dep.steps.length) {
          html += `<div class="departure-steps">`;
          dep.steps.forEach(step => {
            if (step.time) {
              html += `<div><b>${esc(step.time)}</b> — ${esc(step.desc)}</div>`;
            } else {
              html += `<div>${esc(step.desc)}</div>`;
            }
          });
          html += `</div>`;
        }
        if (dep.footer) {
          html += `<div class="departure-info" style="border-color:${escAttr(color)}33;color:${escAttr(color)}">${esc(dep.footer)}</div>`;
        }
        html += `</div>`;
      });
    }

    // Culture is in the dedicated Culture tab (tripData.culture[])

    // ── Poem (collapsible) ────────────────────────────────────────────────────
    if (day.poem) {
      const p = day.poem;
      const poemId = `poem-${displayNum}`;
      html += `<div class="card poem-card">`;
      if (p.title) {
        html += `<div class="poem-title" style="cursor:pointer;user-select:none" onclick="var b=document.getElementById('${poemId}');var a=this.querySelector('.parr');if(b.style.display==='none'){b.style.display='block';a.textContent='\u25bc'}else{b.style.display='none';a.textContent='\u25b6'}">${esc(p.title)} <span class="parr" style="font-size:.7em;margin-left:6px">\u25bc</span></div>`;
      }
      if (p.lines && p.lines.length) {
        html += `<div id="${poemId}" class="poem-body">${p.lines.map(l => esc(l)).join('<br>')}</div>`;
      }
      if (p.author) html += `<div class="poem-author">— ${esc(p.author)}</div>`;
      html += `</div>`;
    }

    // ── Hotel card ─────────────────────────────────────────────────────────
    const hotelData = HotelCard.fromDay(day, tripData.hotels);
    if (hotelData) {
      // Show full card (with WiFi QR) only on check-in day, compact otherwise
      const isFirstDayAtHotel = dayIndex === 0 || (() => {
        const prevDay = tripData.days[dayIndex - 1];
        const prevData = prevDay ? (typeof prevDay.data === "string" ? JSON.parse(prevDay.data) : prevDay.data) : null;
        return !prevData || prevData.hotelId !== day.hotelId;
      })();
      html += `<div class="section-title">🏨 Hébergement</div>`;
      html += HotelCard.render(hotelData, { compact: !isFirstDayAtHotel });
    } else if (day.day === 0) {
      // J0 = startDate-1 : veille à la maison, pas d'hôtel
      html += `<div class="section-title">🏨 Hébergement</div>`;
      html += `<div class="card" style="padding:14px 16px">🏠 <strong>Maison</strong> — préparation des valises (veille du départ)</div>`;
    }

    // ── Special cards per day ──────────────────────────────────────────────
    html += renderSpecialCard(displayNum);

    // ── Restaurant ─────────────────────────────────────────────────────────
    // restaurants keyed by day.day (1-based display number)
    const restoKey = day.day !== undefined ? day.day : idx + 1;
    const resto = tripData.restaurants && tripData.restaurants[restoKey];
    if (resto) {
      html += renderRestaurant(resto);
    }

    // ── Shopping list shortcut ─────────────────────────────────────────────
    // Key the list by the CURRENT trip id (not a hardcoded one) so the shortcut
    // works for every trip. Falls back to "usa2026" to preserve legacy keys.
    const currentTripId = (window.Store && Store.getCurrentTripId()) || 'usa2026';
    const shoppingListId = `courses-day${displayNum}-${currentTripId}`;
    if (tripData.lists && tripData.lists[shoppingListId]) {
      html += `<div style="margin:12px 0">
        <button class="btn btn-accent" style="width:100%" onclick="App.openList('${shoppingListId}');App.switchTab('listes')">
          🛒 Courses Day ${displayNum}
        </button>
      </div>`;
    }

    
    // ── Day-specific cards (rental pickup/return, tickets, etc.) ────────
    if (day.cards && day.cards.length && typeof DayCards !== 'undefined') {
      html += DayCards.renderAll(day.cards);
    }

    // ── Conference sessions ────────────────────────────────────────────────
    if (day.conference && typeof ConferenceView !== 'undefined') {
      const userId = Store.get('user-id');
      const userCfg = userId && tripData.trip && tripData.trip.users ? tripData.trip.users[userId] : null;
      const defaultPerson = userCfg && userCfg.defaultConf ? userCfg.defaultConf : undefined;
      html += ConferenceView.render(day.conference, { defaultPerson, dayNum: day.day });
    }

    container.innerHTML = html;
    container.scrollTop = 0;

    // Load hero image async (after DOM render)
    if (heroUrl) {
      const img = new Image();
      const bgEl = document.getElementById('hero-bg-' + day.day);
      img.onload = () => { if (bgEl) bgEl.style.backgroundImage = "url('" + heroUrl + "')"; };
      img.onerror = () => { if (bgEl) bgEl.style.display = 'none'; };
      img.src = heroUrl;
    }

    // Fetch weather async (after DOM render) — skipped offline
    if (day.geo && navigator.onLine && typeof Weather !== 'undefined') {
      const wb = document.getElementById('weatherBox');
      if (wb) Weather.renderInline(wb, day);
    }

    const discEl = document.getElementById('discovery-panel');
    if (discEl && typeof DiscoveryPanel !== 'undefined') {
      const tripId = (window.Store && Store.getCurrentTripId()) || '';
      DiscoveryPanel.render(discEl, { tripId, day, tripData });
    }

    // Swipe gesture — navigate between days
    setupSwipe(container, idx, totalDays);
  }

  // ── Swipe handler for day navigation ──────────────────────────────────────
  function setupSwipe(el, idx, totalDays) {
    let startX = 0, dx = 0, moving = false;
    el.addEventListener('touchstart', e => {
      startX = e.touches[0].clientX; dx = 0; moving = false;
    }, {passive: true});
    el.addEventListener('touchmove', e => {
      const mx = e.touches[0].clientX - startX;
      const my = e.touches[0].clientY - (e.touches[0]._sy || e.touches[0].clientY);
      if (!moving && Math.abs(mx) > Math.abs(my) && Math.abs(mx) > 12) moving = true;
      if (moving) { dx = mx; e.preventDefault(); }
    }, {passive: false});
    el.addEventListener('touchend', () => {
      if (!moving) return;
      if (dx < -60 && idx < totalDays - 1) { App.goToDay(idx + 1); }
      else if (dx > 60 && idx > 0) { App.goToDay(idx - 1); }
    }, {passive: true});
  }
  // ── Special cards per day (deprecated — use timeline data) ──────────────
  function renderSpecialCard(dayNum) {
    return '';
  }















































































  // ── Restaurant card ────────────────────────────────────────────────────────
  function renderRestaurant(resto) {
    let html = `<div class="section-title">🍽️ Restaurants</div>`;

    if (resto.breakfast) {
      html += `<div class="card" style="font-size:.84em;color:var(--muted)">🌅 Petit-déj: ${esc(resto.breakfast)}</div>`;
    }
    if (resto.lunch) {
      html += `<div class="card" style="font-size:.84em;color:var(--muted)">🥗 Déjeuner: ${esc(resto.lunch)}</div>`;
    }
    if (resto.main) {
      const m = resto.main;
      html += `<div class="resto-card">
        <div class="resto-header">
          <span class="resto-icon">${esc(m.icon || '🍽️')}</span>
          <div style="flex:1">
            <div class="resto-name">${esc(m.name || '')}
              ${m.booked ? '<span class="resto-badge resto-booked">Réservé ✓</span>' : ''}
              ${m.stars  ? `<span class="resto-badge resto-stars">⭐ ${esc(m.stars)}</span>` : ''}
              ${m.price  ? `<span class="resto-badge" style="background:rgba(255,255,255,.07);color:var(--muted)">${esc(m.price)}</span>` : ''}
            </div>
            <div class="resto-note">${esc(m.note || '')}${m.ref ? ` · Réf: <strong>${esc(m.ref)}</strong>` : ''}</div>
          </div>
        </div>
        ${m.maps ? `<div style="margin-top:8px"><a href="${escAttr(m.maps)}" class="hotel-link-btn" target="_blank">🗺️ Maps</a></div>` : ''}
      </div>`;
    }
    if (resto.alts && resto.alts.length) {
      html += `<div class="card" style="font-size:.82em">
        <div style="color:var(--muted);margin-bottom:8px;font-weight:600;font-size:.9em">Alternatives</div>`;
      resto.alts.forEach(a => {
        html += `<div class="resto-alt">
          <div>
            <div class="ra-name">${esc(a.name || '')}</div>
            <div class="ra-note">${esc(a.note || '')}</div>
          </div>
          <div style="text-align:right;flex-shrink:0">
            ${a.stars ? `<div class="ra-meta">⭐ ${esc(a.stars)}</div>` : ''}
            ${a.price ? `<div class="ra-meta">${esc(a.price)}</div>` : ''}
          </div>
        </div>`;
      });
      html += `</div>`;
    }
    return html;
  }

  // ── URL helpers ────────────────────────────────────────────────────────────
  function carplayUrl(mapUrl, destination) {
    // CarPlay : le départ est TOUJOURS « ma position » (GPS). On jette le
    // premier segment du mapUrl (le départ fixe) et on construit une URL
    // dir/?api=1 SANS paramètre origin → Google Maps part de la position
    // actuelle et garde les arrêts restants comme destinations, dans l'ordre.
    // Piège : /maps/dir/A/B/C = départ FIXE A — la reconstruire telle quelle
    // après avoir retiré A faisait partir le CarPlay du 2e arrêt (B).
    try {
      const parts = mapUrl.split('/dir/')[1].split('?')[0].split('/').filter(Boolean);
      // les segments Google utilisent '+' comme espace : normaliser avant
      // ré-encodage (sinon les '+' deviennent des plus littéraux dans la query)
      const norm = (s) => encodeURIComponent(decodeURIComponent(s).replace(/\+/g, ' '));
      const stops = parts.slice(1);
      const last = norm(stops[stops.length - 1] || destination || '');
      const waypoints = stops.slice(0, -1).map(norm).join('|');
      let url = 'https://www.google.com/maps/dir/?api=1&destination=' + last;
      if (waypoints) url += '&waypoints=' + waypoints;
      return url;
    } catch(e) {
      return 'https://www.google.com/maps/search/' + encodeURIComponent(destination);
    }
  }

  function appleMapsUrl(address) {
    return 'maps://maps.apple.com/?daddr=' + encodeURIComponent(address) + '&dirflg=d';
  }

  function renderStepsMapButtons(stepsResult) {
    if (!stepsResult) return '';
    let html = '';
    const nLinks = stepsResult.links.length;
    const stacked = nLinks > 1;
    stepsResult.links.forEach((link, i) => {
      const extra = stacked && i > 0 ? ';margin-top:8px' : '';
      const width = stacked ? ';width:100%;text-align:center;display:block' : '';
      const label = nLinks > 1
        ? `🗺️ Étapes du jour ${i + 1}/${nLinks} (${link.count} points)`
        : `🗺️ Étapes du jour (${link.count} points)`;
      html += `<a href="${escAttr(link.url)}" target="_blank" rel="noopener" class="map-btn map-btn-primary" style="${width}${extra}">`;
      html += label;
      html += `</a>`;
    });
    return html;
  }

  function stepsMapHint(stepsResult) {
    const nLinks = stepsResult.links.length;
    if (nLinks === 2) return 'Coupé en 2 : l\'arrivée du 1er lien = le départ du 2e';
    if (nLinks > 2) return 'Coupé en ' + nLinks + ' : l\'arrivée d\'un lien = le départ du suivant';
    return 'Ouvre Google Maps avec les arrêts dans l\'ordre';
  }

  /**
   * Morning / evening hotel → Maps waypoint (addr, else name, else lat/lon).
   * Uses HotelCard.fromDay so normalized hotelId and legacy inline fields both work.
   */
  function hotelPlaceForDay(day, hotels) {
    if (!day || typeof StepsMap === 'undefined' || !StepsMap.placeFromHotel) return null;
    let hotel = null;
    if (typeof HotelCard !== 'undefined' && HotelCard.fromDay) {
      hotel = HotelCard.fromDay(day, hotels);
    } else if (day.hotelId && hotels && hotels[day.hotelId]) {
      hotel = hotels[day.hotelId];
    }
    return StepsMap.placeFromHotel(hotel);
  }

  // ── Helpers ────────────────────────────────────────────────────────────────
  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function escAttr(s) {
    return String(s || '').replace(/"/g, '&quot;');
  }

  function activityThemeEmoji(theme) {
    if (!theme) return '🎯';
    const map = {
      eau: '🌊', water: '🌊',
      nature: '🌿', randonnee: '🥾', hiking: '🥾',
      culture: '🏛️', histoire: '🏛️', history: '🏛️',
      sport: '⚽', aventure: '🧗', adventure: '🧗',
      gastronomie: '🍷', food: '🍽️',
      famille: '👨‍👩‍👧‍👦', family: '👨‍👩‍👧‍👦',
      detente: '🧘', relaxation: '🧘',
      animaux: '🐻', wildlife: '🐻',
      urbain: '🏙️', city: '🏙️',
      musique: '🎵', music: '🎵',
    };
    return map[theme.toLowerCase()] || '🎯';
  }

  function activityDuration(minutes) {
    if (!minutes || minutes <= 0) return '';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}min`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}min`;
  }

  return { render };
})();
