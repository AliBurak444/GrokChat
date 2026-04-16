/**
 * GrokChat - Main Application Logic
 */

// API url is now routed through Vercel Serverless Function to hide the API Key
const API_URL = "/api/chat";
const MODEL_NAME = "grok-2-latest"; // Using the latest Grok model name

// Configure Marked.js for Markdown with syntax highlighting
marked.setOptions({
    breaks: true,
    highlight: function(code, lang) {
        if (lang && hljs.getLanguage(lang)) {
            try {
                return hljs.highlight(code, { language: lang }).value;
            } catch (err) {}
        }
        try {
            return hljs.highlightAuto(code).value;
        } catch (err) {}
        return code; // use external default escaping
    }
});

// DOM Elements
const messageInput = document.getElementById('message-input');
const sendBtn = document.getElementById('send-btn');
const chatForm = document.getElementById('chat-form');
const messagesContainer = document.getElementById('messages-container');
const welcomeScreen = document.getElementById('welcome-screen');
const chatHistoryList = document.getElementById('chat-history-list');
const newChatBtn = document.getElementById('new-chat-btn');
const themeToggle = document.getElementById('theme-toggle');
const promptBtns = document.querySelectorAll('.prompt-btn');
const mobileMenuBtn = document.getElementById('mobile-menu-btn');
const sidebar = document.getElementById('sidebar');

// Application State
let currentChatHistory = []; // Tracks current context for API
let savedSessions = JSON.parse(localStorage.getItem('grok_sessions')) || [];
let currentSessionId = Date.now().toString();

// Initialize App
function init() {
    // Determine Theme from preferences or localStorage
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
        document.documentElement.setAttribute('data-theme', savedTheme);
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
        document.documentElement.setAttribute('data-theme', 'light');
    }

    // Attach Event Listeners
    chatForm.addEventListener('submit', handleSend);
    messageInput.addEventListener('input', handleInput);
    messageInput.addEventListener('keydown', handleKeydown);
    themeToggle.addEventListener('click', toggleTheme);
    newChatBtn.addEventListener('click', startNewChat);
    mobileMenuBtn.addEventListener('click', toggleMobileMenu);

    // Initial prompt buttons
    promptBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            messageInput.value = btn.textContent;
            handleInput(); // triggers resize and button enablement
            handleSend(new Event('submit'));
        });
    });

    renderSidebar();

    // Close sidebar on mobile when clicking outside
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768 && sidebar.classList.contains('open')) {
            if (!sidebar.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
                sidebar.classList.remove('open');
            }
        }
    });
}

function handleInput() {
    // Auto-resize textarea bounds
    messageInput.style.height = 'auto';
    const newHeight = Math.min(messageInput.scrollHeight, 200);
    messageInput.style.height = newHeight + 'px';
    
    // Toggle send button state based on content
    const hasText = messageInput.value.trim() !== '';
    sendBtn.disabled = !hasText;
    
    // Update button color transition via CSS if disabled/enabled
}

function handleKeydown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault(); // Prevent newline insertion
        if (!sendBtn.disabled) {
            handleSend(new Event('submit'));
        }
    }
}

async function handleSend(e) {
    e.preventDefault();
    const content = messageInput.value.trim();
    if (!content) return;

    // Hide welcome screen if this is the first message
    if (currentChatHistory.length === 0) {
        welcomeScreen.style.display = 'none';
        saveSessionToSidebar(content);
    }

    // 1. Add user message to UI and Context
    addMessageToUI('user', content);
    currentChatHistory.push({ role: 'user', content: content });
    
    // 2. Reset Input Element
    messageInput.value = '';
    messageInput.style.height = 'auto';
    sendBtn.disabled = true;

    // 3. Render Loading Indicator
    const loaderId = addLoadingIndicator();

    try {
        // Prepare payload according to xAI documentation
        const payload = {
            model: MODEL_NAME,
            messages: [
                { 
                    role: "system", 
                    content: "You are Grok, an AI assistant created by xAI. You are helpful, intelligent, beautifully concise, and occasionally humorous. You natively assist in coding too. You always format complex answers, step-by-steps and code snippets in Markdown." 
                },
                ...currentChatHistory
            ],
            stream: false
        };

        // 4. API Request
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const data = await response.json();
        removeElement(loaderId); // Remove typying indicator

        if (response.ok) {
            // Successfully got reply
            const aiContent = data.choices[0].message.content;
            addMessageToUI('ai', aiContent);
            currentChatHistory.push({ role: 'assistant', content: aiContent });
        } else {
            // Error response from API (e.g. invalid key)
            console.error("API Response Error:", data);
            const errorMessage = `**API Hatası/Error:**\n\`\`\`json\n${JSON.stringify(data.error, null, 2)}\n\`\`\`\n*Lütfen kod dosyasındaki \`GROK_API_KEY\` değerini geçerli xAI anahtarınız ile güncelleyin.*`;
            addMessageToUI('ai', errorMessage);
        }
    } catch (error) {
        // Network or fetch constraints
        removeElement(loaderId);
        addMessageToUI('ai', `**Bağlantı Hatası:** ${error.message}. Lütfen internet bağlantınızı ve API uç noktasını (Endpoint) kontrol edin.`);
    }
}

