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
    },
    {
        id: 3,
        title: "Tears of Steel",
        meta: "Фантастика, боевик • Фильм",
        poster: "https://wikimedia.org",
        type: "movie",
        videoUrl: "https://googleapis.com"
    }
];

{
        videoUrl: "https://googleapis.com"
    }


// Загружаем сохранённые фильмы пользователя из памяти браузера
let catalog = JSON.parse(localStorage.getItem('kino_catalog')) || defaultCatalog;
let username = localStorage.getItem('kino_username') || '';

const profileModal = document.getElementById('profile-modal');
const addMovieModal = document.getElementById('add-movie-modal');
const currentUsernameSpan = document.getElementById('current-username');
const moviesGrid = document.getElementById('movies-grid');
const catalogScreen = document.getElementById('catalog-screen');
const cinemaScreen = document.getElementById('cinema-screen');
const videoPlayer = document.getElementById('main-player');
const episodesBar = document.getElementById('episodes-bar');
const episodesList = document.getElementById('episodes-list');
const movieTitle = document.getElementById('movie-title');
const movieMeta = document.getElementById('movie-meta');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');

// Номер комнаты
const roomNumber = '#' + Math.floor(1000 + Math.random() * 9000);
document.getElementById('room-id').textContent = roomNumber;

// Проверка профиля при загрузке
if (username) {
    currentUsernameSpan.textContent = username;
    profileModal.classList.add('hidden');
}

// Сохранение имени профиля
function saveProfile(event) {
    event.preventDefault();
    const inputVal = document.getElementById('username-input').value.trim();
    if (!inputVal) return;
    username = inputVal;
    localStorage.setItem('kino_username', username);
    currentUsernameSpan.textContent = username;
    profileModal.classList.add('hidden');
}

// Изменить имя позже
function editProfile() {
    document.getElementById('username-input').value = username;
    profileModal.classList.remove('hidden');
}

// Отрисовка каталога фильмов и сериалов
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

// Открыть фильм или сериал в кинозале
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
                videoPlayer.src = epUrl;
                videoPlayer.play();
                addSystemMessage(`${username || 'Вы'} включили ${index + 1} серию`);
            };
            episodesList.appendChild(btn);
        });

        videoPlayer.src = item.episodes[0];
        addSystemMessage(`Запущен сериал «${item.title}» (1 серия)`);
    } else {
        episodesBar.classList.add('hidden');
        videoPlayer.src = item.videoUrl;
        addSystemMessage(`Запущен фильм «${item.title}»`);
    }
}

// Вернуться в каталог
function showCatalog() {
    videoPlayer.pause();
    cinemaScreen.classList.add('hidden');
    catalogScreen.classList.remove('hidden');
}

// Окно добавления нового фильма/сериала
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

// Добавить свой фильм или сериал в каталог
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

// Загрузка локального файла с устройства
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

// Копировать ссылку приглашения
function copyInviteLink() {
    const inviteUrl = window.location.href.split('?')[0] + '?room=' + roomNumber.replace('#', '');
    navigator.clipboard.writeText(inviteUrl).then(() => {
        alert(`Ссылка на комнату ${roomNumber} скопирована! Отправьте её другу.`);
    });
}

// Отправка сообщения в чат с именем профиля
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
    return div.innerHTML;
}

// Запуск отрисовки каталога при открытии
renderCatalog();
