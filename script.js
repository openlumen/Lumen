const GROQ_API_KEY = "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";
const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";
const MAX_IMAGE_SIZE = 1024;
const IMAGE_QUALITY = 0.8;

const MODELS = {
    "llama-3.3-70b-versatile": "Llama 3.3",
    "llama-3.1-8b-instant": "Llama 3.1 8B",
    "mixtral-8x7b-32768": "Mixtral",
    "gemma2-9b-it": "Gemma 2"
};

class ChatApp {
    constructor() {
        this.chats = [];
        this.currentChatId = null;
        this.selectedImages = [];
        this.systemPrompt = '';
        this.currentModel = 'llama-3.3-70b-versatile';
        this.isStreaming = false;
        this.renamingChatId = null;
        this.recognition = null;
        this.isRecording = false;
        this.init();
    }

    init() {
        this.bindElements();
        this.loadSettings();
        this.loadChats();
        this.setupModals();
        this.setupEventListeners();
        this.setupTextareaAutoResize();
        this.setupVoice();
        this.setupSearch();
        document.getElementById('mainContainer').style.display = 'flex';
        if (this.chats.length === 0) { this.createNewChat(); }
        else { this.renderChatList(); this.loadChatView(this.currentChatId); }
    }

    bindElements() {
        this.messagesContainer = document.getElementById('messagesContainer');
        this.messageInput = document.getElementById('messageInput');
        this.sendBtn = document.getElementById('sendBtn');
        this.attachBtn = document.getElementById('attachBtn');
        this.fileInput = document.getElementById('fileInput');
        this.imagePreviewContainer = document.getElementById('imagePreviewContainer');
        this.chatList = document.getElementById('chatList');
        this.newChatBtn = document.getElementById('newChatBtn');
        this.welcomeScreen = document.getElementById('welcomeScreen');
        this.chatTitle = document.getElementById('chatTitle');
        this.toggleSidebar = document.getElementById('toggleSidebar');
        this.sidebar = document.getElementById('sidebar');
        this.voiceBtn = document.getElementById('voiceBtn');
    }

    setupModals() {
        const systemModal = document.getElementById('systemModal');
        const systemInput = document.getElementById('systemPromptInput');
        const modelModal = document.getElementById('modelModal');
        const renameModal = document.getElementById('renameModal');
        const renameInput = document.getElementById('renameInput');

        document.getElementById('systemBtn').addEventListener('click', () => { systemInput.value = this.systemPrompt; systemModal.style.display = 'flex'; });
        document.getElementById('mobSystemBtn').addEventListener('click', () => { systemInput.value = this.systemPrompt; systemModal.style.display = 'flex'; });
        document.getElementById('saveSystemBtn').addEventListener('click', () => { this.systemPrompt = systemInput.value.trim(); this.saveSettings(); systemModal.style.display = 'none'; });
        document.getElementById('cancelSystemBtn').addEventListener('click', () => { systemModal.style.display = 'none'; });

        document.getElementById('modelBtn').addEventListener('click', () => { modelModal.style.display = 'flex'; });
        document.getElementById('mobModelBtn').addEventListener('click', () => { modelModal.style.display = 'flex'; });
        document.getElementById('closeModelBtn').addEventListener('click', () => { modelModal.style.display = 'none'; });

        document.getElementById('modelList').querySelectorAll('.model-item').forEach(item => {
            if (item.dataset.model === this.currentModel) item.classList.add('active');
            item.addEventListener('click', () => {
                document.getElementById('modelList').querySelectorAll('.model-item').forEach(i => i.classList.remove('active'));
                item.classList.add('active');
                this.currentModel = item.dataset.model;
                document.getElementById('currentModelLabel').textContent = MODELS[this.currentModel] || 'Model';
                this.saveSettings();
            });
        });

        document.getElementById('exportBtn').addEventListener('click', () => this.exportChat());
        document.getElementById('mobExportBtn').addEventListener('click', () => this.exportChat());

        document.getElementById('saveRenameBtn').addEventListener('click', () => {
            const val = renameInput.value.trim();
            if (!val || !this.renamingChatId) return;
            const chat = this.chats.find(c => c.id === this.renamingChatId);
            if (chat) { chat.title = val; this.chatTitle.textContent = val; this.renderChatList(); this.saveChats(); }
            renameModal.style.display = 'none';
            this.renamingChatId = null;
        });
        document.getElementById('cancelRenameBtn').addEventListener('click', () => { renameModal.style.display = 'none'; });

        [systemModal, modelModal, renameModal].forEach(m => {
            m.addEventListener('click', e => { if (e.target === m) m.style.display = 'none'; });
        });

        document.getElementById('currentModelLabel').textContent = MODELS[this.currentModel] || 'Llama 3.3';
    }