// Render message to screen
function addMessageToUI(sender, text) {
    const wrapper = document.createElement('div');
    wrapper.className = `message-wrapper ${sender}`;
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.textContent = sender === 'user' ? 'U' : 'G';

    const textDiv = document.createElement('div');
    textDiv.className = 'message-text';
    
    // Process content (Markdown vs Plain text)
    if (sender === 'ai') {
        textDiv.innerHTML = marked.parse(text);
    } else {
        // simple text replacement to preserve newlines in user messages
        textDiv.innerHTML = text.replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\\n/g, "<br>");
    }

    contentDiv.appendChild(avatar);
    contentDiv.appendChild(textDiv);
    wrapper.appendChild(contentDiv);

    messagesContainer.appendChild(wrapper);
    scrollToBottom();
}

function addLoadingIndicator() {
    const id = 'loader-' + Date.now();
    const wrapper = document.createElement('div');
    wrapper.id = id;
    wrapper.className = `message-wrapper ai`;
    
    wrapper.innerHTML = `
        <div class="message-content">
            <div class="avatar">G</div>
            <div class="message-text">
                <div class="typing-indicator">
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                    <div class="typing-dot"></div>
                </div>
            </div>
        </div>
    `;
    messagesContainer.appendChild(wrapper);
    scrollToBottom();
    return id;
}

function removeElement(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}

function scrollToBottom() {
    messagesContainer.scrollTo({
        top: messagesContainer.scrollHeight,
        behavior: 'smooth'
    });
}

function toggleTheme() {
    const html = document.documentElement;
    const currentTheme = html.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
}

function startNewChat() {
    currentChatHistory = [];
    currentSessionId = Date.now().toString();
    
    // Remove all message wrappers
    const messages = messagesContainer.querySelectorAll('.message-wrapper');
    messages.forEach(msg => msg.remove());
    
    // Show welcome screen again
    welcomeScreen.style.display = 'flex';
    
    // Reset active states in sidebar
    document.querySelectorAll('.history-item').forEach(item => item.classList.remove('active'));
    
    // Auto-close sidebar on mobile after clicking
    if (window.innerWidth <= 768) {
        sidebar.classList.remove('open');
    }
}

function saveSessionToSidebar(title) {
    // Make Title simple and short
    const shortTitle = title.length > 25 ? title.substring(0, 25) + '...' : title;
    
    // Prepend new session
    savedSessions.unshift({ id: currentSessionId, title: shortTitle });
    
    // Deduplicate (just in case)
    savedSessions = savedSessions.filter((session, index, self) =>
        index === self.findIndex((t) => (t.id === session.id))
    );

    localStorage.setItem('grok_sessions', JSON.stringify(savedSessions));
    renderSidebar();
}

function renderSidebar() {
    chatHistoryList.innerHTML = '';
    
    if (savedSessions.length === 0) {
        const emptyText = document.createElement('div');
        emptyText.style.padding = "12px";
        emptyText.style.color = "var(--text-secondary)";
        emptyText.style.fontSize = "0.85rem";
        emptyText.style.textAlign = "center";
        emptyText.textContent = "Geçmiş sohbet bulunmuyor.";
        chatHistoryList.appendChild(emptyText);
        return;
    }

    savedSessions.forEach(session => {
        const item = document.createElement('div');
        item.className = 'history-item';
        
        // Highlight active session
        if (session.id === currentSessionId && currentChatHistory.length > 0) {
            item.classList.add('active');
        }
        
        item.textContent = session.title;
        
        item.addEventListener('click', () => {
            alert("Bu sadece bir prototiptir. Gerçek uygulamada eski sohbet verisi (mesajlar) localStorage veya veritabanından çekilerek buraya yüklenebilir.");
            
            // For mobile
            if (window.innerWidth <= 768) {
                sidebar.classList.remove('open');
            }
        });
        
        chatHistoryList.appendChild(item);
    });
}

function toggleMobileMenu() {
    sidebar.classList.toggle('open');
}

// Start application
init();
