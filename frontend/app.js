const isLaragonApache = window.location.hostname === 'localhost' && window.location.pathname.includes('/cpk-pbp-chat-app');
const API_BASE = isLaragonApache
    ? '/cpk-pbp-chat-app/backend/api'
    : 'http://localhost/cpk-pbp-chat-app/backend/api';

const EMOJIS = ['😀','😂','🤣','😊','😍','🥰','😎','🤔','😅','😭','🙏','👍','👎','❤️','🔥','🎉','💯','✅','⚽','🏆','🔴','⚫','👑','🚀'];

const VIP_STICKERS = [
    { id: 'vip-1', label: 'Understand King', src: 'assets/united/stickers/vip-1.png' },
    { id: 'vip-2', label: 'King Nya Mana?', src: 'assets/united/stickers/vip-2.png' },
    { id: 'vip-3', label: 'Boleh Begadang', src: 'assets/united/stickers/vip-3.png' },
    { id: 'vip-4', label: 'Bruno #8', src: 'assets/united/stickers/vip-4.png' },
    { id: 'vip-5', label: 'Mainoo 26/27', src: 'assets/united/stickers/vip-5.png' },
];

const state = {
    user: null,
    isVip: false,
    contacts: [],
    filter: 'all',
    activePeerId: null,
    activePeerData: null,
    messages: [],
    msgSearchKeyword: '',
    replyTo: null,
    pollTimer: null,
    selectedImage: null,
    selectedFile: null,
};

// ==========================================
// FALLBACK OTOMATIS GAMBAR LAYAR AWAL
// ==========================================
(function initEmptyBgFallback() {
    const img = document.getElementById('empty-bg-img');
    const fallback = document.getElementById('empty-fallback');
    if (!img || !fallback) return;

    const candidates = [
        'assets/united/bg-empty.png',
        'assets/united/bg-empty.jpg',
        'assets/united/bg-empty.png.png',
        'assets/united/stickers/bg-empty.png',
    ];
    let idx = 0;

    img.addEventListener('error', () => {
        idx += 1;
        if (idx < candidates.length) {
            img.src = candidates[idx];
        } else {
            img.classList.add('hidden');
            fallback.classList.remove('hidden');
        }
    });
})();

function showToast(msg, isError = false) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.toggle('error', isError);
    toast.classList.remove('hidden');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.add('hidden'), 3200);
}

async function apiRequest(endpoint, options = {}) {
    const headers = options.headers || {};
    if (state.user?.id) {
        headers['X-User-Id'] = String(state.user.id);
    }

    const response = await fetch(`${API_BASE}${endpoint}`, {
        credentials: 'include',
        ...options,
        headers,
    });

    const rawText = await response.text();
    let json = {};

    if (rawText.trim() !== '') {
        try {
            json = JSON.parse(rawText);
        } catch {
            throw new Error(`Server Error (${response.status}): ${rawText.slice(0, 120)}`);
        }
    } else if (!response.ok) {
        throw new Error(`Endpoint tidak ditemukan (HTTP ${response.status}).`);
    }

    if (!response.ok) {
        throw new Error(json.message || `Terjadi kesalahan (HTTP ${response.status}).`);
    }
    return json;
}

function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str ?? '';
    return div.innerHTML;
}

