const ADMIN_PIN = '7777';
const firebaseConfig = {
    apiKey: "AIzaSyCmLdTbz-2zboHtgJt5QBgKdOXDRZ4yBAY",
    authDomain: "kino-vmeste-dc470" + ".firebaseapp.com",
    databaseURL: "https://" + "kino-vmeste-dc470-default-rtdb" + ".firebaseio.com",
    projectId: "kino-vmeste-dc470",
    storageBucket: "kino-vmeste-dc470" + ".firebasestorage.app",
    messagingSenderId: "1069501590016",
    appId: "1:1069501590016:web:da7f57c8375720a21ec6e5"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const myClientId = localStorage.getItem('kino_client_id') || ('user_' + Math.random().toString(36).substr(2, 9));
localStorage.setItem('kino_client_id', myClientId);
const urlParams = new URLSearchParams(window.location.search);
let roomCode = urlParams.get('room') || Math.floor(1000 + Math.random() * 9000).toString();
window.history.replaceState({}, '', '?room=' + roomCode);

const catalogRef = db.ref('global_catalog');
const roomRef = db.ref('rooms/' + roomCode);
const messagesRef = roomRef.child('messages');
const stateRef = roomRef.child('state');
const reactionsRef = roomRef.child('reactions');

let catalog = new Array();
let currentFilter = 'all';
let username = localStorage.getItem('kino_username') || '';
let userAvatar = localStorage.getItem('kino_avatar') || '🦊';
let userColor = localStorage.getItem('kino_color') || '#ff6b6b';
let isAdmin = localStorage.getItem('kino_is_admin') === 'true';
let isRemoteUpdate = false;
let jitsiApi = null;

const el = (id) => document.getElementById(id);
el('room-id').textContent = '#' + roomCode;
el('chat-room-badge').textContent = '#' + roomCode;

function selectAvatar(btn) {
    document.querySelectorAll('.av-opt').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    userAvatar = btn.dataset.av;
}
function selectColor(btn) {
    document.querySelectorAll('.col-opt').forEach(b => b.classList.remove('selected'));
    btn.classList.add('selected');
    userColor = btn.dataset.col;
}
function applyProfileUI() {
    el('current-username').textContent = username || 'Гость';
    el('current-username').style.color = userColor;
    el('current-avatar').textContent = userAvatar;
}
if (username) { applyProfileUI(); el('profile-modal').classList.add('hidden'); }

function saveProfile(e) {
    e.preventDefault();
    const val = el('username-input').value.trim();
    if (!val) return;
    username = val;
    localStorage.setItem('kino_username', username);
    localStorage.setItem('kino_avatar', userAvatar);
    localStorage.setItem('kino_color', userColor);
    applyProfileUI();
    el('profile-modal').classList.add('hidden');
    sendSystemToCloud(`${userAvatar} ${username} вошёл(ла) в комнату`);
}
function editProfile() {
    el('username-input').value = username;
    document.querySelectorAll('.av-opt').forEach(b => b.classList.toggle('selected', b.dataset.av === userAvatar));
    document.querySelectorAll('.col-opt').forEach(b => b.classList.toggle('selected', b.dataset.col === userColor));
    el('profile-modal').classList.remove('hidden');
}
function updateAdminUI() {
    el('admin-add-btn').classList.toggle('hidden', !isAdmin);
    el('admin-login-btn').classList.toggle('hidden', isAdmin);
    el('empty-admin-hint').classList.toggle('hidden', !isAdmin);
    renderCatalog();
}
function unlockAdmin() {
    const pin = prompt('Введите секретный код создателя:');
    if (pin === ADMIN_PIN) { isAdmin = true; localStorage.setItem('kino_is_admin', 'true'); updateAdminUI(); }
    else if (pin !== null) alert('Неверный код.');
}
catalogRef.on('value', (s) => {
    const d = s.val();
    catalog = d ? Object.keys(d).map(k => ({ firebaseKey: k, ...d[k] })).reverse() : new Array();
    renderCatalog();
});
function setFilter(f, btn) {
    currentFilter = f;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderCatalog();
}
function renderCatalog() {
    const grid = el('movies-grid');
    grid.innerHTML = '';
    const q = (el('search-input').value || '').toLowerCase().trim();
    const list = catalog.filter(i => (currentFilter === 'all' || i.type === currentFilter) && (i.title.toLowerCase().includes(q) || i.meta.toLowerCase().includes(q)));
    if (list.length === 0) { el('empty-catalog-msg').classList.remove('hidden'); return; }
    el('empty-catalog-msg').classList.add('hidden');
    list.forEach(item => {
        const card = document.createElement('div');
        card.className = 'movie-card';
        const badge = item.type === 'cartoon' ? 'Мультфильм' : (item.type === 'series' ? `Сериал (${item.episodes.length} сер.)` : 'Фильм');
        const img = item.poster || ('https://placehold.' + 'co/300x450/1e212d/ffffff?text=КиноВместе');
        const adm = isAdmin ? `<div class="card-admin-actions"><button type="button" class="card-action-btn" onclick="openEditModal(event, '${item.firebaseKey}')">✏️</button><button type="button" class="card-action-btn del" onclick="deleteContent(event, '${item.firebaseKey}')">🗑️</button></div>` : '';
        card.innerHTML = `${adm}<span class="badge-type">${badge}</span><div class="poster" style="background-image: url('${img}');"></div><div class="card-info"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.meta)}</p></div>`;
        card.onclick = () => selectAndSyncContent(item, 0);
        grid.appendChild(card);
    });
}
function openAddModal() {
    if (!isAdmin) return;
    el('edit-firebase-key').value = '';
    el('modal-form-title').textContent = '🎬 Добавить в каталог';
    el('modal-submit-btn').textContent = 'Добавить в каталог';
    ['new-title', 'new-meta', 'new-poster', 'new-video-url', 'new-episodes-urls'].forEach(id => el(id).value = '');
    document.querySelector('input[name="content-type"][value="movie"]').checked = true;
    toggleEpisodesInput();
    el('add-movie-modal').classList.remove('hidden');
}
function openEditModal(e, key) {
    e.stopPropagation();
    const item = catalog.find(i => i.firebaseKey === key);
    if (!isAdmin || !item) return;
    el('edit-firebase-key').value = key;
    el('modal-form-title').textContent = '✏️ Редактировать карточку';
    el('modal-submit-btn').textContent = 'Сохранить изменения';
    el('new-title').value = item.title;
    el('new-meta').value = item.meta;
    el('new-poster').value = item.poster || '';
    const r = document.querySelector(`input[name="content-type"][value="${item.type}"]`);
    if (r) r.checked = true;
    toggleEpisodesInput();
    if (item.type === 'series') el('new-episodes-urls').value = (item.episodes || new Array()).join('\n');
    else el('new-video-url').value = item.videoUrl || '';
    el('add-movie-modal').classList.remove('hidden');
}
function toggleAddModal(s) { el('add-movie-modal').classList.toggle('hidden', !s); }
function toggleEpisodesInput() {
    const t = document.querySelector('input[name="content-type"]:checked').value;
    el('single-url-box').classList.toggle('hidden', t === 'series');
    el('series-urls-box').classList.toggle('hidden', t !== 'series');
}
function saveContent(e) {
    e.preventDefault();
    if (!isAdmin) return;
    const key = el('edit-firebase-key').value;
    const title = el('new-title').value.trim(), meta = el('new-meta').value.trim(), poster = el('new-poster').value.trim();
    const type = document.querySelector('input[name="content-type"]:checked').value;
    let d = { title, meta, poster, type, updatedAt: Date.now() };
    if (type === 'series') {
        const eps = el('new-episodes-urls').value.trim().split('\n').map(u => u.trim()).filter(u => u !== '');
        if (!eps.length) return alert('Добавьте хотя бы одну ссылку!');
        d.episodes = eps;
    } else {
        const u = el('new-video-url').value.trim();
        if (!u) return alert('Вставьте ссылку на видео!');
        d.videoUrl = u;
    }
    if (key) catalogRef.child(key).update(d); else { d.createdAt = Date.now(); catalogRef.push(d); }
    toggleAddModal(false);
}
function deleteContent(e, key) { e.stopPropagation(); if (isAdmin && confirm('Удалить?')) catalogRef.child(key).remove(); }
function getEmbedUrl(url) {
    if (url.includes('vk.com') || url.includes('vkvideo.ru/video')) {
        const ids = url.split('video').pop().split('?').at(0).split('_');
        if (ids.length === 2) return 'https://vk.' + 'com/video_ext.php?oid=' + ids.at(0) + '&id=' + ids.at(1) + '&hd=2';
    }
    if (url.includes('rutube.ru/video/')) {
        const id = url.split('rutube.ru/video/').pop().split('/').at(0).split('?').at(0);
        if (id) return 'https://rutube.' + 'ru/play/embed/' + id;
    }
    if (url.includes('youtu.be/')) return 'https://www.youtube.' + 'com/embed/' + url.split('youtu.be/').pop().split('?').at(0);
    if (url.includes('youtube.com')) return 'https://www.youtube.' + 'com/embed/' + new URLSearchParams(url.split('?').pop()).get('v');
    return null;
}
function playSource(url, autoPlay = false) {
    const vp = el('main-player'), ep = el('embed-player'), emb = getEmbedUrl(url);
    if (emb || url.includes('video_ext.php') || url.includes('/embed/')) {
        vp.pause(); vp.src = ''; vp.classList.add('hidden'); ep.src = emb || url; ep.classList.remove('hidden');
    } else {
        ep.src = ''; ep.classList.add('hidden'); if (vp.src !== url) vp.src = url; vp.classList.remove('hidden');
        if (autoPlay) vp.play().catch(() => {});
    }
}
function selectAndSyncContent(item, idx = 0) {
    const vUrl = item.type === 'series' ? item.episodes.at(idx) : item.videoUrl;
    stateRef.set({ item, episodeIndex: idx, videoUrl: vUrl, isPlaying: false, currentTime: 0, updatedBy: myClientId, timestamp: Date.now() });
    sendSystemToCloud(`${userAvatar} ${username || 'Участник'} включил(а): «${item.title}»${item.type === 'series' ? ` (${idx + 1} серия)` : ''}`);
}
function applyRoomState(s) {
    if (!s || !s.item) return;
    const item = s.item, idx = s.episodeIndex || 0, vp = el('main-player');
    el('movie-title').textContent = item.title;
    el('movie-meta').innerHTML = `${escapeHtml(item.meta)} • Комната <strong>#${roomCode}</strong>`;
    el('catalog-screen').classList.add('hidden');
    el('cinema-screen').classList.remove('hidden');
    if (item.type === 'series' && item.episodes && item.episodes.length) {
        el('episodes-bar').classList.remove('hidden');
        el('episodes-list').innerHTML = '';
        item.episodes.forEach((u, i) => {
            const btn = document.createElement('button');
            btn.className = 'ep-btn' + (i === idx ? ' active' : '');
            btn.textContent = `${i + 1} серия`;
            btn.onclick = () => selectAndSyncContent(item, i);
            el('episodes-list').appendChild(btn);
        });
    } else el('episodes-bar').classList.add('hidden');
    isRemoteUpdate = true;
    playSource(s.videoUrl, s.isPlaying);
    if (!vp.classList.contains('hidden')) {
        if (Math.abs(vp.currentTime - s.currentTime) > 2) vp.currentTime = s.currentTime;
        if (s.isPlaying) vp.play().catch(() => {}); else vp.pause();
    }
    setTimeout(() => { isRemoteUpdate = false; }, 300);
}

stateRef.on('value', (s) => { if (s.val()) applyRoomState(s.val()); });
el('main-player').addEventListener('play', () => { if (!isRemoteUpdate) stateRef.update({ isPlaying: true, currentTime: el('main-player').currentTime, updatedBy: myClientId }); });
el('main-player').addEventListener('pause', () => { if (!isRemoteUpdate) stateRef.update({ isPlaying: false, currentTime: el('main-player').currentTime, updatedBy: myClientId }); });
el('main-player').addEventListener('seeked', () => { if (!isRemoteUpdate) stateRef.update({ currentTime: el('main-player').currentTime, updatedBy: myClientId }); });

function sendReaction(emoji) { reactionsRef.push({ emoji, timestamp: Date.now() }); }
reactionsRef.limitToLast(1).on('child_added', (s) => {
    const d = s.val();
    if (!d || Date.now() - d.timestamp > 5000) return;
    const node = document.createElement('div');
    node.className = 'floating-emoji';
    node.textContent = d.emoji;
    node.style.left = Math.floor(15 + Math.random() * 70) + '%';
    el('reactions-layer').appendChild(node);
    setTimeout(() => node.remove(), 2600);
});

function toggleCall() {
    const c = el('jitsi-container'), b = el('toggle-call-btn');
    if (jitsiApi) { jitsiApi.dispose(); jitsiApi = null; c.innerHTML = ''; c.classList.add('hidden'); b.textContent = '📞 Подключиться'; b.classList.remove('active'); return; }
    if (typeof JitsiMeetExternalAPI === 'undefined') return alert('Модуль видеосвязи не загрузился.');
    c.classList.remove('hidden'); b.textContent = '📴 Отключиться'; b.classList.add('active');
    jitsiApi = new JitsiMeetExternalAPI('meet.jit.si', { roomName: 'KinoVmesteRoom_' + roomCode, width: '100%', height: 220, parentNode: c, userInfo: { displayName: username || 'Зритель' }, configOverwrite: { prejoinPageEnabled: false }, interfaceConfigOverwrite: { TOOLBAR_BUTTONS: new Array('microphone', 'camera', 'hangup'), SHOW_JITSI_WATERMARK: false } });
}

function showCatalog() { isRemoteUpdate = true; el('main-player').pause(); el('embed-player').src = ''; el('cinema-screen').classList.add('hidden'); el('catalog-screen').classList.remove('hidden'); setTimeout(() => { isRemoteUpdate = false; }, 200); }
function loadVideoFromFile(e) {
    const f = e.target.files.item(0);
    if (f) { el('movie-title').textContent = f.name; el('movie-meta').innerHTML = `Файл • Комната <strong>#${roomCode}</strong>`; el('episodes-bar').classList.add('hidden'); el('catalog-screen').classList.add('hidden'); el('cinema-screen').classList.remove('hidden'); playSource(URL.createObjectURL(f), true); }
}
function copyInviteLink() { navigator.clipboard.writeText(window.location.href).then(() => alert(`Ссылка на комнату #${roomCode} скопирована!`)); }
function sendMessage(e) {
    e.preventDefault();
    const t = el('chat-input').value.trim();
    if (!t) return;
    messagesRef.push({ type: 'chat', senderId: myClientId, author: username || 'Гость', avatar: userAvatar || '🦊', color: userColor || '#ff6b6b', text: t, timestamp: Date.now() });
    el('chat-input').value = '';
}
function sendSystemToCloud(t) { messagesRef.push({ type: 'system', text: t, timestamp: Date.now() }); }
messagesRef.limitToLast(50).on('child_added', (s) => {
    const m = s.val();
    if (!m) return;
    const div = document.createElement('div');
    if (m.type === 'system') { div.className = 'message system'; div.textContent = m.text; }
    else {
        const me = m.senderId === myClientId, av = m.avatar ? m.avatar + ' ' : '', col = m.color || (me ? '#ff6b6b' : '#4ea8de');
        div.className = 'message ' + (me ? 'me' : 'friend');
        div.innerHTML = `<span class="author" style="color: ${col}">${av}${escapeHtml(m.author)}:</span><p>${escapeHtml(m.text)}</p>`;
    }
    el('chat-messages').appendChild(div);
    el('chat-messages').scrollTop = el('chat-messages').scrollHeight;
});
function escapeHtml(t) { if (!t) return ''; const d = document.createElement('div'); d.textContent = t; return d.innerHTML; }
updateAdminUI();
