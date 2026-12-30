// 1. Подключение твоей базы данных Firebase
const firebaseConfig = {
    apiKey: "AIzaSyCmLdTbz-2zboHtgJt5QBgKdOXDRZ4yBAY",
    authDomain: "kino-vmeste-dc470.firebaseapp.com",
    databaseURL: "https://kino-vmeste-dc470-default-rtdb.firebaseio.com",
    projectId: "kino-vmeste-dc470",
    storageBucket: "kino-vmeste-dc470.firebasestorage.app",
    messagingSenderId: "1069501590016",
    appId: "1:1069501590016:web:da7f57c8375720a21ec6e5"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

// Уникальный ID этого браузера (чтобы отличать свои сообщения от сообщений друга)
const myClientId = localStorage.getItem('kino_client_id') || ('user_' + Math.random().toString(36).substr(2, 9));
localStorage.setItem('kino_client_id', myClientId);

// Определяем номер комнаты из ссылки (?room=...) или создаём новую
const urlParams = new URLSearchParams(window.location.search);
let roomCode = urlParams.get('room');
if (!roomCode) {
    roomCode = Math.floor(1000 + Math.random() * 9000).toString();
    window.history.replaceState({}, '', '?room=' + roomCode);
}

// Ссылки на ветки этой комнаты в базе данных
const roomRef = db.ref('rooms/' + roomCode);
const messagesRef = roomRef.child('messages');
const stateRef = roomRef.child('state');

// Базовый каталог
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
let isRemoteUpdate = false; // Флаг, чтобы не зацикливать паузу/плей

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

document.getElementById('room-id').textContent = '#' + roomCode;
document.getElementById('chat-room-badge').textContent = '#' + roomCode;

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
    sendSystemToCloud(`${username} вошёл(ла) в комнату`);
}

function editProfile() {
    document.getElementById('username-input').value = username;
    profileModal.classList.remove('hidden');
}

// Преобразование ссылок VK / Rutube / YouTube
function getEmbedUrl(url) {
    const vkMatch = url.match(/video(-?\d+)_(\d+)/);
    if (vkMatch) {
        return 'https://vk.com' + '/video_ext.php?oid=' + vkMatch[1] + '&id=' + vkMatch[2] + '&hd=2';
    }
    const rutubeMatch = url.match(/rutube\.ru\/video\/([a-zA-Z0-9]+)/);
    if (rutubeMatch) {
        return 'https://rutube.ru' + '/play/embed/' + rutubeMatch[1];
    }
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) {
        return 'https://youtube.com' + '/embed/' + ytMatch[1];
    }
    return null;
}

function playSource(url, autoPlay = false) {
    const embedUrl = getEmbedUrl(url);
    if (embedUrl || url.includes('video_ext.php') || url.includes('/embed/')) {
        videoPlayer.pause();
        videoPlayer.src = '';
        videoPlayer.classList.add('hidden');
        embedPlayer.src = embedUrl || url;
        embedPlayer.classList.remove('hidden');
    } else {
        embedPlayer.src = '';
        embedPlayer.classList.add('hidden');
        if (videoPlayer.src !== url) {
            videoPlayer.src = url;
        }
        videoPlayer.classList.remove('hidden');
        if (autoPlay) videoPlayer.play().catch(() => {});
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
        card.onclick = () => selectAndSyncContent(item, 0);
        moviesGrid.appendChild(card);
    });
}

// Выбор фильма/серии и отправка информации другу в Firebase
function selectAndSyncContent(item, episodeIndex = 0) {
    const videoUrl = item.type === 'series' ? item.episodes[episodeIndex] : item.videoUrl;
    
    // Сохраняем состояние комнаты в облако
    stateRef.set({
        item: item,
        episodeIndex: episodeIndex,
        videoUrl: videoUrl,
        isPlaying: false,
        currentTime: 0,
        updatedBy: myClientId,
        timestamp: Date.now()
    });

    const epText = item.type === 'series' ? ` (${episodeIndex + 1} серия)` : '';
    sendSystemToCloud(`${username || 'Участник'} включил(а): «${item.title}»${epText}`);
}

