const ADMIN_PIN = '7777';

const firebaseConfig = {
    apiKey: "AIzaSyCmLdTbz-2zboHtgJt5QBgKdOXDRZ4yBAY",
    authDomain: "kino-vmeste-dc470" + ".firebaseapp.com",
    databaseURL: "https://kino-vmeste-dc470-default-rtdb" + ".firebaseio.com",
    projectId: "kino-vmeste-dc470",
    storageBucket: "kino-vmeste-dc470.firebasestorage.app",
    messagingSenderId: "1069501590016",
    appId: "1:1069501590016:web:da7f57c8375720a21ec6e5"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const myClientId = localStorage.getItem('kino_client_id') || ('user_' + Math.random().toString(36).substr(2, 9));
localStorage.setItem('kino_client_id', myClientId);

const urlParams = new URLSearchParams(window.location.search);
let roomCode = urlParams.get('room');
if (!roomCode) {
    roomCode = Math.floor(1000 + Math.random() * 9000).toString();
    window.history.replaceState({}, '', '?room=' + roomCode);
}

const catalogRef = db.ref('global_catalog');
const roomRef = db.ref('rooms/' + roomCode);
const messagesRef = roomRef.child('messages');
const stateRef = roomRef.child('state');
const reactionsRef = roomRef.child('reactions');

let catalog = [];
let username = localStorage.getItem('kino_username') || '';
let isAdmin = localStorage.getItem('kino_is_admin') === 'true';
let isRemoteUpdate = false;
let jitsiApi = null;

const profileModal = document.getElementById('profile-modal');
const addMovieModal = document.getElementById('add-movie-modal');
const currentUsernameSpan = document.getElementById('current-username');
const adminAddBtn = document.getElementById('admin-add-btn');
const adminLoginBtn = document.getElementById('admin-login-btn');
const emptyCatalogMsg = document.getElementById('empty-catalog-msg');
const emptyAdminHint = document.getElementById('empty-admin-hint');
const moviesGrid = document.getElementById('movies-grid');
const catalogScreen = document.getElementById('catalog-screen');
const cinemaScreen = document.getElementById('cinema-screen');
const videoPlayer = document.getElementById('main-player');
const embedPlayer = document.getElementById('embed-player');
const reactionsLayer = document.getElementById('reactions-layer');
const episodesBar = document.getElementById('episodes-bar');
const episodesList = document.getElementById('episodes-list');
const movieTitle = document.getElementById('movie-title');
const movieMeta = document.getElementById('movie-meta');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');

document.getElementById('room-id').textContent = '#' + roomCode;
document.getElementById('chat-room-badge').textContent = '#' + roomCode;

function updateAdminUI() {
    if (isAdmin) {
        adminAddBtn.classList.remove('hidden');
        adminLoginBtn.classList.add('hidden');
        emptyAdminHint.classList.remove('hidden');
    } else {
        adminAddBtn.classList.add('hidden');
        adminLoginBtn.classList.remove('hidden');
        emptyAdminHint.classList.add('hidden');
    }
    renderCatalog();
}

function unlockAdmin() {
    const pin = prompt('Введите секретный код создателя, чтобы добавлять фильмы:');
    if (pin === ADMIN_PIN) {
        isAdmin = true;
        localStorage.setItem('kino_is_admin', 'true');
        updateAdminUI();
        alert('Режим создателя включен! Теперь вам доступна кнопка «+ Добавить».');
    } else if (pin !== null) {
        alert('Неверный код доступа.');
    }
}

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

catalogRef.on('value', (snapshot) => {
    const data = snapshot.val();
    catalog = data ? Object.keys(data).map(key => ({ firebaseKey: key, ...data[key] })).reverse() : [];
    renderCatalog();
});

function renderCatalog() {
    moviesGrid.innerHTML = '';
    if (catalog.length === 0) {
        emptyCatalogMsg.classList.remove('hidden');
        return;
    }
    emptyCatalogMsg.classList.add('hidden');

    catalog.forEach(item => {
        const card = document.createElement('div');
        card.className = 'movie-card';
        const badgeText = item.type === 'series' ? `Сериал (${item.episodes.length} сер.)` : 'Фильм';
        const posterImg = item.poster || 'https://placehold.co';
        const deleteBtnHtml = isAdmin ? `<button type="button" class="delete-card-btn" title="Удалить" onclick="deleteContent(event, '${item.firebaseKey}')">🗑️</button>` : '';

        card.innerHTML = `
            ${deleteBtnHtml}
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

function deleteContent(event, firebaseKey) {
    event.stopPropagation();
    if (isAdmin && confirm('Удалить этот фильм из каталога?')) {
        catalogRef.child(firebaseKey).remove();
    }
}

function getEmbedUrl(url) {
    const vkMatch = url.match(/video(-?\d+)_(\d+)/);
    if (vkMatch) return 'https://vk.com' + '/video_ext.php?oid=' + vkMatch[1] + '&id=' + vkMatch[2] + '&hd=2';
    const rutubeMatch = url.match(/rutube\.ru\/video\/([a-zA-Z0-9]+)/);
    if (rutubeMatch) return 'https://rutube.ru' + '/play/embed/' + rutubeMatch[1];
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
    if (ytMatch) return 'https://youtube.com' + '/embed/' + ytMatch[1];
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
        if (videoPlayer.src !== url) videoPlayer.src = url;
        videoPlayer.classList.remove('hidden');
        if (autoPlay) videoPlayer.play().catch(() => {});
    }
}

function selectAndSyncContent(item, episodeIndex = 0) {
    const videoUrl = item.type === 'series' ? item.episodes[episodeIndex] : item.videoUrl;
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

    if (!videoPlayer.classList.contains('hidden')) {
        if (Math.abs(videoPlayer.currentTime - state.currentTime) > 2) videoPlayer.currentTime = state.currentTime;
        if (state.isPlaying) videoPlayer.play().catch(() => {});
        else videoPlayer.pause();
    }
    setTimeout(() => { isRemoteUpdate = false; }, 300);
}

stateRef.on('value', (snapshot) => {
    const state = snapshot.val();
    if (state) applyRoomState(state);
});

videoPlayer.addEventListener('play', () => {
    if (!isRemoteUpdate) stateRef.update({ isPlaying: true, currentTime: videoPlayer.currentTime, updatedBy: myClientId });
});
videoPlayer.addEventListener('pause', () => {
    if (!isRemoteUpdate) stateRef.update({ isPlaying: false, currentTime: videoPlayer.currentTime, updatedBy: myClientId });
});
videoPlayer.addEventListener('seeked', () => {
    if (!isRemoteUpdate) stateRef.update({ currentTime: videoPlayer.currentTime, updatedBy: myClientId });
});

function sendReaction(emoji) {
    reactionsRef.push({ emoji: emoji, timestamp: Date.now() });
}

reactionsRef.limitToLast(1).on('child_added', (snapshot) => {
    const data = snapshot.val();
    if (data && Date.now() - data.timestamp <= 5000) spawnFloatingEmoji(data.emoji);
});

function spawnFloatingEmoji(emoji) {
    const el = document.createElement('div');
    el.className = 'floating-emoji';
    el.textContent = emoji;
    el.style.left = Math.floor(15 + Math.random() * 70) + '%';
    reactionsLayer.appendChild(el);
    setTimeout(() => el.remove(), 2600);
}

