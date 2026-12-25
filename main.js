    // Jede Seite ist eine eigene URL (/, /speisekarte/, /catering/, /kontakt/,
    // /impressum/, /datenschutz/), erzeugt beim Deploy von tools/build-pages.js.
    // Navigation läuft über normale Links, kein JavaScript nötig.

    // ── Mobile nav ──────────────────────────────────────────
    function toggleNav() {
      var nav = document.querySelector('nav');
      var isOpen = nav.classList.toggle('nav-open');
      document.documentElement.classList.toggle('nav-is-open', isOpen);
    }
    function closeNavMenu() {
      document.querySelector('nav').classList.remove('nav-open');
      document.documentElement.classList.remove('nav-is-open');
    }
    // Mobiles Menü schließen, wenn ein Link angetippt wird (wichtig bei
    // Sprungmarken auf derselben Seite, z. B. /#geschichte auf der Startseite)
    document.querySelectorAll('nav a').forEach(function(a) {
      a.addEventListener('click', closeNavMenu);
    });

    // ── Speisekarte sub-nav ─────────────────────────────────────
    function menuNavClick(id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // Update active immediately on click
      document.querySelectorAll('.menu-subnav-link').forEach(function(a) {
        a.classList.toggle('is-active', a.getAttribute('href') === '#' + id);
      });
    }

    // Scrollspy via IntersectionObserver
    (function() {
      // Die Sektionen stehen in content.json, nicht hier: einfach alle Anker nehmen.
      function sectionIds() {
        return Array.prototype.map.call(
          document.querySelectorAll('#page-speisekarte .menu-anchor'),
          function(el) { return el.id; }
        );
      }

      var observer = new IntersectionObserver(function(entries) {
        entries.forEach(function(entry) {
          if (entry.isIntersecting) {
            var id = entry.target.id;
            document.querySelectorAll('.menu-subnav-link').forEach(function(a) {
              a.classList.toggle('is-active', a.getAttribute('href') === '#' + id);
            });
          }
        });
      }, {
        rootMargin: '-72px 0px -60% 0px',
        threshold: 0
      });

      function startScrollspy() {
        observer.disconnect();
        sectionIds().forEach(function(id) {
          var el = document.getElementById(id);
          if (el) observer.observe(el);
        });
      }
      window.startScrollspy = startScrollspy;

      // Nur auf der Speisekarten-Seite aktiv
      if (document.getElementById('page-speisekarte')) startScrollspy();
    })();

    // ── Content-Loader (content.json) ───────────────────────────────────────
    function loadContent() {
      fetch('/content.json')
        .then(function(res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function(data) {
          renderOeffnungszeiten(data.oeffnungszeiten);
          renderSpecials(data.specials);
          renderEventBanner(data.event_banner);
          renderSpeisekarte(data.speisekarte);
        })
        .catch(function(err) {
          console.warn('content.json konnte nicht geladen werden:', err);
        });
    }

    function renderOeffnungszeiten(oez) {
      if (!oez) return;

      var container = document.getElementById('oez-rows');
      if (container && oez.zeilen) {
        container.innerHTML = oez.zeilen.map(function(z) {
          return '<div class="oez-row">' +
            '<span class="oez-day">' + z.tage + '</span>' +
            '<span class="oez-time">' + z.uhrzeit + '</span>' +
            '</div>';
        }).join('');
      }

      var hinweis = document.getElementById('oez-hinweis');
      if (hinweis && oez.hinweis) hinweis.textContent = oez.hinweis;

      // Topbar (single-line) — keep the clock emoji and replace the text
      if (oez.zeilen && oez.zeilen.length) {
        var inline = oez.zeilen.map(function(z) {
          return z.tage + ' <strong>' + z.uhrzeit + '</strong>';
        }).join(' · ');
        var topbar = document.getElementById('topbar-oez');
        if (topbar) topbar.innerHTML = '🕐 ' + inline;

        // Fill any legal sidebar tables with the same rows
        var rowsHtml = oez.zeilen.map(function(z) {
          return '<tr><td>' + z.tage + '</td><td>' + z.uhrzeit + '</td></tr>';
        }).join('');
        document.querySelectorAll('.legal-oez-table').forEach(function(tbl) {
          tbl.innerHTML = rowsHtml;
        });
      }
    }

    function renderSpecials(specials) {
      var section = document.getElementById('specials-section');
      if (!section) return;
      if (!specials || !specials.aktiv || !specials.eintraege || !specials.eintraege.length) {
        section.style.display = 'none';
        return;
      }
      section.style.display = '';
      var grid = document.getElementById('specials-grid');
      if (!grid) return;
      grid.innerHTML = specials.eintraege.map(function(e) {
        return '<div class="special-item">' +
          '<p class="special-name">' + e.name + '</p>' +
          (e.beschreibung ? '<p class="special-desc">' + e.beschreibung + '</p>' : '') +
          '<p class="special-preis">' + e.preis + '&nbsp;€</p>' +
          '</div>';
      }).join('');
    }

    function renderEventBanner(banner) {
      var el = document.getElementById('event-banner');
      var home = document.getElementById('page-home');
      if (!el) return;
      if (!banner || !banner.aktiv || !banner.text) {
        el.style.display = 'none';
        if (home) home.style.paddingTop = '';
        return;
      }
      el.style.display = '';
      var textEl = document.getElementById('event-banner-text');
      if (textEl) textEl.textContent = banner.text;
      var linkEl = document.getElementById('event-banner-link');
      if (linkEl) {
        if (banner.link_url) {
          linkEl.href = banner.link_url;
          linkEl.textContent = banner.link_text || 'Mehr erfahren';
          linkEl.style.display = '';
        } else {
          linkEl.style.display = 'none';
        }
      }
      // Banner direkt unter die Nav setzen (Nav-Höhe variiert je Breakpoint)
      // und Seite nach unten schieben, damit nichts verdeckt wird
      function placeBanner() {
        var nav = document.querySelector('nav');
        if (nav) el.style.top = nav.offsetHeight + 'px';
        if (home) home.style.paddingTop = el.offsetHeight + 'px';
      }
      requestAnimationFrame(placeBanner);
      if (!el._resizeBound) {
        window.addEventListener('resize', function() {
          if (el.style.display !== 'none') placeBanner();
        });
        el._resizeBound = true;
      }
    }

    // ── Speisekarte ────────────────────────────────────────────────────────
    // Im Normalfall ist die Karte beim Deploy schon als statisches HTML
    // eingebaut (tools/render-menu.js). Dann passiert hier nichts.
    // Ist der Container leer (lokale Vorschau, CMS-Preview), bauen wir sie
    // im Browser aus denselben Daten.
    function renderSpeisekarte(sections) {
      if (!Array.isArray(sections) || !sections.length) return;
      if (!window.CasaPedroMenu) return;

      var mount = document.getElementById('menu-mount');
      if (!mount || mount.textContent.trim() !== '') return;

      mount.innerHTML = window.CasaPedroMenu.buildMenu(sections);

      var sep = document.querySelector('#menu-subnav-fixed .menu-subnav-sep');
      if (sep) {
        var alt = document.querySelectorAll('#menu-subnav-fixed .menu-subnav-link');
        Array.prototype.forEach.call(alt, function(a) { a.remove(); });
        sep.insertAdjacentHTML('afterend', window.CasaPedroMenu.buildSubnav(sections));
      }

      if (typeof window.startScrollspy === 'function') {
        window.startScrollspy();
      }
    }

    // ── Reservation form: AJAX submit so the page doesn't reload ────────────
    (function() {
      var form = document.getElementById('reservierung-form');
      if (!form) return;
      form.addEventListener('submit', function(e) {
        e.preventDefault();
        var btn = form.querySelector('button[type="submit"]');
        if (btn) btn.disabled = true;
        var body = new URLSearchParams(new FormData(form)).toString();
        fetch('/send.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body
        })
        .then(function(res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          form.style.display = 'none';
          var erfolg = document.getElementById('reservierung-erfolg');
          if (erfolg) erfolg.style.display = '';
        })
        .catch(function() {
          if (btn) btn.disabled = false;
          alert('Es gab einen Fehler beim Senden. Bitte rufen Sie uns an: 0212 590023');
        });
      });
    })();

    loadContent();
