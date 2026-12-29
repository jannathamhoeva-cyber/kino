const defaultCatalog = [
    {
        id: 1,
        title: "Мини-сериал: Тест серий",
        meta: "Фантастика, анимация • 3 серии",
        poster: "https://wikimedia.org",
        type: "series",
        episodes: [
            "https://googleapis.com",
            "https://googleapis.com",
            "https://googleapis.com"
        ]
    },
    {
        id: 2,
        title: "Sintel",
        meta: "Фэнтези, приключения • Фильм",
        poster: "https://wikimedia.org",
        type: "movie",
        videoUrl: "https://googleapis.com"
    }
];

let catalog = JSON.parse(localStorage.getItem('kino_catalog')) || defaultCatalog;
let username = localStorage.getItem('kino_username') || '';

const profileModal = document.getElementById('profile-modal');
const addMovieModal = document.getElementById('add-movie-modal');
const currentUsernameSpan = document.getElementById('current-username');
const moviesGrid = document.getElementById('movies-grid');
const catalogScreen = document.getElementById('catalog-screen');
const cinemaScreen = document.getElementById('cinema-screen');
const videoPlayer = document.getElementById('main-player');
const embedPlayer = document.getElementById('embed-player');
const episodesBar = document.getElementById('episodes-bar');
const episodesList = document.getElementById('episodes-list');
const movieTitle = document.getElementById('movie-title');
const movieMeta = document.getElementById('movie-meta');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');

const roomNumber = '#' + Math.floor(1000 + Math.random() * 9000);
document.getElementById('room-id').textContent = roomNumber;

if (username) {
    currentUsernameSpan.textContent = username;
    profileModal.classList.add('hidden');
}

function saveProfile(event) {
    event.preventDefault();
    const inputVal = document.getElementById('username-input').value.trim();
    if (!inputVal) return;
    username = inputVal;
    localStorage.setItem('kino_username', username);
    currentUsernameSpan.textContent = username;
    profileModal.classList.add('hidden');
}

function editProfile() {
    document.getElementById('username-input').value = username;
    profileModal.classList.remove('hidden');
}

// Умное преобразование ссылок (VK Видео, Rutube, YouTube -> встраиваемый плеер)
function getEmbedUrl(url) {
    // 1. VK Видео (например: https://vk.com или https://vkvideo.ru)
    const vkMatch = url.match(/video(-?\d+)_(\d+)/);
    if (vkMatch) {
        return `https://vk.com{vkMatch[1]}&id=${vkMatch[2]}&hd=2`;
    }

    // 2. Rutube (например: https://rutube.ru)
    const rutubeMatch = url.match(/rutube\.ru\/video\/([a-zA-Z0-9]+)/);
    if (rutubeMatch) {
        return `https://rutube.ru{rutubeMatch[1]}`;
    }

    // 3. YouTube (например: https://youtube.com или https://youtu.be)
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
        return `https://youtube.com{ytMatch[1]}`;
    }

    // Если это уже готовая embed-ссылка или прямой .mp4 файл
    return null;
}

// Запуск видео (выбирает нужный плеер автоматически)
function playSource(url, autoPlay = false) {
    const embedUrl = getEmbedUrl(url);
    
    if (embedUrl || url.includes('video_ext.php') || url.includes('/embed/')) {
        // Включаем iframe-плеер (VK / Rutube / YouTube)
        videoPlayer.pause();
        videoPlayer.src = '';
        videoPlayer.classList.add('hidden');
        
        embedPlayer.src = embedUrl || url;
        embedPlayer.classList.remove('hidden');
    } else {
        // Включаем обычный HTML5-плеер (.mp4 или файл с ПК)
        embedPlayer.src = '';
        embedPlayer.classList.add('hidden');
        
        videoPlayer.src = url;
        videoPlayer.classList.remove('hidden');
        if (autoPlay) videoPlayer.play();
    }
}

function renderCatalog() {
    moviesGrid.innerHTML = '';
    catalog.forEach(item => {
        const card = document.createElement('div');
        card.className = 'movie-card';
        const badgeText = item.type === 'series' ? `Сериал (${item.episodes.length} сер.)` : 'Фильм';
        const posterImg = item.poster || 'https://placeholder.com';

        card.innerHTML = `
            <span class="badge-type">${badgeText}</span>
            <div class="poster" style="background-image: url('${posterImg}');"></div>
            <div class="card-info">
                <h3>${escapeHtml(item.title)}</h3>
                <p>${escapeHtml(item.meta)}</p>
            </div>
        `;
        card.onclick = () => openContent(item);
        moviesGrid.appendChild(card);
    });
}

