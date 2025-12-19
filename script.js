document.addEventListener('DOMContentLoaded', () => {
    // --- CONFIGURATION ET SÉLECTEURS ---
    const OMDB_API_KEY = "98e4893e"; 
    const PROXY = "https://api.allorigins.win/get?url=";
    const GOMOVIES_BASE = "https://gomovies.ms";

    const setupOverlay = document.getElementById('setup-overlay');
    const csvInput = document.getElementById('csv-upload');
    const startBtn = document.getElementById('start-btn');
    const mainContent = document.getElementById('main-content');
    const timerDisplay = document.getElementById('timer');

    let watchlist = JSON.parse(localStorage.getItem('cd_watchlist')) || [];
    let config = JSON.parse(localStorage.getItem('cd_config')) || null;

    // Si des données existent déjà, on affiche l'interface principale
    if (watchlist.length > 0 && config) showMainUI();

    // --- LOGIQUE DE SÉLECTION DU FILM ---
    function getCurrentFilm(list, conf) {
        const start = new Date(conf.startDate);
        const now = new Date();
        let doseCount = 0;

        // On compte combien de "jours de dose" se sont écoulés depuis le début
        let checkDate = new Date(start);
        while (checkDate <= now) {
            if (conf.days.includes(checkDate.getDay())) {
                doseCount++;
            }
            checkDate.setDate(checkDate.getDate() + 1);
        }
        
        // On récupère le film correspondant dans la liste (boucle infinie avec %)
        const index = doseCount > 0 ? (doseCount - 1) % list.length : 0;
        return list[index];
    }

    // --- COMPTE À REBOURS INTELLIGENT ---
    function startCountdown() {
        setInterval(() => {
            const now = new Date();
            const conf = JSON.parse(localStorage.getItem('cd_config'));
            if (!conf) return;

            const isDoseDay = conf.days.includes(now.getDay());

            // 1. Calcul de la prochaine dose
            let nextDose = new Date(now);
            nextDose.setHours(0, 0, 0, 0);
            
            // Si c'est aujourd'hui et qu'on veut le prochain changement, ou si ce n'est pas aujourd'hui
            let daysUntil = 0;
            let tempDate = new Date(now);
            tempDate.setHours(0,0,0,0);

            // On cherche le prochain jour de dose dans le futur
            do {
                tempDate.setDate(tempDate.getDate() + 1);
            } while (!conf.days.includes(tempDate.getDay()));
            
            const diffMs = tempDate - now;
            const totalSeconds = Math.floor(diffMs / 1000);
            const d = Math.floor(totalSeconds / 86400);
            const h = String(Math.floor((totalSeconds % 86400) / 3600)).padStart(2, '0');
            const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
            const s = String(totalSeconds % 60).padStart(2, '0');

            // 2. Affichage dynamique
            if (isDoseDay) {
                timerDisplay.innerHTML = `<span style="color: #00ff00; font-weight: bold;">● DOSE DU JOUR DISPONIBLE</span><br>
                                          <small style="opacity: 0.8;">Suivante dans : ${d > 0 ? d + 'j ' : ''}${h}:${m}:${s}</small>`;
            } else {
                timerDisplay.innerHTML = `<span style="color: #ff9900; font-weight: bold;">EN ATTENTE</span><br>
                                          <small style="opacity: 0.8;">Prochaine dose dans : ${d > 0 ? d + 'j ' : ''}${h}:${m}:${s}</small>`;
            }

            // 3. Force le changement à minuit pile
            if (now.getHours() === 0 && now.getMinutes() === 0 && now.getSeconds() === 0) {
                location.reload();
            }
        }, 1000);
    }

    // --- MISE À JOUR DE L'AFFICHAGE (FILM, POSTER, STREAM) ---
    async function updateDisplay() {
        const conf = JSON.parse(localStorage.getItem('cd_config'));
        const film = getCurrentFilm(watchlist, conf);

        document.getElementById('film-title').textContent = film.name.toUpperCase();
        document.getElementById('film-year').textContent = film.year;
        
        startCountdown();

        // Récupération OMDb (Poster & Plot)
        fetch(`https://www.omdbapi.com/?t=${encodeURIComponent(film.name)}&y=${film.year}&apikey=${OMDB_API_KEY}`)
            .then(r => r.json())
            .then(d => {
                if(d.Response === "True") {
                    document.getElementById('film-poster').src = d.Poster;
                    document.getElementById('film-plot').textContent = d.Plot;
                }
            });

        // Recherche Streaming
        const sBtn = document.getElementById('streaming-btn');
        sBtn.textContent = "Recherche du flux...";
        const slug = film.name.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
        
        try {
            const resp = await fetch(`${PROXY}${encodeURIComponent(GOMOVIES_BASE + '/search/' + slug)}`);
            const data = await resp.json();
            const regex = new RegExp(`/movie/watch-${slug}-hd-online-free-[0-9]+`, 'i');
            const match = data.contents.match(regex);
            const url = match ? GOMOVIES_BASE + match[0] : `${GOMOVIES_BASE}/search/${slug}`;
            
            sBtn.onclick = () => window.open(url, '_blank');
            sBtn.textContent = "🎬 Regarder sur GoMovies";
        } catch (e) {
            sBtn.textContent = "🎬 Chercher sur GoMovies";
            sBtn.onclick = () => window.open(`${GOMOVIES_BASE}/search/${slug}`, '_blank');
        }

        // Letterboxd
        document.getElementById('live-letterboxd').onclick = () => {
            const l_slug = film.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '-').replace(/[^\w\-]+/g, '');
            window.open(`https://letterboxd.com/film/${l_slug}/`, '_blank');
        };
    }

    // --- GESTION DU CSV ---
    csvInput.addEventListener('change', (e) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            const lines = event.target.result.split('\n');
            const headers = lines[0].toLowerCase().split(',');
            const nIdx = headers.findIndex(h => h.includes('name') || h.includes('title'));
            const yIdx = headers.findIndex(h => h.includes('year'));
            
            watchlist = lines.slice(1).reduce((acc, l) => {
                const r = l.split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/);
                if (r[nIdx]) {
                    acc.push({ 
                        name: r[nIdx].replace(/"/g, '').trim(), 
                        year: r[yIdx]?.replace(/"/g, '').trim() || "" 
                    });
                }
                return acc;
            }, []);
            
            if(watchlist.length > 0) startBtn.disabled = false;
        };
        reader.readAsText(e.target.files[0]);
    });

    // --- INITIALISATION ---
    startBtn.onclick = () => {
        const selectedDays = Array.from(document.querySelectorAll('#days-selector input:checked')).map(el => parseInt(el.value));
        if(selectedDays.length === 0) return alert("Veuillez choisir au moins un jour !");

        const configObj = { 
            startDate: new Date().setHours(0,0,0,0), 
            days: selectedDays
        };

        localStorage.setItem('cd_watchlist', JSON.stringify(watchlist));
        localStorage.setItem('cd_config', JSON.stringify(configObj));
        showMainUI();
    };

    function showMainUI() {
        setupOverlay.classList.add('hidden');
        mainContent.classList.remove('hidden');
        updateDisplay();
    }

    document.getElementById('reset-data').onclick = () => { 
        if(confirm("Réinitialiser toutes les données ?")) {
            localStorage.clear(); 
            location.reload(); 
        }
    };
});