function formatTime(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr.replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function formatLastSeen(peer) {
    if (Number(peer.is_online) === 1) return 'Online';
    if (!peer.last_seen) return 'Offline';
    const d = new Date(peer.last_seen.replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return 'Offline';
    return `Terakhir dilihat pukul ${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
}

// ==========================================
// TEMA & WALLPAPER (DARI MENU SETTINGS)
// ==========================================
function applyTheme(theme) {
    document.body.classList.remove('theme-united', 'theme-dark', 'theme-light');
    document.body.classList.add(`theme-${theme || 'united'}`);
}

applyTheme(localStorage.getItem('united_theme') || 'united');

document.querySelectorAll('.theme-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
        const theme = btn.dataset.theme;
        localStorage.setItem('united_theme', theme);
        applyTheme(theme);
        showToast('Tema tampilan diperbarui.');
    });
});

function applyChatWallpaper(type, customDataUrl = null) {
    const chatArea = document.getElementById('chat-area');
    chatArea.classList.remove('wp-mu-heart', 'wp-mu-crimson', 'wp-dark', 'wp-default', 'wp-custom');
    chatArea.style.backgroundImage = '';

    if (type === 'custom' && customDataUrl) {
        chatArea.classList.add('wp-custom');
        chatArea.style.backgroundImage = `url("${customDataUrl}")`;
    } else {
        chatArea.classList.add(`wp-${type || 'mu-heart'}`);
    }
}

applyChatWallpaper(
    localStorage.getItem('united_wallpaper') || 'mu-heart',
    localStorage.getItem('united_wallpaper_custom')
);

document.querySelectorAll('.wp-option').forEach((btn) => {
    btn.addEventListener('click', () => {
        const wp = btn.dataset.wp;
        localStorage.setItem('united_wallpaper', wp);
        applyChatWallpaper(wp);
        showToast('Wallpaper ruang chat diperbarui.');
    });
});

document.getElementById('custom-wallpaper-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        const dataUrl = String(reader.result);
        try {
            localStorage.setItem('united_wallpaper', 'custom');
            localStorage.setItem('united_wallpaper_custom', dataUrl);
        } catch {}
        applyChatWallpaper('custom', dataUrl);
        showToast('Wallpaper foto terpasang.');
    };
    reader.readAsDataURL(file);
});

// ==========================================
// SETTINGS MODAL & UNITED VIP
// ==========================================
function openSettingsModal(defaultTab = 'stab-profile') {
    document.getElementById('edit-name').value = state.user.name;
    document.getElementById('edit-bio').value = state.user.bio || 'Glory Glory Man United';
    document.getElementById('edit-avatar-preview').src = state.user.profile_picture;
    document.getElementById('edit-avatar-file').value = '';
    switchSettingsTab(defaultTab);
    document.getElementById('modal-settings').classList.remove('hidden');
}

function switchSettingsTab(tabId) {
    document.querySelectorAll('.s-nav-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.stab === tabId);
    });
    document.querySelectorAll('.settings-pane').forEach((p) => {
        p.classList.toggle('hidden', p.id !== tabId);
    });
}

document.querySelectorAll('.s-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.stab));
});

document.getElementById('btn-open-settings').addEventListener('click', () => openSettingsModal('stab-appearance'));
document.getElementById('btn-open-profile').addEventListener('click', () => openSettingsModal('stab-profile'));

function loadVipState() {
    if (!state.user) return;
    state.isVip = localStorage.getItem(`united_vip_${state.user.id}`) === '1';
    document.getElementById('my-vip-badge').classList.toggle('hidden', !state.isVip);
    document.getElementById('my-avatar').classList.toggle('vip-ring', state.isVip);
    document.getElementById('vip-status-desc').textContent = state.isVip
        ? 'Status: 👑 UNITED VIP AKTIF'
        : 'Status: Member Reguler';
    document.getElementById('vip-activate-box').classList.toggle('hidden', state.isVip);
    renderStickerPicker();
}

document.getElementById('btn-activate-vip').addEventListener('click', () => {
    const code = document.getElementById('vip-code-input').value.trim().toUpperCase();
    if (code !== 'GGMU1878' && code !== 'UNITEDVIP') {
        showToast('Kode VIP salah. Gunakan GGMU1878', true);
        return;
    }
    localStorage.setItem(`united_vip_${state.user.id}`, '1');
    loadVipState();
    showToast('👑 Selamat! Akun United VIP aktif, semua stiker terbuka!');
});

// ==========================================
// EMOJI & STIKER VIP PICKER
// ==========================================
const pickerPopover = document.getElementById('emoji-sticker-picker');
const emojiGrid = document.getElementById('pane-emoji');

emojiGrid.innerHTML = EMOJIS.map((em) => `<button type="button" class="emoji-btn">${em}</button>`).join('');
emojiGrid.querySelectorAll('.emoji-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
        const input = document.getElementById('input-message');
        input.value += btn.textContent;
        input.focus();
    });
});

document.getElementById('btn-toggle-picker').addEventListener('click', () => {
    pickerPopover.classList.toggle('hidden');
});

document.querySelectorAll('.picker-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.picker-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        const target = tab.dataset.pane;
        document.getElementById('pane-emoji').classList.toggle('hidden', target !== 'pane-emoji');
        document.getElementById('pane-sticker').classList.toggle('hidden', target !== 'pane-sticker');
    });
});

document.getElementById('btn-go-vip').addEventListener('click', () => {
    pickerPopover.classList.add('hidden');
    openSettingsModal('stab-vip');
});

function renderStickerPicker() {
    document.getElementById('sticker-lock-banner').classList.toggle('hidden', state.isVip);
    const grid = document.getElementById('sticker-grid');

    grid.innerHTML = VIP_STICKERS.map((st) => `
        <button type="button" class="sticker-item ${state.isVip ? '' : 'locked'}" data-src="${st.src}">
            <img src="${st.src}" alt="${escapeHtml(st.label)}">
            <span>${state.isVip ? escapeHtml(st.label) : '🔒 VIP'}</span>
        </button>
    `).join('');

    grid.querySelectorAll('.sticker-item').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!state.isVip) {
                showToast('Aktifkan United VIP di Settings untuk memakai stiker ini!', true);
                return;
            }
            pickerPopover.classList.add('hidden');
            await sendSticker(btn.dataset.src);
        });
    });
}

async function sendSticker(stickerSrc) {
    if (!state.activePeerId) return;
    try {
        await apiRequest(`/messages/${state.activePeerId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                message: `[STICKER]${stickerSrc}`,
                reply_to_id: state.replyTo ? Number(state.replyTo.id) : null,
            }),
        });
        clearReply();
        await fetchMessages(true);
        loadConversations();
    } catch (err) {
        showToast(err.message, true);
    }
}