function openContent(item) {
    movieTitle.textContent = item.title;
    movieMeta.innerHTML = `${escapeHtml(item.meta)} • Комната <strong>${roomNumber}</strong>`;
    
    catalogScreen.classList.add('hidden');
    cinemaScreen.classList.remove('hidden');

    if (item.type === 'series' && item.episodes && item.episodes.length > 0) {
        episodesBar.classList.remove('hidden');
        episodesList.innerHTML = '';
        
        item.episodes.forEach((epUrl, index) => {
            const btn = document.createElement('button');
            btn.className = 'ep-btn' + (index === 0 ? ' active' : '');
            btn.textContent = `${index + 1} серия`;
            btn.onclick = () => {
                document.querySelectorAll('.ep-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                playSource(epUrl, true);
                addSystemMessage(`${username || 'Вы'} включили ${index + 1} серию`);
            };
            episodesList.appendChild(btn);
        });

        playSource(item.episodes[0], false);
        addSystemMessage(`Запущен сериал «${item.title}» (1 серия)`);
    } else {
        episodesBar.classList.add('hidden');
        playSource(item.videoUrl, false);
        addSystemMessage(`Запущен фильм «${item.title}»`);
    }
}

function showCatalog() {
    videoPlayer.pause();
    embedPlayer.src = '';
    cinemaScreen.classList.add('hidden');
    catalogScreen.classList.remove('hidden');
}

function toggleAddModal(show) {
    if (show) addMovieModal.classList.remove('hidden');
    else addMovieModal.classList.add('hidden');
}

function toggleEpisodesInput() {
    const type = document.querySelector('input[name="content-type"]:checked').value;
    if (type === 'series') {
        document.getElementById('single-url-box').classList.add('hidden');
        document.getElementById('series-urls-box').classList.remove('hidden');
    } else {
        document.getElementById('single-url-box').classList.remove('hidden');
        document.getElementById('series-urls-box').classList.add('hidden');
    }
}

function addNewContent(event) {
    event.preventDefault();
    const title = document.getElementById('new-title').value.trim();
    const meta = document.getElementById('new-meta').value.trim();
    const poster = document.getElementById('new-poster').value.trim();
    const type = document.querySelector('input[name="content-type"]:checked').value;

    let newItem = {
        id: Date.now(),
        title,
        meta,
        poster,
        type
    };

    if (type === 'series') {
        const rawUrls = document.getElementById('new-episodes-urls').value.trim();
        const episodes = rawUrls.split('\n').map(u => u.trim()).filter(u => u !== '');
        if (episodes.length === 0) {
            alert('Добавьте хотя бы одну ссылку на серию!');
            return;
        }
        newItem.episodes = episodes;
    } else {
        const videoUrl = document.getElementById('new-video-url').value.trim();
        if (!videoUrl) {
            alert('Вставьте ссылку на видео!');
            return;
        }
        newItem.videoUrl = videoUrl;
    }

    catalog.unshift(newItem);
    localStorage.setItem('kino_catalog', JSON.stringify(catalog));
    renderCatalog();
    toggleAddModal(false);
    event.target.reset();
    toggleEpisodesInput();
}

function loadVideoFromFile(event) {
    const file = event.target.files[0];
    if (file) {
        const fileURL = URL.createObjectURL(file);
        openContent({
            title: file.name,
            meta: 'Файл с устройства',
            type: 'movie',
            videoUrl: fileURL
        });
    }
}

function copyInviteLink() {
    const inviteUrl = window.location.href.split('?')[0] + '?room=' + roomNumber.replace('#', '');
    navigator.clipboard.writeText(inviteUrl).then(() => {
        alert(`Ссылка на комнату ${roomNumber} скопирована! Отправьте её другу.`);
    });
}

function sendMessage(event) {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;

    const msgDiv = document.createElement('div');
    msgDiv.className = 'message me';
    msgDiv.innerHTML = `<span class="author">${escapeHtml(username || 'Вы')}:</span><p>${escapeHtml(text)}</p>`;
    
    chatMessages.appendChild(msgDiv);
    chatInput.value = '';
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addSystemMessage(text) {
    const sysDiv = document.createElement('div');
    sysDiv.className = 'message system';
    sysDiv.textContent = text;
    chatMessages.appendChild(sysDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
}