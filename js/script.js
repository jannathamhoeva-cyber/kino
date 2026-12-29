const catalogScreen = document.getElementById('catalog-screen');
const cinemaScreen = document.getElementById('cinema-screen');
const videoPlayer = document.getElementById('main-player');
const movieTitle = document.getElementById('movie-title');
const movieMeta = document.getElementById('movie-meta');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');

// Генерируем случайный номер комнаты при загрузке
document.getElementById('room-id').textContent = '#' + Math.floor(1000 + Math.random() * 9000);

// 1. Открыть комнату с выбранным фильмом
function openRoom(title, meta, videoSrc) {
    movieTitle.textContent = title;
    movieMeta.textContent = meta + ' • Смотрят: Вы и Друг (в сети 🟢)';
    videoPlayer.src = videoSrc;
    
    catalogScreen.classList.add('hidden');
    cinemaScreen.classList.remove('hidden');
    
    addSystemMessage(`Вы запустили: "${title}"`);
}

// 2. Вернуться обратно в каталог
function showCatalog() {
    videoPlayer.pause();
    cinemaScreen.classList.add('hidden');
    catalogScreen.classList.remove('hidden');
}

// 3. Загрузить видео по прямой ссылке
function loadVideoFromUrl() {
    const urlInput = document.getElementById('video-url-input');
    const url = urlInput.value.trim();
    
    if (!url) {
        alert('Пожалуйста, вставьте ссылку на видео!');
        return;
    }
    
    openRoom('Видео по ссылке', 'Пользовательский поток', url);
    urlInput.value = '';
}

// 4. Загрузить видеофайл с компьютера
function loadVideoFromFile(event) {
    const file = event.target.files[0];
    if (file) {
        const fileURL = URL.createObjectURL(file);
        openRoom(file.name, 'Локальный файл с устройства', fileURL);
    }
}

// 5. Скопировать ссылку-приглашение
function copyInviteLink() {
    const roomId = document.getElementById('room-id').textContent;
    const inviteUrl = window.location.href.split('?')[0] + '?room=' + roomId.replace('#', '');
    
    navigator.clipboard.writeText(inviteUrl).then(() => {
        alert(`Ссылка на комнату ${roomId} скопирована! Отправьте её другу.`);
    }).catch(() => {
        alert(`Код вашей комнаты: ${roomId}`);
    });
}

// 6. Отправка сообщения в чат
function sendMessage(event) {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;

    const msgDiv = document.createElement('div');
    msgDiv.className = 'message me';
    msgDiv.innerHTML = `<span class="author">Вы:</span><p>${escapeHtml(text)}</p>`;
    
    chatMessages.appendChild(msgDiv);
    chatInput.value = '';
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Добавление системного сообщения в чат
function addSystemMessage(text) {
    const sysDiv = document.createElement('div');
    sysDiv.className = 'message system';
    sysDiv.textContent = text;
    chatMessages.appendChild(sysDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Защита от HTML-тегов в сообщениях
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

videoPlayer.addEventListener('pause', () => {
    if (!videoPlayer.seeking && videoPlayer.currentTime > 0) {
        addSystemMessage('⏸ Вы поставили видео на паузу');
    }
});

videoPlayer.addEventListener('play', () => {
    addSystemMessage('▶ Вы возобновили просмотр');
});