// ==========================================
// AUTENTIKASI & PROFIL
// ==========================================
async function checkSession() {
    try {
        const res = await apiRequest('/auth/me');
        enterApp(res.data.user);
    } catch {
        document.getElementById('auth-screen').classList.remove('hidden');
        document.getElementById('app-screen').classList.add('hidden');
    }
}

function enterApp(user) {
    state.user = user;
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-screen').classList.remove('hidden');
    renderMyProfile();
    loadVipState();
    loadConversations();
    startPolling();
}

function renderMyProfile() {
    if (!state.user) return;
    document.getElementById('my-name').textContent = state.user.name;
    document.getElementById('my-bio').textContent = state.user.bio || 'Glory Glory Man United';
    document.getElementById('my-avatar').src = state.user.profile_picture;
}

document.getElementById('tab-login').addEventListener('click', () => {
    document.getElementById('tab-login').classList.add('active');
    document.getElementById('tab-register').classList.remove('active');
    document.getElementById('login-form').classList.remove('hidden');
    document.getElementById('register-form').classList.add('hidden');
});

document.getElementById('tab-register').addEventListener('click', () => {
    document.getElementById('tab-register').classList.add('active');
    document.getElementById('tab-login').classList.remove('active');
    document.getElementById('register-form').classList.remove('hidden');
    document.getElementById('login-form').classList.add('hidden');
});

document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const phone = document.getElementById('login-phone').value.trim();
    try {
        const res = await apiRequest('/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone }),
        });
        showToast('Selamat datang di United Chat Team!');
        enterApp(res.data.user);
    } catch (err) {
        showToast(err.message, true);
    }
});

document.getElementById('register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('reg-name').value.trim();
    const phone = document.getElementById('reg-phone').value.trim();
    try {
        const res = await apiRequest('/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, phone }),
        });
        showToast('Akun berhasil dibuat!');
        enterApp(res.data.user);
    } catch (err) {
        showToast(err.message, true);
    }
});

document.getElementById('btn-logout').addEventListener('click', async () => {
    try {
        await apiRequest('/auth/logout', { method: 'POST' });
    } catch {}
    stopPolling();
    state.user = null;
    state.activePeerId = null;
    document.getElementById('app-screen').classList.add('hidden');
    document.getElementById('auth-screen').classList.remove('hidden');
    showToast('Anda telah keluar.');
});

