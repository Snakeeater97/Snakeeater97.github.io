(() => {
    const IMAGES = [
        'citypop.webp',
        'clouds.webp',
        'cat.webp',
        'waves.webp',
        'rest.webp',
        'guts.png',
        'zelda.webp',
        'zelda2.webp',
        'bam1.png',
        'kogecha1.webp'
    ];

    const ENGINES = {
        google: 'https://www.google.com/search?q=',
        duckduckgo: 'https://duckduckgo.com/?q=',
        youtube: 'https://www.youtube.com/results?search_query=',
        reddit: 'https://www.reddit.com/search/?q=',
        github: 'https://github.com/search?q=',
        translate: 'https://translate.google.com/?text='
    };

    const BANGS = {
        '!g': 'google',
        '!d': 'duckduckgo',
        '!ddg': 'duckduckgo',
        '!y': 'youtube',
        '!yt': 'youtube',
        '!r': 'reddit',
        '!gh': 'github',
        '!t': 'translate'
    };

    const STORAGE_KEYS = {
        pinnedImage: 'sp_pinned_image',
        engine: 'sp_search_engine',
        notes: 'quickNotes',
        notesOpen: 'sp_notes_open',
        weatherCache: 'sp_weather_cache_v1',
        dolarCache: 'sp_dolar_cache_v1'
    };

    // --- Reloj y fecha ---
    function updateClock() {
        const now = new Date();
        const clockEl = document.getElementById('clock');
        const dateEl = document.getElementById('Date');
        if (clockEl) {
            clockEl.textContent = now.toLocaleTimeString('es-AR', {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false
            });
        }
        if (dateEl) {
            dateEl.textContent = now.toLocaleDateString('es-AR', {
                weekday: 'short',
                day: 'numeric',
                month: 'short'
            });
        }
    }

    // --- Imagen aleatoria + tap para rotar + pin ---
    function initHeroImage() {
        const frame = document.getElementById('hero-frame');
        const img = document.getElementById('hero-img');
        const pinBtn = document.getElementById('pin-btn');
        if (!frame || !img || !pinBtn) return;

        let currentImage = img.dataset.current || IMAGES[0];

        const syncPinUI = () => {
            const pinned = localStorage.getItem(STORAGE_KEYS.pinnedImage);
            const isPinned = pinned === currentImage;
            pinBtn.classList.toggle('pinned', isPinned);
            pinBtn.setAttribute('aria-pressed', String(isPinned));
            pinBtn.title = isPinned ? 'Desfijar imagen' : 'Fijar esta imagen';
        };

        const setImage = (name) => {
            currentImage = name;
            img.dataset.current = name;
            img.style.opacity = '0.35';
            img.src = name;
            img.onload = () => {
                img.style.opacity = '1';
            };
            syncPinUI();
        };

        frame.addEventListener('click', (e) => {
            if (e.target.closest('#pin-btn')) return;
            const others = IMAGES.filter((item) => item !== currentImage);
            const next = others[Math.floor(Math.random() * others.length)];
            if (localStorage.getItem(STORAGE_KEYS.pinnedImage)) {
                localStorage.removeItem(STORAGE_KEYS.pinnedImage);
            }
            setImage(next);
        });

        pinBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            const pinned = localStorage.getItem(STORAGE_KEYS.pinnedImage);
            if (pinned === currentImage) {
                localStorage.removeItem(STORAGE_KEYS.pinnedImage);
            } else {
                localStorage.setItem(STORAGE_KEYS.pinnedImage, currentImage);
            }
            syncPinUI();
        });

        syncPinUI();
    }

    // --- Buscador con chips táctiles y bangs ---
    function initSearch() {
        const form = document.getElementById('search-form');
        const input = document.getElementById('search-input');
        const clearBtn = document.getElementById('clear-btn');
        const chips = document.querySelectorAll('.chip[data-engine]');
        if (!form || !input) return;

        let activeEngine = localStorage.getItem(STORAGE_KEYS.engine) || 'google';
        if (!ENGINES[activeEngine]) activeEngine = 'google';

        const updateChips = () => {
            chips.forEach((chip) => {
                const isActive = chip.dataset.engine === activeEngine;
                chip.classList.toggle('active', isActive);
                chip.setAttribute('aria-pressed', String(isActive));
            });
        };

        const syncClearBtn = () => {
            if (clearBtn) {
                clearBtn.classList.toggle('visible', input.value.length > 0);
            }
        };

        chips.forEach((chip) => {
            chip.addEventListener('click', () => {
                activeEngine = chip.dataset.engine;
                localStorage.setItem(STORAGE_KEYS.engine, activeEngine);
                updateChips();
                input.focus();
            });
        });

        input.addEventListener('input', syncClearBtn);

        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                input.value = '';
                syncClearBtn();
                input.focus();
            });
        }

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            let query = input.value.trim();
            if (!query) return;

            let targetEngine = activeEngine;
            const firstSpace = query.indexOf(' ');
            if (firstSpace > 0) {
                const prefix = query.slice(0, firstSpace).toLowerCase();
                if (BANGS[prefix]) {
                    targetEngine = BANGS[prefix];
                    query = query.slice(firstSpace + 1).trim();
                }
            }

            if (!query) return;
            window.location.href = ENGINES[targetEngine] + encodeURIComponent(query);
        });

        updateChips();
        syncClearBtn();
    }

    // --- Clima con caché (Open-Meteo, sin API key) ---
    function describeWmoCode(code) {
        if (code === 0) return { emoji: '☀️', text: 'Despejado' };
        if (code <= 2) return { emoji: '⛅', text: 'Algo nublado' };
        if (code === 3) return { emoji: '☁️', text: 'Nublado' };
        if (code === 45 || code === 48) return { emoji: '🌫️', text: 'Niebla' };
        if (code >= 51 && code <= 67) return { emoji: '🌧️', text: 'Lluvia' };
        if (code >= 71 && code <= 77) return { emoji: '❄️', text: 'Nieve' };
        if (code >= 80 && code <= 82) return { emoji: '🌦️', text: 'Chaparrones' };
        if (code >= 95) return { emoji: '⛈️', text: 'Tormenta' };
        return { emoji: '🌡️', text: 'Clima' };
    }

    async function loadWeather(force = false) {
        const el = document.getElementById('weather-widget');
        if (!el) return;

        const TTL_MS = 20 * 60 * 1000;
        if (!force) {
            try {
                const cached = JSON.parse(localStorage.getItem(STORAGE_KEYS.weatherCache) || 'null');
                if (cached && Date.now() - cached.ts < TTL_MS) {
                    el.textContent = cached.label;
                    return;
                }
            } catch (_) {}
        }

        try {
            const url = 'https://api.open-meteo.com/v1/forecast?latitude=-34.6037&longitude=-58.3816&current=temperature_2m,apparent_temperature,weather_code&timezone=America%2FArgentina%2FBuenos_Aires';
            const res = await fetch(url);
            if (!res.ok) throw new Error('Weather fetch failed');
            const data = await res.json();
            const cur = data.current;
            const info = describeWmoCode(cur.weather_code);
            const temp = cur.temperature_2m.toFixed(1);
            const feels = Math.round(cur.apparent_temperature);
            const label = `${info.emoji} ${info.text}, ${temp}°C (ST ${feels}°)`;
            el.textContent = label;
            localStorage.setItem(STORAGE_KEYS.weatherCache, JSON.stringify({ ts: Date.now(), label }));
        } catch (_) {
            if (!el.textContent || el.textContent.includes('Cargando')) {
                el.textContent = '☁️ Sin conexión';
            }
        }
    }

    // --- Cotización Dólar con caché (DolarApi) ---
    async function loadDolar(force = false) {
        const el = document.getElementById('dolar-widget');
        if (!el) return;

        const TTL_MS = 15 * 60 * 1000;
        if (!force) {
            try {
                const cached = JSON.parse(localStorage.getItem(STORAGE_KEYS.dolarCache) || 'null');
                if (cached && Date.now() - cached.ts < TTL_MS) {
                    el.textContent = cached.label;
                    el.hidden = false;
                    return;
                }
            } catch (_) {}
        }

        try {
            const res = await fetch('https://dolarapi.com/v1/dolares');
            if (!res.ok) throw new Error('Dolar fetch failed');
            const list = await res.json();
            const blue = list.find((d) => d.casa === 'blue');
            const mep = list.find((d) => d.casa === 'bolsa');
            const parts = [];
            if (blue?.venta) parts.push(`Blue $${Math.round(blue.venta)}`);
            if (mep?.venta) parts.push(`MEP $${Math.round(mep.venta)}`);
            if (!parts.length) return;
            const label = `💵 ${parts.join(' · ')}`;
            el.textContent = label;
            el.hidden = false;
            localStorage.setItem(STORAGE_KEYS.dolarCache, JSON.stringify({ ts: Date.now(), label }));
        } catch (_) {
            // Silencioso si no hay red
        }
    }

    // --- Notas rápidas colapsables ---
    function initNotes() {
        const toggle = document.getElementById('notes-toggle');
        const panel = document.getElementById('notes-panel');
        const textarea = document.getElementById('quick-notes');
        if (!toggle || !panel || !textarea) return;

        textarea.value = localStorage.getItem(STORAGE_KEYS.notes) || '';

        const syncState = () => {
            const hasText = textarea.value.trim().length > 0;
            toggle.classList.toggle('has-content', hasText);
            toggle.textContent = panel.classList.contains('open')
                ? '📝 Ocultar notas'
                : hasText
                    ? '📝 Notas rápidas •'
                    : '📝 Notas rápidas';
        };

        if (localStorage.getItem(STORAGE_KEYS.notesOpen) === 'true') {
            panel.classList.add('open');
            toggle.setAttribute('aria-expanded', 'true');
        }

        toggle.addEventListener('click', () => {
            const isOpen = panel.classList.toggle('open');
            toggle.setAttribute('aria-expanded', String(isOpen));
            localStorage.setItem(STORAGE_KEYS.notesOpen, String(isOpen));
            syncState();
            if (isOpen) textarea.focus();
        });

        textarea.addEventListener('input', () => {
            localStorage.setItem(STORAGE_KEYS.notes, textarea.value);
            syncState();
        });

        syncState();
    }

    // --- Init ---
    document.addEventListener('DOMContentLoaded', () => {
        updateClock();
        setInterval(updateClock, 15000);

        initHeroImage();
        initSearch();
        initNotes();

        loadWeather();
        loadDolar();

        const weatherEl = document.getElementById('weather-widget');
        if (weatherEl) {
            weatherEl.addEventListener('click', () => loadWeather(true));
        }
        const dolarEl = document.getElementById('dolar-widget');
        if (dolarEl) {
            dolarEl.addEventListener('click', () => loadDolar(true));
        }

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('./sw.js').catch(() => {});
        }
    });
})();