// Применение состояния из облака на экране
function applyRoomState(state) {
    if (!state || !state.item) return;
    const item = state.item;
    const epIndex = state.episodeIndex || 0;

    movieTitle.textContent = item.title;
    movieMeta.innerHTML = `${escapeHtml(item.meta)} • Комната <strong>#${roomCode}</strong>`;
    
    catalogScreen.classList.add('hidden');
    cinemaScreen.classList.remove('hidden');

    if (item.type === 'series' && item.episodes && item.episodes.length > 0) {
        episodesBar.classList.remove('hidden');
        episodesList.innerHTML = '';
        item.episodes.forEach((epUrl, index) => {
            const btn = document.createElement('button');
            btn.className = 'ep-btn' + (index === epIndex ? ' active' : '');
            btn.textContent = `${index + 1} серия`;
            btn.onclick = () => selectAndSyncContent(item, index);
            episodesList.appendChild(btn);
        });
    } else {
        episodesBar.classList.add('hidden');
    }

    isRemoteUpdate = true;
    playSource(state.videoUrl, state.isPlaying);

    // Синхронизация времени и паузы для .mp4 плеера
    if (!videoPlayer.classList.contains('hidden')) {
        if (Math.abs(videoPlayer.currentTime - state.currentTime) > 2) {
            videoPlayer.currentTime = state.currentTime;
        }
        if (state.isPlaying) {
            videoPlayer.play().catch(() => {});
        } else {
            videoPlayer.pause();
        }
    }
    setTimeout(() => { isRemoteUpdate = false; }, 300);
}

// Слушаем изменения фильма/паузы от друга в реальном времени
stateRef.on('value', (snapshot) => {
    const state = snapshot.val();
    if (state) {
        applyRoomState(state);
    }
});

// Отслеживаем нажатие Пауза / Плей у себя и передаём другу
videoPlayer.addEventListener('play', () => {
    if (isRemoteUpdate) return;
    stateRef.update({
        isPlaying: true,
        currentTime: videoPlayer.currentTime,
        updatedBy: myClientId
    });
});

videoPlayer.addEventListener('pause', () => {
    if (isRemoteUpdate) return;
    stateRef.update({
        isPlaying: false,
        currentTime: videoPlayer.currentTime,
        updatedBy: myClientId
    });
});

videoPlayer.addEventListener('seeked', () => {
    if (isRemoteUpdate) return;
    stateRef.update({
        currentTime: videoPlayer.currentTime,
        updatedBy: myClientId
    });
});

function showCatalog() {
    isRemoteUpdate = true;
    videoPlayer.pause();
    embedPlayer.src = '';
    cinemaScreen.classList.add('hidden');
    catalogScreen.classList.remove('hidden');
    setTimeout(() => { isRemoteUpdate = false; }, 200);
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

    let newItem = { id: Date.now(), title, meta, poster, type };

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
        movieTitle.textContent = file.name;
        movieMeta.innerHTML = `Локальный файл • Комната <strong>#${roomCode}</strong>`;
        episodesBar.classList.add('hidden');
        catalogScreen.classList.add('hidden');
        cinemaScreen.classList.remove('hidden');
        playSource(fileURL, true);
    }
}

    function copyInviteLink() {
    const inviteUrl = window.location.href;
    navigator.clipboard.writeText(inviteUrl).then(() => {
        alert(`Ссылка на комнату #${roomCode} скопирована! Отправьте её другу в мессенджер.`);
    });
}

// Отправка сообщения в Firebase
function sendMessage(event) {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;

    messagesRef.push({
        type: 'chat',
        senderId: myClientId,
        author: username || 'Гость',
        text: text,
        timestamp: Date.now()
    });

    chatInput.value = '';
}

function sendSystemToCloud(text) {
    messagesRef.push({
        type: 'system',
        text: text,
        timestamp: Date.now()
    });
}

// Получение сообщений из Firebase в реальном времени
messagesRef.limitToLast(50).on('child_added', (snapshot) => {
    const msg = snapshot.val();
    if (!msg) return;

    const msgDiv = document.createElement('div');
    if (msg.type === 'system') {
        msgDiv.className = 'message system';
        msgDiv.textContent = msg.text;
    } else {
        const isMe = msg.senderId === myClientId;
        msgDiv.className = 'message ' + (isMe ? 'me' : 'friend');
        msgDiv.innerHTML = `<span class="author">${escapeHtml(msg.author)}:</span><p>${escapeHtml(msg.text)}</p>`;
    }

    chatMessages.appendChild(msgDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
});

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

renderCatalog();