document.getElementById('edit-avatar-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (file) {
        document.getElementById('edit-avatar-preview').src = URL.createObjectURL(file);
    }
});

document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData();
    formData.append('name', document.getElementById('edit-name').value.trim());
    formData.append('bio', document.getElementById('edit-bio').value.trim());
    const avatarFile = document.getElementById('edit-avatar-file').files[0];
    if (avatarFile) {
        formData.append('avatar', avatarFile);
    }

    try {
        const res = await apiRequest('/users/profile', {
            method: 'POST',
            body: formData,
        });
        state.user = res.data.user;
        renderMyProfile();
        document.getElementById('modal-settings').classList.add('hidden');
        showToast('Profil diperbarui.');
    } catch (err) {
        showToast(err.message, true);
    }
});

// ==========================================
// KONTAK & DAFTAR PERCAKAPAN
// ==========================================
async function loadConversations() {
    try {
        const res = await apiRequest('/contacts');
        state.contacts = res.data.contacts || [];
        renderConversationList();
    } catch (err) {
        console.error(err);
    }
}

document.querySelectorAll('.pill').forEach((pill) => {
    pill.addEventListener('click', () => {
        document.querySelectorAll('.pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.filter = pill.dataset.filter;
        renderConversationList();
    });
});

function renderConversationList() {
    const container = document.getElementById('conversation-list');
    const keyword = document.getElementById('search-contact').value.toLowerCase().trim();

    const filtered = state.contacts.filter((c) => {
        if (state.filter === 'unread' && Number(c.unread_count) <= 0) return false;
        if (state.filter === 'saved' && Number(c.is_saved) !== 1) return false;

        const displayName = (c.alias_name || c.name || '').toLowerCase();
        return displayName.includes(keyword) || (c.phone || '').includes(keyword);
    });

    if (filtered.length === 0) {
        container.innerHTML = `<p style="padding:24px;text-align:center;color:var(--text-muted);font-size:13px;">Belum ada percakapan.</p>`;
        return;
    }

    container.innerHTML = filtered.map((c) => {
        const displayName = c.alias_name ? `${c.alias_name} (${c.name})` : c.name;
        const isActive = Number(c.user_id) === Number(state.activePeerId);
        const onlineDot = Number(c.is_online) === 1 ? '<span class="online-dot"></span>' : '';

        let prefixTick = '';
        if (c.last_sender_id && Number(c.last_sender_id) === Number(state.user.id)) {
            prefixTick = Number(c.last_is_read) === 1
                ? '<span class="tick-read">✓✓</span> '
                : '✓ ';
        }

        let preview = c.last_message || '';
        if (preview.startsWith('[STICKER]')) preview = '👑 Stiker VIP';
        if (!preview && c.last_image) preview = '📷 Foto';
        if (!preview && c.last_file) preview = '📎 Dokumen';
        if (!preview) preview = c.bio || c.phone;

        const unreadHtml = Number(c.unread_count) > 0
            ? `<span class="unread-badge">${c.unread_count}</span>`
            : '';

        return `
            <div class="conv-item ${isActive ? 'active' : ''}" data-peer-id="${c.user_id}">
                <div class="avatar-wrap">
                    <img src="${escapeHtml(c.profile_picture)}" alt="Avatar" class="avatar">
                    ${onlineDot}
                </div>
                <div class="conv-body">
                    <div class="conv-top">
                        <span class="conv-name">${escapeHtml(displayName)}</span>
                        <span class="conv-time">${formatTime(c.last_message_at)}</span>
                    </div>
                    <div class="conv-bottom">
                        <span class="conv-preview">${prefixTick}${escapeHtml(preview)}</span>
                        ${unreadHtml}
                    </div>
                </div>
            </div>
        `;
    }).join('');

    container.querySelectorAll('.conv-item').forEach((item) => {
        item.addEventListener('click', () => {
            openChat(Number(item.dataset.peerId));
        });
    });
}

document.getElementById('search-contact').addEventListener('input', renderConversationList);

// Modal Tambah Kontak & Direktori
document.getElementById('btn-open-add-contact').addEventListener('click', async () => {
    document.getElementById('contact-phone').value = '';
    document.getElementById('contact-alias').value = '';
    document.getElementById('modal-add-contact').classList.remove('hidden');

    try {
        const res = await apiRequest('/users/directory');
        const list = document.getElementById('user-directory-list');
        const users = res.data.users || [];
        if (users.length === 0) {
            list.innerHTML = '<small style="color:var(--text-muted);">Belum ada pengguna lain yang terdaftar.</small>';
            return;
        }
        list.innerHTML = users.map((u) => `
            <div class="dir-item">
                <div class="dir-user">
                    <img src="${escapeHtml(u.profile_picture)}" class="avatar" style="width:36px;height:36px;">
                    <div>
                        <strong style="font-size:13.5px;display:block;">${escapeHtml(u.name)}</strong>
                        <small style="color:var(--text-muted);font-size:11.5px;">${escapeHtml(u.phone)} • ${escapeHtml(u.bio || 'Ada')}</small>
                    </div>
                </div>
                <button type="button" class="btn btn-sm btn-primary btn-quick-chat" data-id="${u.id}">Chat</button>
            </div>
        `).join('');

        list.querySelectorAll('.btn-quick-chat').forEach((btn) => {
            btn.addEventListener('click', () => {
                document.getElementById('modal-add-contact').classList.add('hidden');
                openChat(Number(btn.dataset.id));
            });
        });
    } catch (err) {
        console.error(err);
    }
});

document.getElementById('add-contact-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const phone = document.getElementById('contact-phone').value.trim();
    const aliasName = document.getElementById('contact-alias').value.trim();

    try {
        const res = await apiRequest('/contacts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, alias_name: aliasName }),
        });
        document.getElementById('modal-add-contact').classList.add('hidden');
        showToast('Kontak disimpan.');
        await loadConversations();
        openChat(Number(res.data.contact.id));
    } catch (err) {
        showToast(err.message, true);
    }
});

