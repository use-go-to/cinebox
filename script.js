document.addEventListener('DOMContentLoaded', () => {
    const OMDB_API_KEY = "98e4893e"; 
    const PROXY = "https://api.allorigins.win/get?url=";
    const GOMOVIES_BASE = "https://gomovies.ms";

    const setupOverlay = document.getElementById('setup-overlay');
    const csvInput = document.getElementById('csv-upload');
    const startBtn = document.getElementById('start-btn');
    const mainContent = document.getElementById('main-content');

    let watchlist = JSON.parse(localStorage.getItem('cd_watchlist')) || [];
    let config = JSON.parse(localStorage.getItem('cd_config')) || null;

    if (watchlist.length > 0 && config) showMainUI();

    // --- CONFIGURATION POPUP GRANDE ET CENTRÉE ---
    function openPopup(url, type) {
        // Dimensions identiques pour Letterboxd et GoMovies
        const w = 1400; 
        const h = 900;
        
        // Calcul du centre de l'écran
        const left = (window.screen.availWidth / 2) - (w / 2);
        const top = (window.screen.availHeight / 2) - (h / 2);

        window.open(
            url, 
            type, 
            `width=${w},height=${h},top=${top},left=${left},scrollbars=yes,resizable=yes`
        );
    }

    async function getStreamUrl(title) {
        const slug = title.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
        try {
            const resp = await fetch(`${PROXY}${encodeURIComponent(GOMOVIES_BASE + '/search/' + slug)}`);
            const data = await resp.json();
            const regex = new RegExp(`/movie/watch-${slug}-hd-online-free-[0-9]+`, 'i');
            const match = data.contents.match(regex);
            return match ? GOMOVIES_BASE + match[0] : `${GOMOVIES_BASE}/search/${slug}`;
        } catch (e) { return `${GOMOVIES_BASE}/search/${slug}`; }
    }

    csvInput.addEventListener('change', (e) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const lines = event.target.result.split('\n');
            const headers = lines[0].toLowerCase().split(',');
            const nIdx = headers.findIndex(h => h.includes('name') || h.includes('title'));
            const yIdx = headers.findIndex(h => h.includes('year'));
            watchlist = lines.slice(1).map(l => {
                const r = l.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
                return r[nIdx] ? { name: r[nIdx].replace(/"/g, '').trim(), year: r[yIdx]?.replace(/"/g, '').trim() || "" } : null;
            }).filter(x => x);
            if(watchlist.length > 0) startBtn.disabled = false;
        };
        reader.readAsText(e.target.files[0]);
    });

    async function updateDisplay() {
        const conf = JSON.parse(localStorage.getItem('cd_config'));
        const diffDays = Math.floor((Date.now() - conf.startDate) / 86400000);
        const film = watchlist[Math.floor(diffDays / conf.frequency) % watchlist.length];

        document.getElementById('film-title').textContent = film.name.toUpperCase();
        document.getElementById('film-year').textContent = film.year;

        // Bouton Letterboxd (Grande fenêtre)
        document.getElementById('live-letterboxd').onclick = () => {
            const slug = film.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-').replace(/[^\w\-]+/g, '');
            openPopup(`https://letterboxd.com/film/${slug}/#sidebar-user-actions`, 'letterboxd');
        };

        // Bouton GoMovies (Grande fenêtre)
        const sBtn = document.getElementById('streaming-btn');
        sBtn.classList.add('disabled');
        const streamUrl = await getStreamUrl(film.name);
        sBtn.onclick = () => openPopup(streamUrl, 'gomovies');
        sBtn.textContent = "🎬 Regarder sur GoMovies";
        sBtn.classList.remove('disabled');

        fetch(`https://www.omdbapi.com/?t=${encodeURIComponent(film.name)}&y=${film.year}&apikey=${OMDB_API_KEY}`)
            .then(r => r.json()).then(d => {
                if(d.Response === "True") {
                    document.getElementById('film-poster').src = d.Poster;
                    document.getElementById('film-plot').textContent = d.Plot;
                }
            });
    }

    startBtn.onclick = () => {
        localStorage.setItem('cd_watchlist', JSON.stringify(watchlist));
        localStorage.setItem('cd_config', JSON.stringify({ startDate: Date.now(), frequency: parseInt(document.getElementById('frequency-select').value) }));
        showMainUI();
    };

    function showMainUI() {
        setupOverlay.classList.add('hidden');
        mainContent.classList.remove('hidden');
        updateDisplay();
        setInterval(() => {
            const conf = JSON.parse(localStorage.getItem('cd_config'));
            const freqMs = conf.frequency * 86400000;
            const diff = (Math.floor((Date.now() - conf.startDate) / freqMs) + 1) * freqMs + conf.startDate - Date.now();
            const h = String(Math.floor(diff / 3600000)).padStart(2, '0');
            const m = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
            const s = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
            document.getElementById('timer').textContent = `PROCHAINE DOSE : ${h}:${m}:${s}`;
        }, 1000);
    }

    document.getElementById('reset-data').onclick = () => { localStorage.clear(); location.reload(); };
});