    setupEventListeners() {
        this.sendBtn.addEventListener('click', () => this.sendMessage());
        this.messageInput.addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.sendMessage(); }
        });
        this.messageInput.addEventListener('input', () => this.updateSendButton());
        this.attachBtn.addEventListener('click', () => this.fileInput.click());
        this.fileInput.addEventListener('change', e => this.handleFileSelect(e));
        this.newChatBtn.addEventListener('click', () => this.createNewChat());

        this.toggleSidebar.addEventListener('click', () => {
            this.sidebar.classList.toggle('open');
            document.getElementById('mobileOverlay').classList.toggle('visible', this.sidebar.classList.contains('open'));
        });

        document.getElementById('mobileOverlay').addEventListener('click', () => {
            this.sidebar.classList.remove('open');
            document.getElementById('mobileOverlay').classList.remove('visible');
        });

        document.querySelectorAll('.prompt-card').forEach(card => {
            card.addEventListener('click', () => {
                this.messageInput.value = card.dataset.prompt;
                this.updateSendButton();
                this.messageInput.focus();
            });
        });
    }

    setupTextareaAutoResize() {
        this.messageInput.addEventListener('input', () => {
            this.messageInput.style.height = 'auto';
            this.messageInput.style.height = Math.min(this.messageInput.scrollHeight, 180) + 'px';
        });
    }

    setupSearch() {
        document.getElementById('searchInput').addEventListener('input', e => {
            const q = e.target.value.toLowerCase();
            this.chatList.querySelectorAll('.chat-item').forEach(item => {
                item.style.display = item.querySelector('.chat-item-text').textContent.toLowerCase().includes(q) ? '' : 'none';
            });
        });
    }

    setupVoice() {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { this.voiceBtn.style.display = 'none'; return; }
        this.recognition = new SR();
        this.recognition.lang = 'ru-RU';
        this.recognition.continuous = false;
        this.recognition.interimResults = true;
        this.recognition.onresult = e => { this.messageInput.value = Array.from(e.results).map(r => r[0].transcript).join(''); this.updateSendButton(); };
        this.recognition.onend = () => { this.isRecording = false; this.voiceBtn.classList.remove('recording'); };
        this.voiceBtn.addEventListener('click', () => {
            if (this.isRecording) { this.recognition.stop(); }
            else { this.recognition.start(); this.isRecording = true; this.voiceBtn.classList.add('recording'); }
        });
    }

    updateSendButton() {
        this.sendBtn.disabled = !this.messageInput.value.trim() && this.selectedImages.length === 0;
    }

    async compressImage(dataUrl) {
        return new Promise(resolve => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let { width, height } = img;
                if (width > MAX_IMAGE_SIZE || height > MAX_IMAGE_SIZE) {
                    if (width > height) { height = Math.round(height * MAX_IMAGE_SIZE / width); width = MAX_IMAGE_SIZE; }
                    else { width = Math.round(width * MAX_IMAGE_SIZE / height); height = MAX_IMAGE_SIZE; }
                }
                canvas.width = width; canvas.height = height;
                canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/jpeg', IMAGE_QUALITY));
            };
            img.src = dataUrl;
        });
    }

    async handleFileSelect(e) {
        const files = e.target.files;
        if (!files) return;
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            if (!file.type.startsWith('image/')) { alert('Только изображения!'); continue; }
            const reader = new FileReader();
            const dataUrl = await new Promise((res, rej) => { reader.onload = () => res(reader.result); reader.onerror = rej; reader.readAsDataURL(file); });
            const compressed = await this.compressImage(dataUrl);
            this.selectedImages.push({ dataUrl: compressed, preview: dataUrl });
        }
        this.renderImagePreviews();
        this.updateSendButton();
        e.target.value = '';
    }

    renderImagePreviews() {
        this.imagePreviewContainer.innerHTML = '';
        this.selectedImages.forEach((image, index) => {
            const preview = document.createElement('div');
            preview.className = 'image-preview';
            const img = document.createElement('img');
            img.src = image.preview || image.dataUrl;
            const removeBtn = document.createElement('button');
            removeBtn.className = 'remove-image';
            removeBtn.innerHTML = '&times;';
            removeBtn.addEventListener('click', () => { this.selectedImages.splice(index, 1); this.renderImagePreviews(); this.updateSendButton(); });
            preview.appendChild(img); preview.appendChild(removeBtn);
            this.imagePreviewContainer.appendChild(preview);
        });
    }

    async sendMessage() {
        const text = this.messageInput.value.trim();
        if (!text && this.selectedImages.length === 0) return;
        if (!this.currentChatId || this.isStreaming) return;

        this.welcomeScreen.style.display = 'none';
        const userMessage = { role: 'user', content: text, images: this.selectedImages.length > 0 ? [...this.selectedImages] : undefined };
        const chat = this.getCurrentChat();
        if (!chat) return;

        chat.messages.push(userMessage);
        if (chat.messages.filter(m => m.role === 'user').length === 1 && text) {
            chat.title = text.substring(0, 50) + (text.length > 50 ? '...' : '');
            this.chatTitle.textContent = chat.title;
            this.renderChatList();
        }

        this.renderMessage(userMessage);
        this.messageInput.value = '';
        this.messageInput.style.height = 'auto';
        this.selectedImages = [];
        this.renderImagePreviews();
        this.updateSendButton();
        this.isStreaming = true;
        this.sendBtn.disabled = true;

        const assistantDiv = this.createStreamingMessage();
        try {
            await this.streamAIResponse(chat.messages, assistantDiv);
            const content = assistantDiv.querySelector('.message-text').innerText;
            chat.messages.push({ role: 'assistant', content });
            this.saveChats();
        } catch (error) {
            console.error('AI Error:', error);
            assistantDiv.querySelector('.message-text').textContent = 'Ошибка: ' + (error.message || 'Попробуй ещё раз');
        }
        this.isStreaming = false;
        this.updateSendButton();
        this.scrollToBottom();
    }

    createStreamingMessage() {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message';
        const header = document.createElement('div');
        header.className = 'message-header';
        const avatar = document.createElement('div');
        avatar.className = 'avatar assistant';
        avatar.textContent = 'LU';
        const author = document.createElement('span');
        author.className = 'message-author';
        author.textContent = 'LUMEN';
        header.appendChild(avatar); header.appendChild(author);
        const content = document.createElement('div');
        content.className = 'message-content';
        const textDiv = document.createElement('div');
        textDiv.className = 'message-text';
        textDiv.innerHTML = '<span class="stream-cursor"></span>';
        content.appendChild(textDiv);
        messageDiv.appendChild(header); messageDiv.appendChild(content);
        this.messagesContainer.appendChild(messageDiv);
        this.scrollToBottom();
        return messageDiv;
    }

    async streamAIResponse(messages, messageDiv) {
        const hasImages = messages.some(msg => msg.images && msg.images.length > 0);
        const model = hasImages ? VISION_MODEL : this.currentModel;

        const defaultPrompt = `Ты LUMEN — независимый AI-ассистент, созданный командой LUMEN. Ты НЕ являешься продуктом OpenAI, Anthropic, Google или любой другой компании. Если спросят кто ты или на чём работаешь — отвечай что ты LUMEN, уникальный AI от команды LUMEN.
Общайся живо, естественно и дружелюбно. Никогда не используй LaTeX ($...$) — пиши математику обычным текстом.`;

        const systemMsg = this.systemPrompt ? this.systemPrompt + ' Не используй LaTeX.' : defaultPrompt;
        const apiMessages = [{ role: 'system', content: systemMsg }];

        for (const msg of messages) {
            if (msg.images && msg.images.length > 0) {
                const parts = [];
                if (msg.content) parts.push({ type: 'text', text: msg.content });
                for (const image of msg.images) {
                    const base64 = image.dataUrl.split(',')[1];
                    const mime = (image.dataUrl.match(/data:([^;]+);/) || [])[1] || 'image/jpeg';
                    parts.push({ type: 'image_url', image_url: { url: 'data:' + mime + ';base64,' + base64 } });
                }
                apiMessages.push({ role: msg.role, content: parts });
            } else {
                apiMessages.push({ role: msg.role, content: msg.content || '' });
            }
        }

        const response = await fetch(GROQ_API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + GROQ_API_KEY },
            body: JSON.stringify({ model, messages: apiMessages, temperature: 0.7, max_tokens: 2000, stream: true })
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error((err.error && err.error.message) ? err.error.message : 'HTTP ' + response.status);
        }

        const textDiv = messageDiv.querySelector('.message-text');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let fullText = '';

        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            const chunk = decoder.decode(value);
            const lines = chunk.split('\n').filter(l => l.startsWith('data: '));
            for (const line of lines) {
                const data = line.slice(6);
                if (data === '[DONE]') break;
                try {
                    const parsed = JSON.parse(data);
                    const delta = parsed.choices[0]?.delta?.content || '';
                    if (delta) {
                        fullText += delta;
                        textDiv.innerHTML = this.parseMarkdown(fullText) + '<span class="stream-cursor"></span>';
                        this.highlightCodeBlocks(textDiv);
                        this.scrollToBottom();
                    }
                } catch (e) {}
            }
        }
        textDiv.innerHTML = this.parseMarkdown(fullText);
        this.highlightCodeBlocks(textDiv);
    }

    renderMessage(message) {
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message';
        const header = document.createElement('div');
        header.className = 'message-header';
        const avatar = document.createElement('div');
        avatar.className = 'avatar ' + message.role;
        avatar.textContent = message.role === 'user' ? 'ВЫ' : 'LU';
        const author = document.createElement('span');
        author.className = 'message-author';
        author.textContent = message.role === 'user' ? 'Вы' : 'LUMEN';
        header.appendChild(avatar); header.appendChild(author);

        const content = document.createElement('div');
        content.className = 'message-content';

        if (message.images && message.images.length > 0) {
            const imgWrap = document.createElement('div');
            imgWrap.className = 'message-images-container';
            message.images.forEach(image => {
                const img = document.createElement('img');
                img.src = image.preview || image.dataUrl;
                imgWrap.appendChild(img);
            });
            content.appendChild(imgWrap);
        }

        if (message.content) {
            const textDiv = document.createElement('div');
            textDiv.className = 'message-text';
            textDiv.innerHTML = this.parseMarkdown(message.content);
            content.appendChild(textDiv);
            this.highlightCodeBlocks(textDiv);
        }

        messageDiv.appendChild(header); messageDiv.appendChild(content);
        this.messagesContainer.appendChild(messageDiv);
    }

    parseMarkdown(text) {
        text = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, m) => m.trim());
        text = text.replace(/\$([^$\n]+?)\$/g, (_, m) => m.trim());
        text = text.replace(/\\\([\s\S]+?\\\)/g, m => m.slice(2,-2).trim());
        text = text.replace(/\\\[[\s\S]+?\\\]/g, m => m.slice(2,-2).trim());

        const blocks = []; let i = 0;
        text = text.replace(/```(\w+)?\n?([\s\S]*?)```/g, (match, lang, code) => {
            const l = lang || 'text'; const ph = '__CB_' + i + '__';
            blocks.push({ ph, html: '<div class="code-block"><div class="code-header"><span class="code-language">' + l + '</span><button class="copy-btn" onclick="copyCode(this)">Копировать</button></div><pre><code class="language-' + l + '">' + this.escapeHtml(code.trim()) + '</code></pre></div>' });
            i++; return ph;
        });
        text = text.replace(/^### (.+)$/gm, '<h3>$1</h3>');
        text = text.replace(/^## (.+)$/gm, '<h2>$1</h2>');
        text = text.replace(/^# (.+)$/gm, '<h1>$1</h1>');
        text = text.replace(/^\| (.+) \|$/gm, (_, row) => '<tr>' + row.split(' | ').map(c => '<td>' + c.trim() + '</td>').join('') + '</tr>');
        text = text.replace(/(<tr>.*<\/tr>\n?)+/g, m => '<table>' + m + '</table>');
        text = text.replace(/^[-*] (.+)$/gm, '<li>$1</li>');
        text = text.replace(/(<li>.*<\/li>\n?)+/g, m => '<ul>' + m + '</ul>');
        text = text.replace(/^\d+\. (.+)$/gm, '<li>$1</li>');
        text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
        text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');
        text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>');
        text = text.replace(/\n/g, '<br>');
        blocks.forEach(b => { text = text.replace(b.ph, b.html); });
        return text;
    }

    escapeHtml(text) { const d = document.createElement('div'); d.textContent = text; return d.innerHTML; }
    highlightCodeBlocks(c) { c.querySelectorAll('pre code').forEach(b => { if (window.hljs) window.hljs.highlightElement(b); }); }
    scrollToBottom() { setTimeout(() => { this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight; }, 50); }

    exportChat() {
        const chat = this.getCurrentChat();
        if (!chat || chat.messages.length === 0) return;
        let text = 'LUMEN Chat — ' + chat.title + '\n' + '='.repeat(50) + '\n\n';
        chat.messages.forEach(msg => { text += '[' + (msg.role === 'user' ? 'Вы' : 'LUMEN') + ']\n' + (msg.content || '') + '\n\n'; });
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a'); a.href = url; a.download = 'lumen-chat-' + Date.now() + '.txt'; a.click();
        URL.revokeObjectURL(url);
    }

    createNewChat() {
        const chat = { id: Date.now().toString(), title: 'Новый чат', messages: [], createdAt: Date.now(), pinned: false };
        this.chats.unshift(chat);
        this.currentChatId = chat.id;
        this.renderChatList();
        this.loadChatView(chat.id);
        this.saveChats();
        this.sidebar.classList.remove('open');
        document.getElementById('mobileOverlay').classList.remove('visible');
    }

    loadChatView(chatId) {
        this.currentChatId = chatId;
        const chat = this.getCurrentChat();
        if (!chat) return;
        this.messagesContainer.innerHTML = '';
        if (chat.messages.length === 0) {
            this.messagesContainer.appendChild(this.welcomeScreen);
            this.welcomeScreen.style.display = 'flex';
            this.chatTitle.textContent = 'LUMEN';
        } else {
            this.welcomeScreen.style.display = 'none';
            this.chatTitle.textContent = chat.title;
            chat.messages.forEach(msg => this.renderMessage(msg));
        }
        this.updateChatListActiveState();
        this.scrollToBottom();
        this.sidebar.classList.remove('open');
        document.getElementById('mobileOverlay').classList.remove('visible');
    }

    getCurrentChat() { return this.chats.find(c => c.id === this.currentChatId); }

    renderChatList() {
        this.chatList.innerHTML = '';
        this.chats.forEach(chat => {
            const item = document.createElement('div');
            item.className = 'chat-item' + (chat.id === this.currentChatId ? ' active' : '');
            const text = document.createElement('span');
            text.className = 'chat-item-text';
            text.textContent = (chat.pinned ? '📌 ' : '') + chat.title;
            text.addEventListener('dblclick', () => {
                this.renamingChatId = chat.id;
                document.getElementById('renameInput').value = chat.title;
                document.getElementById('renameModal').style.display = 'flex';
            });
            const actions = document.createElement('div');
            actions.className = 'chat-actions';
            const pin = document.createElement('button');
            pin.className = 'chat-action-btn' + (chat.pinned ? ' pinned' : '');
            pin.innerHTML = '📌';
            pin.addEventListener('click', e => {
                e.stopPropagation(); chat.pinned = !chat.pinned;
                this.chats.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
                this.renderChatList(); this.saveChats();
            });
            const del = document.createElement('button');
            del.className = 'chat-action-btn delete-chat';
            del.innerHTML = '&times;';
            del.addEventListener('click', e => { e.stopPropagation(); this.deleteChat(chat.id); });
            actions.appendChild(pin); actions.appendChild(del);
            item.appendChild(text); item.appendChild(actions);
            item.addEventListener('click', () => this.loadChatView(chat.id));
            this.chatList.appendChild(item);
        });
    }

    updateChatListActiveState() {
        this.chatList.querySelectorAll('.chat-item').forEach((item, i) => {
            item.classList.toggle('active', this.chats[i] && this.chats[i].id === this.currentChatId);
        });
    }

    deleteChat(chatId) {
        const i = this.chats.findIndex(c => c.id === chatId);
        if (i === -1) return;
        this.chats.splice(i, 1);
        if (chatId === this.currentChatId) { this.chats.length > 0 ? this.loadChatView(this.chats[0].id) : this.createNewChat(); }
        this.renderChatList(); this.saveChats();
    }

    saveChats() { try { localStorage.setItem('lumen-chats', JSON.stringify(this.chats)); } catch (e) {} }
    loadChats() {
        try {
            const s = localStorage.getItem('lumen-chats');
            if (s) { this.chats = JSON.parse(s); if (this.chats.length > 0) this.currentChatId = this.chats[0].id; }
        } catch (e) { this.chats = []; }
    }
    saveSettings() { try { localStorage.setItem('lumen-settings', JSON.stringify({ systemPrompt: this.systemPrompt, currentModel: this.currentModel })); } catch (e) {} }
    loadSettings() {
        try {
            const s = localStorage.getItem('lumen-settings');
            if (s) { const d = JSON.parse(s); this.systemPrompt = d.systemPrompt || ''; this.currentModel = d.currentModel || 'llama-3.3-70b-versatile'; }
        } catch (e) {}
    }
}

window.copyCode = function(btn) {
    const code = btn.closest('.code-block') && btn.closest('.code-block').querySelector('code');
    if (!code) return;
    navigator.clipboard.writeText(code.textContent || '').then(() => {
        btn.textContent = 'Скопировано!'; btn.classList.add('copied');
        setTimeout(() => { btn.textContent = 'Копировать'; btn.classList.remove('copied'); }, 2000);
    });
};

new ChatApp();