// ==========================================
// RUANG CHAT, REPLY, EDIT, STIKER, GAMBAR & FILE
// ==========================================
async function openChat(peerId) {
    state.activePeerId = peerId;
    clearReply();
    document.getElementById('app-screen').classList.add('chat-open');
    document.getElementById('chat-empty').classList.add('hidden');
    document.getElementById('chat-active').classList.remove('hidden');

    renderConversationList();
    await fetchMessages(true);
    loadConversations();
}

document.getElementById('btn-back-mobile').addEventListener('click', () => {
    document.getElementById('app-screen').classList.remove('chat-open');
    state.activePeerId = null;
});

async function fetchMessages(scrollToBottom = false) {
    if (!state.activePeerId) return;
    try {
        const res = await apiRequest(`/messages/${state.activePeerId}`);
        const peer = res.data.peer;
        state.activePeerData = peer;
        const contactMeta = state.contacts.find((c) => Number(c.user_id) === Number(peer.id));
        const displayName = contactMeta?.alias_name ? `${contactMeta.alias_name} (${peer.name})` : peer.name;

        document.getElementById('peer-avatar').src = peer.profile_picture;
        document.getElementById('peer-display-name').textContent = displayName;
        document.getElementById('peer-status-text').textContent = formatLastSeen(peer);
        document.getElementById('peer-online-dot').classList.toggle('hidden', Number(peer.is_online) !== 1);

        updateInfoDrawer(peer, displayName);

        const prevCount = state.messages.length;
        state.messages = res.data.messages || [];
        renderMessages(scrollToBottom || state.messages.length > prevCount);
    } catch (err) {
        console.error(err);
    }
}

function renderMessages(scrollToBottom = false) {
    const container = document.getElementById('message-container');
    const keyword = state.msgSearchKeyword.toLowerCase().trim();

    const list = keyword
        ? state.messages.filter((m) => (m.message || '').toLowerCase().includes(keyword))
        : state.messages;

    container.innerHTML = list.map((m) => {
        const isOut = Number(m.sender_id) === Number(state.user.id);
        const rawMsg = m.message || '';
        const isSticker = rawMsg.startsWith('[STICKER]');

        let quoteHtml = '';
        if (m.reply_to_id) {
            const qSender = Number(m.reply_sender_id) === Number(state.user.id)
                ? 'Anda'
                : (m.reply_sender_name || 'Pengguna');
            let qText = m.reply_message || (m.reply_image ? '📷 Foto' : (m.reply_file ? '📎 Dokumen' : 'Pesan dihapus'));
            if (qText.startsWith('[STICKER]')) qText = '👑 Stiker VIP';
            quoteHtml = `
                <div class="msg-quote" data-jump-id="${m.reply_to_id}">
                    <strong>${escapeHtml(qSender)}</strong>
                    <span>${escapeHtml(qText)}</span>
                </div>
            `;
        }

        const stickerHtml = isSticker
            ? `<img src="${escapeHtml(rawMsg.replace('[STICKER]', ''))}" alt="Stiker VIP" class="msg-sticker">`
            : '';
        const imageHtml = m.image
            ? `<img src="${API_BASE}/images/${encodeURIComponent(m.image)}" alt="Gambar" class="msg-image">`
            : '';
        const fileHtml = m.file
            ? `<a href="${API_BASE}/files/${encodeURIComponent(m.file)}" class="msg-file" download>📄 ${escapeHtml(m.file)}</a>`
            : '';
        const textHtml = (!isSticker && rawMsg)
            ? `<div class="msg-text">${escapeHtml(rawMsg)}</div>`
            : '';

        const editedTag = (!isSticker && Number(m.is_edited) === 1) ? '<span>(diedit)</span>' : '';
        const statusTick = isOut
            ? (Number(m.is_read) === 1 ? '<span class="tick-read">✓✓</span>' : '✓')
            : '';

        const editBtn = (isOut && !isSticker && rawMsg)
            ? `<button type="button" class="msg-action-btn edit" data-id="${m.id}" title="Edit">✏️</button>`
            : '';
        const delBtn = isOut
            ? `<button type="button" class="msg-action-btn del" data-id="${m.id}" title="Hapus">🗑️</button>`
            : '';

        return `
            <div class="msg-row ${isOut ? 'out' : 'in'}" id="msg-${m.id}">
                <div class="msg-bubble ${isSticker ? 'sticker-bubble' : ''}">
                    ${quoteHtml}
                    ${stickerHtml}
                    ${imageHtml}
                    ${fileHtml}
                    ${textHtml}
                    <div class="msg-meta">
                        ${editedTag}
                        <span>${formatTime(m.created_at)} ${statusTick}</span>
                        <span class="msg-actions">
                            <button type="button" class="msg-action-btn reply" data-id="${m.id}" title="Balas">↩️</button>
                            ${editBtn}
                            ${delBtn}
                        </span>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    container.querySelectorAll('.msg-image, .msg-sticker').forEach((img) => {
        img.addEventListener('click', () => openLightbox(img.src));
    });

    container.querySelectorAll('.msg-quote').forEach((q) => {
        q.addEventListener('click', () => {
            const targetEl = document.getElementById(`msg-${q.dataset.jumpId}`);
            if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });
    });

    container.querySelectorAll('.msg-action-btn.reply').forEach((btn) => {
        btn.addEventListener('click', () => setReply(Number(btn.dataset.id)));
    });
    container.querySelectorAll('.msg-action-btn.edit').forEach((btn) => {
        btn.addEventListener('click', () => editMessage(Number(btn.dataset.id)));
    });
    container.querySelectorAll('.msg-action-btn.del').forEach((btn) => {
        btn.addEventListener('click', () => deleteMessage(Number(btn.dataset.id)));
    });

    if (scrollToBottom) {
        container.scrollTop = container.scrollHeight;
    }
}

function setReply(messageId) {
    const msg = state.messages.find((m) => Number(m.id) === messageId);
    if (!msg) return;
    state.replyTo = msg;
    const senderName = Number(msg.sender_id) === Number(state.user.id)
        ? 'Anda'
        : (state.activePeerData?.name || 'Kontak');
    let previewText = msg.message || (msg.image ? '📷 Foto' : '📎 Dokumen');
    if (previewText.startsWith('[STICKER]')) previewText = '👑 Stiker VIP';

    document.getElementById('reply-preview-sender').textContent = `Membalas ${senderName}`;
    document.getElementById('reply-preview-text').textContent = previewText;
    document.getElementById('reply-preview-bar').classList.remove('hidden');
    document.getElementById('input-message').focus();
}

function clearReply() {
    state.replyTo = null;
    document.getElementById('reply-preview-bar').classList.add('hidden');
}

document.getElementById('btn-cancel-reply').addEventListener('click', clearReply);

async function editMessage(messageId) {
    const msg = state.messages.find((m) => Number(m.id) === messageId);
    if (!msg) return;
    const updatedText = prompt('Edit pesan:', msg.message || '');
    if (updatedText === null || updatedText.trim() === '' || updatedText.trim() === msg.message) return;

    try {
        await apiRequest(`/messages/${messageId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: updatedText.trim() }),
        });
        showToast('Pesan diperbarui.');
        await fetchMessages(false);
        loadConversations();
    } catch (err) {
        showToast(err.message, true);
    }
}

async function deleteMessage(messageId) {
    if (!confirm('Hapus pesan ini untuk semua orang?')) return;
    try {
        await apiRequest(`/messages/${messageId}`, { method: 'DELETE' });
        await fetchMessages(false);
        loadConversations();
    } catch (err) {
        showToast(err.message, true);
    }
}

// Pencarian dalam chat
document.getElementById('btn-search-msg').addEventListener('click', () => {
    document.getElementById('in-chat-search').classList.toggle('hidden');
    document.getElementById('input-search-msg').focus();
});

document.getElementById('btn-close-search-msg').addEventListener('click', () => {
    state.msgSearchKeyword = '';
    document.getElementById('input-search-msg').value = '';
    document.getElementById('in-chat-search').classList.add('hidden');
    renderMessages(false);
});

document.getElementById('input-search-msg').addEventListener('input', (e) => {
    state.msgSearchKeyword = e.target.value;
    renderMessages(false);
});

// Lampiran Gambar & File
document.getElementById('input-image').addEventListener('change', (e) => {
    if (e.target.files[0]) {
        state.selectedImage = e.target.files[0];
        updateAttachmentPreview();
    }
});

document.getElementById('input-file').addEventListener('change', (e) => {
    if (e.target.files[0]) {
        state.selectedFile = e.target.files[0];
        updateAttachmentPreview();
    }
});

document.getElementById('btn-clear-attachment').addEventListener('click', clearAttachments);

function updateAttachmentPreview() {
    const preview = document.getElementById('attachment-preview');
    const items = [];
    if (state.selectedImage) items.push(`🖼️ ${state.selectedImage.name}`);
    if (state.selectedFile) items.push(`📎 ${state.selectedFile.name}`);

    if (items.length > 0) {
        document.getElementById('attachment-label').textContent = `Lampiran: ${items.join(' | ')}`;
        preview.classList.remove('hidden');
    } else {
        preview.classList.add('hidden');
    }
}

function clearAttachments() {
    state.selectedImage = null;
    state.selectedFile = null;
    document.getElementById('input-image').value = '';
    document.getElementById('input-file').value = '';
    document.getElementById('attachment-preview').classList.add('hidden');
}

// Kirim Pesan
document.getElementById('message-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.activePeerId) return;
    pickerPopover.classList.add('hidden');

    const inputEl = document.getElementById('input-message');
    const text = inputEl.value.trim();
    if (!text && !state.selectedImage && !state.selectedFile) return;

    try {
        if (state.selectedImage || state.selectedFile) {
            const formData = new FormData();
            if (text) formData.append('message', text);
            if (state.replyTo) formData.append('reply_to_id', String(state.replyTo.id));
            if (state.selectedImage) formData.append('image', state.selectedImage);
            if (state.selectedFile) formData.append('file', state.selectedFile);

            await apiRequest(`/messages/${state.activePeerId}`, {
                method: 'POST',
                body: formData,
            });
        } else {
            await apiRequest(`/messages/${state.activePeerId}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: text,
                    reply_to_id: state.replyTo ? Number(state.replyTo.id) : null,
                }),
            });
        }

        inputEl.value = '';
        clearAttachments();
        clearReply();
        await fetchMessages(true);
        loadConversations();
    } catch (err) {
        showToast(err.message, true);
    }
});

// ==========================================
// PANEL KANAN: INFO KONTAK & MEDIA BERSAMA
// ==========================================
document.getElementById('btn-toggle-contact-info').addEventListener('click', () => {
    document.getElementById('contact-info-drawer').classList.toggle('hidden');
});
document.getElementById('btn-info-drawer').addEventListener('click', () => {
    document.getElementById('contact-info-drawer').classList.toggle('hidden');
});
document.getElementById('btn-close-drawer').addEventListener('click', () => {
    document.getElementById('contact-info-drawer').classList.add('hidden');
});

function updateInfoDrawer(peer, displayName) {
    document.getElementById('drawer-avatar').src = peer.profile_picture;
    document.getElementById('drawer-name').textContent = displayName;
    document.getElementById('drawer-phone').textContent = peer.phone;
    document.getElementById('drawer-bio').textContent = peer.bio || 'Ada';

    const images = state.messages.filter((m) => m.image);
    document.getElementById('shared-media-count').textContent = String(images.length);
    const grid = document.getElementById('shared-media-grid');
    grid.innerHTML = images.map((m) => `
        <img src="${API_BASE}/images/${encodeURIComponent(m.image)}" alt="Media">
    `).join('');
    grid.querySelectorAll('img').forEach((img) => {
        img.addEventListener('click', () => openLightbox(img.src));
    });
}

document.getElementById('btn-edit-alias').addEventListener('click', async () => {
    if (!state.activePeerId) return;
    const current = state.contacts.find((c) => Number(c.user_id) === Number(state.activePeerId));
    const newAlias = prompt('Masukkan nama alias baru untuk kontak ini:', current?.alias_name || '');
    if (newAlias === null) return;

    try {
        await apiRequest(`/contacts/${state.activePeerId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ alias_name: newAlias.trim() }),
        });
        showToast('Nama alias diperbarui.');
        await loadConversations();
        fetchMessages(false);
    } catch (err) {
        showToast(err.message, true);
    }
});

document.getElementById('btn-clear-chat').addEventListener('click', async () => {
    if (!state.activePeerId) return;
    if (!confirm('Bersihkan seluruh riwayat chat dengan kontak ini?')) return;

    try {
        await apiRequest(`/messages/clear/${state.activePeerId}`, { method: 'DELETE' });
        showToast('Riwayat chat dibersihkan.');
        await fetchMessages(false);
        loadConversations();
    } catch (err) {
        showToast(err.message, true);
    }
});

document.getElementById('btn-delete-contact').addEventListener('click', async () => {
    if (!state.activePeerId) return;
    if (!confirm('Hapus kontak ini dari daftar kontak Anda?')) return;

    try {
        await apiRequest(`/contacts/${state.activePeerId}`, { method: 'DELETE' });
        showToast('Kontak dihapus.');
        document.getElementById('contact-info-drawer').classList.add('hidden');
        await loadConversations();
    } catch (err) {
        showToast(err.message, true);
    }
});

function openLightbox(src) {
    document.getElementById('lightbox-img').src = src;
    document.getElementById('modal-lightbox').classList.remove('hidden');
}

function startPolling() {
    stopPolling();
    state.pollTimer = setInterval(() => {
        if (state.user) {
            loadConversations();
            if (state.activePeerId) {
                fetchMessages(false);
            }
        }
    }, 2500);
}

function stopPolling() {
    if (state.pollTimer) {
        clearInterval(state.pollTimer);
        state.pollTimer = null;
    }
}

document.querySelectorAll('.close-modal').forEach((btn) => {
    btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.target).classList.add('hidden');
    });
});

checkSession();