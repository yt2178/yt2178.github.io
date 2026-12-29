// ============================================================
// admin.js - ניהול חדשות דרך GitHub API
// ============================================================

import {
    REPO_OWNER, REPO_NAME, JSON_FILE_PATH, HISTORY_JSON_PATH,
    SUB_ADMIN_TOKEN_SENTINEL,
    MESSAGES_SHEET_URL, APPS_SCRIPT_URL, getAppsScriptAuth, setAppsScriptSessionToken,
    GITHUB_TOKEN, updateGithubAuth,
    isSubAdminMode, hasAdminPermission, getSubAdminSession, setSubAdminSession,
    clearSubAdminSession, hashPasswordSha256, syncServerGithubToken, githubApiFetch,
    showStatus, hideStatus, encodeToBase64, decodeBase64ToUtf8, parseCSV,
    initGoogleLogin, logEvent,
    sendPushNotification,
    uploadFileToDrive, makeFilePublic, verifyGitHubToken
} from './admin-core.js';
import { putWithShaRetry } from './admin-core.js';

import { loadAndRenderGallery, initGalleryAdminEvents } from './admin-gallery.js';
import { loadAndRenderTasks } from './admin-tasks.js';
import { loadSiteConfig, saveAllSiteSettings, pingIndexNow } from './admin-site-editor.js';
import { loadOneSignalStats, loadSearchConsoleStats, loadBingStats, refreshAllAnalytics } from './admin-analytics.js';
import { renderAboutSection, maybeShowWhatsNewModal, initWhatsNewModalEvents } from './admin-about.js?v=3';

const GITHUB_TOKEN_KEY = 'admin_github_token';
const GITHUB_USERNAME_KEY = 'admin_github_username';

// Theme & Drafts keys
const DRAFT_KEY = 'news_draft_v1';
const THEME_KEY = 'admin_theme';

export let easyMDE;
let isForcedPasswordChange = false;

// Theme functions
function applyTheme(theme) {
    try {
        if (theme === 'dark') document.body.classList.add('dark-theme');
        else document.body.classList.remove('dark-theme');
        const btn = document.getElementById('theme-toggle-btn');
        if (btn) btn.textContent = theme === 'dark' ? '☀️ מצב בהיר' : '🌙 מצב כהה';
        const mobileBtn = document.getElementById('theme-toggle-btn-mobile');
        if (mobileBtn) mobileBtn.textContent = theme === 'dark' ? '☀️ מצב בהיר' : '🌙 מצב כהה';
        localStorage.setItem(THEME_KEY, theme);
    } catch {
        // ignore localStorage issues
    }
}

function toggleTheme() {
    const current = localStorage.getItem(THEME_KEY) || 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
}

// Draft functions
function saveNewsDraft(showFeedback = false) {
    try {
        const title = document.getElementById('news-title').value || '';
        const date = document.getElementById('news-date').value || '';
        const body = easyMDE ? easyMDE.value() : document.getElementById('news-body').value || '';
        const draft = { title, date, body, savedAt: new Date().toISOString() };
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
        // Only show toast if manual button click (not autosave)
        if (showFeedback) {
            showToast('✅ טיוטה נשמרה בהצלחה', 1500, 'success');
        }
        checkDraftStatus();
    } catch (e) {
        if (showFeedback) showToast('❌ שגיאה בשמירה', 1500, 'error');
    }
}

function checkDraftStatus() {
    try {
        const raw = localStorage.getItem(DRAFT_KEY);
        const banner = document.getElementById('draft-banner');
        if (banner) {
            banner.style.display = raw ? 'flex' : 'none';
        }
    } catch (error) {
        console.error('Error checking draft status:', error);
    }
}

function loadNewsDraft(showFeedback = true) {
    try {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (!raw) {
            if (showFeedback) showToast('⚠️ אין טיוטה שמורה', 1500);
            return;
        }
        const draft = JSON.parse(raw);
        if (draft.title) document.getElementById('news-title').value = draft.title;
        if (draft.date) document.getElementById('news-date').value = draft.date;
        if (easyMDE && typeof easyMDE.value === 'function') easyMDE.value(draft.body || '');
        else document.getElementById('news-body').value = draft.body || '';
        if (showFeedback) showToast('✅ טיוטה הוטענה', 1500, 'success');
        checkDraftStatus();
    } catch (e) {
        if (showFeedback) showToast('❌ שגיאה בטעינה', 1500, 'error');
    }
}

function clearNewsDraft() {
    try {
        localStorage.removeItem(DRAFT_KEY);
        showToast('✅ טיוטה נמחקה', 1500, 'success');
        checkDraftStatus();

        // Reset form completely if clearing draft
        document.getElementById('news-title').value = '';
        document.getElementById('news-date').value = new Date().toISOString().split('T')[0];
        if (easyMDE && typeof easyMDE.value === 'function') easyMDE.value('');
        else document.getElementById('news-body').value = '';

    } catch (e) {
        // ignore
    }
}

function debounce(fn, wait) {
    let t;
    return function (...args) {
        clearTimeout(t);
        t = setTimeout(() => fn.apply(this, args), wait);
    };
}

// Toast notification (non-blocking side notification)
function showToast(message, duration = 1500, type = 'success') {
    try {
        let container = document.getElementById('toast-container');
        if (!container) {
            // Create container if it doesn't exist
            container = document.createElement('div');
            container.id = 'toast-container';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('hide');
            setTimeout(() => {
                try { toast.remove(); } catch (e) { console.error("DEBUG: showToast error:", e); }
            }, 300);
        }, duration);
    } catch (e) {
        console.error("DEBUG: showToast error:", e);
    }
}

function initDraftAutosave() {
    try {
        const titleEl = document.getElementById('news-title');
        const dateEl = document.getElementById('news-date');
        if (titleEl) titleEl.addEventListener('input', debounce(saveNewsDraft, 1000));
        if (dateEl) dateEl.addEventListener('input', debounce(saveNewsDraft, 1000));
        if (easyMDE && easyMDE.codemirror) {
            easyMDE.codemirror.on('change', debounce(saveNewsDraft, 1000));
        } else {
            const bodyEl = document.getElementById('news-body');
            if (bodyEl) bodyEl.addEventListener('input', debounce(saveNewsDraft, 1000));
        }
    } catch (e) {
        // ignore
    }
}

function undoEditor() {
    try { if (easyMDE && easyMDE.codemirror) easyMDE.codemirror.undo(); } catch (e) { }
}
function redoEditor() {
    try { if (easyMDE && easyMDE.codemirror) easyMDE.codemirror.redo(); } catch (e) { }
}

// Set default news date to today
function setDefaultNewsDate() {
    try {
        const dateInput = document.getElementById('news-date');
        if (dateInput && !dateInput.value) {
            const today = new Date().toISOString().split('T')[0];
            dateInput.value = today;
        }
    } catch (e) {
        // ignore
    }
}

export let editingNewsSlug = null;
export let editingNewsSHA = null;

// [חדש] ניהול בחירה מרובה
let selectedNewsSlugs = [];

// אלמנטים DOM
const loginSection = document.getElementById('login-section');
const newsSection = document.getElementById('news-section');
const dashboardSection = document.getElementById('dashboard-section');
const gallerySection = document.getElementById('gallery-section');
const historySection = document.getElementById('history-section');
const messagesSection = document.getElementById('messages-section');
const tasksSection = document.getElementById('tasks-section');
const siteSection = document.getElementById('site-section');
const analyticsSection = document.getElementById('analytics-section');
const usersSection = document.getElementById('users-section');
const aboutSection = document.getElementById('about-section');
const loginForm = document.getElementById('login-form');
const addNewsForm = document.getElementById('add-news-form');
const loginMessage = document.getElementById('login-message');
const logoutBtn = document.getElementById('logout-btn');

// אלמנטים סטטוס
const closeStatusBtn = document.getElementById('close-status-btn');

function handleApiError(err) {
    let msg = "שגיאה לא צפויה";
    if (err.message.includes("404")) msg = "הקובץ לא נמצא ב-GitHub";
    if (err.message.includes("401")) msg = "טוקן לא בתוקף או חסר הרשאות";
    if (err.message.includes("403")) msg = "אין הרשאה לביצוע הפעולה (ייתכן שהטוקן מוגבל)";
    if (err.message.includes("sha")) msg = "שגיאת סנכרון: הקובץ עודכן על ידי מישהו אחר. נא לרענן.";
    if (err.message.includes("Token client")) msg = "שגיאה בחיבור לגוגל. נא לרענן ולנסות שוב.";

    showStatus(`שגיאה: ${msg} (${err.message})`, null, true);
}


function generateSlug(title, date) {
    // תמיכה מלאה באותיות עבריות ואנגליות ומספרים
    const filename_slug = (title || '').replace(/\s/g, '-').replace(/[^a-zA-Z0-9\u05D0-\u05EA-]/gi, '');
    return `${date}-${filename_slug}`;
}

// [חדש] פונקציה לניקוי תווים שאינם באנגלית, עברית, מספרים או מקפים
function cleanSlug(title) {
    // [חדש] פונקציית עזר לניקוי תווי slug
    return title.replace(/\s/g, '-').replace(/[^a-z0-9\u05D0-\u05EA-]/gi, '');
}

// פונקציה לבניית Slug סופי
function getFinalSlug(title, date) {
    const titleSlug = cleanSlug(title);
    return `${date}-${titleSlug}`;
}

const PERMISSION_MAP = [
    { perm: 'news', cardId: 'nav-news-btn', bnavId: 'bnav-news', sectionId: 'news-section', label: 'ניהול ידיעות' },
    { perm: 'gallery', cardId: 'nav-gallery-btn', bnavId: 'bnav-gallery', sectionId: 'gallery-section', label: 'ניהול גלריה' },
    { perm: 'messages', cardId: 'nav-messages-btn', bnavId: 'bnav-messages', sectionId: 'messages-section', label: 'הודעות מהאתר' },
    { perm: 'tasks', cardId: 'nav-tasks-btn', bnavId: 'bnav-tasks', sectionId: 'tasks-section', label: 'משימות מנהלים' },
    { perm: 'history', cardId: 'nav-history-btn', bnavId: null, sectionId: 'history-section', label: 'היסטוריית פעולות' },
    { perm: 'analytics', cardId: 'nav-analytics-btn', bnavId: null, sectionId: 'analytics-section', label: 'אנליטיקס וחיפוש' },
    { perm: 'site', cardId: 'nav-site-btn', bnavId: 'bnav-site', sectionId: 'site-section', label: 'הגדרות האתר' }
];

function applyPermissionsUI() {
    const subMode = isSubAdminMode();
    PERMISSION_MAP.forEach(({ perm, cardId, bnavId }) => {
        const allowed = hasAdminPermission(perm);
        const card = cardId ? document.getElementById(cardId) : null;
        if (card) card.style.display = allowed ? '' : 'none';
        const bnav = bnavId ? document.getElementById(bnavId) : null;
        if (bnav) bnav.style.display = allowed ? '' : 'none';
    });
    const usersBtn = document.getElementById('nav-users-btn');
    if (usersBtn) usersBtn.style.display = subMode ? 'none' : '';
}

// הצגת/הסתרת פאנל הניהול
function showAdminPanel() {
    if (GITHUB_TOKEN && sessionStorage.getItem(GITHUB_TOKEN_KEY)) {
        loginSection.style.display = 'none';
        dashboardSection.style.display = 'block';

        // הסתרת כל השאר
        [newsSection, gallerySection, historySection, messagesSection, siteSection, tasksSection, analyticsSection, usersSection, aboutSection].forEach(s => {
            if (s) s.style.display = 'none';
        });

        applyPermissionsUI();

        const lBtn = document.getElementById('logout-btn');
        if (lBtn) lBtn.style.display = 'inline-block';
        const mainTokenBtn = document.getElementById('main-admin-token-btn');
        if (mainTokenBtn) mainTokenBtn.style.display = 'none';
        const chgPwdBtn = document.getElementById('change-password-btn');
        if (chgPwdBtn) chgPwdBtn.style.display = isSubAdminMode() ? 'inline-block' : 'none';

        if (hasAdminPermission('news')) loadAndRenderNewsList();
        if (hasAdminPermission('gallery')) loadAndRenderGallery();
        if (hasAdminPermission('messages')) updateMessagesBadgeCount();

        if (isSubAdminMode() && getSubAdminSession()?.mustChangePassword) {
            openChangePasswordModal(true);
        } else {
            maybeShowWhatsNewModal();
        }

        // [חדש] עדכון תצוגת תפריט תחתון
        window.dispatchEvent(new Event('admin-login-success'));
    } else {
        [dashboardSection, newsSection, gallerySection, historySection, messagesSection, siteSection, tasksSection, analyticsSection, usersSection, aboutSection].forEach(s => {
            if (s) s.style.display = 'none';
        });
        loginSection.style.display = 'block';
        const lBtn = document.getElementById('logout-btn');
        if (lBtn) lBtn.style.display = 'none';
        const chgPwdBtn = document.getElementById('change-password-btn');
        if (chgPwdBtn) chgPwdBtn.style.display = 'none';
        const mainTokenBtn = document.getElementById('main-admin-token-btn');
        if (mainTokenBtn) mainTokenBtn.style.display = 'inline-block';

        // [חדש] עדכון תצוגת תפריט תחתון
    }
}

function logout() {
    if (confirm('האם אתה בטוח שברצונך לצאת?')) {
        clearSubAdminSession();
        setAppsScriptSessionToken(null);
        sessionStorage.removeItem(GITHUB_TOKEN_KEY);
        sessionStorage.removeItem(GITHUB_USERNAME_KEY);
        sessionStorage.removeItem('onesignal_rest_key');
        localStorage.removeItem(GITHUB_TOKEN_KEY);
        localStorage.removeItem(GITHUB_USERNAME_KEY);
        localStorage.removeItem('onesignal_rest_key');
        updateGithubAuth(null, null);
        showToast('התנתקת בהצלחה', 1500, 'success');
        showAdminPanel();
        
        // Reset login form
        if (document.getElementById('login-form')) {
            document.getElementById('login-form').reset();
            const customGroup = document.getElementById('custom-admin-name-group');
            if (customGroup) customGroup.style.display = 'none';
        }
        if (document.getElementById('sub-admin-login-form')) {
            document.getElementById('sub-admin-login-form').reset();
        }
    }
}

function navigateTo(sectionId) {
    if (sectionId === 'users-section' && isSubAdminMode()) {
        showToast('אין לך הרשאה לניהול משתמשים', 2000, 'error');
        return;
    }
    const permEntry = PERMISSION_MAP.find(p => p.sectionId === sectionId);
    if (permEntry && !hasAdminPermission(permEntry.perm)) {
        showToast('אין לך הרשאה לגשת לאזור זה', 2000, 'error');
        return;
    }

    const sections = [dashboardSection, newsSection, gallerySection, historySection, messagesSection, siteSection, tasksSection, analyticsSection, usersSection, aboutSection];
    sections.forEach(s => { if (s) s.style.display = 'none'; });
    const target = document.getElementById(sectionId);
    if (target) target.style.display = 'block';

    if (sectionId === 'dashboard-section' && hasAdminPermission('messages')) updateMessagesBadgeCount();
    if (sectionId === 'history-section') loadAndRenderHistory();
    if (sectionId === 'messages-section') loadAndRenderMessages();
    if (sectionId === 'tasks-section') loadAndRenderTasks();
    if (sectionId === 'users-section') loadAndRenderSubAdmins();
    if (sectionId === 'about-section') renderAboutSection();
    if (sectionId === 'news-section') {
        setDefaultNewsDate();
        initDraftAutosave();
        typeof checkDraftStatus === 'function' && checkDraftStatus();
    }
}

// יצירת פריט ידיעה בודד
function createNewsItemElement(item) {
    const slug = generateSlug(item.data.title, item.data.date);
    const newsDiv = document.createElement('div');
    newsDiv.className = 'news-item-admin';
    newsDiv.dataset.slug = slug;

    // [חדש] תיבת בחירה (Checkbox) למחיקה מרובה
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'news-item-checkbox';
    checkbox.dataset.slug = slug;
    checkbox.addEventListener('change', (e) => {
        if (e.target.checked) selectedNewsSlugs.push(slug);
        else selectedNewsSlugs = selectedNewsSlugs.filter(s => s !== slug);
        updateBulkActionsUI();
    });
    newsDiv.appendChild(checkbox);

    // ✅ Fix XSS: תוכן דינמי מנוקה דרך textContent
    const detailsDiv = document.createElement('div');
    detailsDiv.className = 'item-details';

    const titleH3 = document.createElement('h3');
    titleH3.textContent = item.data.title;  // Safe!

    const dateP = document.createElement('p');
    dateP.textContent = 'פורסם ב: ' + item.data.date;  // Safe!

    const iconI = document.createElement('i');
    iconI.className = 'fas fa-file-alt item-icon';

    detailsDiv.appendChild(iconI);
    const contentDiv = document.createElement('div');
    contentDiv.appendChild(titleH3);
    contentDiv.appendChild(dateP);
    detailsDiv.appendChild(contentDiv);
    newsDiv.appendChild(detailsDiv);

    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'item-actions';

    const editBtn = document.createElement('button');
    editBtn.className = 'edit-news-btn premium-btn small';
    editBtn.dataset.slug = slug;
    const editIcon = document.createElement('i');
    editIcon.className = 'fas fa-edit';
    editBtn.appendChild(editIcon);
    editBtn.appendChild(document.createTextNode(' ערוך'));
    editBtn.addEventListener('click', () => handleEditNews(slug));

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-news-btn premium-btn small danger';
    deleteBtn.dataset.slug = slug;
    const deleteIcon = document.createElement('i');
    deleteIcon.className = 'fas fa-trash-alt';
    deleteBtn.appendChild(deleteIcon);
    deleteBtn.appendChild(document.createTextNode(' מחק'));
    deleteBtn.addEventListener('click', () => handleDeleteNews(slug));

    actionsDiv.appendChild(editBtn);
    actionsDiv.appendChild(deleteBtn);
    newsDiv.appendChild(actionsDiv);

    return newsDiv;
}

// רינדור רשימת הידיעות
function renderNewsList(newsArray) {
    const container = document.getElementById('news-list-container');
    if (!container) return;

    container.replaceChildren();

    // [חדש] איפוס בחירה כשמרנדרים מחדש
    selectedNewsSlugs = [];
    updateBulkActionsUI();

    if (newsArray.length === 0) {
        container.replaceChildren();

        const emptyStateDiv = document.createElement('div');
        emptyStateDiv.className = 'empty-state';

        const icon = document.createElement('i');
        icon.className = 'fas fa-newspaper';

        const text = document.createElement('p');
        text.textContent = 'אין ידיעות להצגה. התחל בפרסום הידיעה הראשונה!';

        emptyStateDiv.appendChild(icon);
        emptyStateDiv.appendChild(text);

        container.appendChild(emptyStateDiv);
        return;
    }

    newsArray.forEach(item => {
        container.appendChild(createNewsItemElement(item));
    });
}

function updateBulkActionsUI() {
    const bar = document.getElementById('bulk-actions');
    const countSpan = document.getElementById('selected-count');
    if (!bar || !countSpan) return;

    if (selectedNewsSlugs.length > 0) {
        bar.style.display = 'flex';
        countSpan.textContent = `נבחרו ${selectedNewsSlugs.length} פריטים`;
    } else {
        bar.style.display = 'none';
    }
}

// מחיקת ידיעה
async function handleDeleteNews(slug) {
    if (!confirm('האם אתה בטוח שברצונך למחוק ידיעה זו? הפעולה אינה ניתנת לביטול.')) return;
    performDelete([slug]);
}

async function handleBulkDelete() {
    if (selectedNewsSlugs.length === 0) return;
    if (!confirm(`האם אתה בטוח שברצונך למחוק ${selectedNewsSlugs.length} ידיעות? הפעולה אינה ניתנת לביטול.`)) return;
    performDelete([...selectedNewsSlugs]);
}

async function performDelete(slugs) {
    showStatus(`מוחק ${slugs.length} פריטים...`, 50);
    const API_URL = "https://api.github.com/repos/" + REPO_OWNER + "/" + REPO_NAME + "/contents/" + JSON_FILE_PATH;

    try {
        const fileResponse = await githubApiFetch(API_URL, {
            headers: { 'Authorization': "token " + GITHUB_TOKEN },
            cache: 'no-store'
        });

        if (!fileResponse.ok) throw new Error('Failed to fetch JSON');

        const fileData = await fileResponse.json();

        const transformFn = (latestContent) => {
            const slugsSet = new Set(slugs);
            const updated = latestContent.filter(item => {
                const itemSlug = generateSlug(item.data.title, item.data.date);
                return !slugsSet.has(itemSlug);
            });
            return encodeToBase64(JSON.stringify(updated, null, 2));
        };

        const existing = JSON.parse(decodeBase64ToUtf8(fileData.content.replace(/\n/g, '')));
        const slugsSet = new Set(slugs);
        const initialUpdated = existing.filter(item => !slugsSet.has(generateSlug(item.data.title, item.data.date)));
        const initialContent = encodeToBase64(JSON.stringify(initialUpdated, null, 2));
        const updateResponse = await putWithShaRetry(API_URL, {
            message: `Delete ${slugs.length} news items`,
            content: initialContent,
            branch: 'main'
        }, GITHUB_TOKEN, fileData.sha, 3, transformFn);

        if (updateResponse && updateResponse.ok) {
            showStatus('הפעולה הושלמה בהצלחה!', 100);
            setTimeout(hideStatus, 1500);
            logEvent(`מחק ${slugs.length} ידיעות`, 'news');
            selectedNewsSlugs = [];
            updateBulkActionsUI();
            await loadAndRenderNewsList();
        } else {
            throw new Error('Delete failed on GitHub');
        }
    } catch (error) {
        handleApiError(error);
    }
}

async function loadAndRenderNewsList() {
    if (!GITHUB_TOKEN) return;

    const API_URL = "https://api.github.com/repos/" + REPO_OWNER + "/" + REPO_NAME + "/contents/" + JSON_FILE_PATH;

    try {
        const fileResponse = await githubApiFetch(API_URL, {
            headers: { 'Authorization': "token " + GITHUB_TOKEN },
            cache: 'no-store'
        });

        if (!fileResponse.ok) return;

        const fileData = await fileResponse.json();
        const existingContent = JSON.parse(decodeBase64ToUtf8(fileData.content.replace(/\n/g, '')));
        renderNewsList(existingContent);
    } catch (error) {
        showStatus('שגיאה בטעינת רשימת הידיעות', null, true);
    }
}

// [חדש] טעינה ורינדור של ההיסטוריה
async function loadAndRenderHistory() {
    const container = document.getElementById('history-list-container');
    if (!container) return;

    try {
        const API_URL = "https://api.github.com/repos/" + REPO_OWNER + "/" + REPO_NAME + "/contents/" + HISTORY_JSON_PATH;
        const response = await githubApiFetch(API_URL, {
            headers: { 'Authorization': "token " + GITHUB_TOKEN },
            cache: 'no-store'
        });

        if (!response.ok) throw new Error('Failed to load history');

        const fileData = await response.json();
        let history = JSON.parse(decodeBase64ToUtf8(fileData.content.replace(/\n/g, '')));

        // סינון היסטוריה למנהל משנה לפי ההרשאות שהוגדרו על ידי המנהל הראשי
        if (isSubAdminMode()) {
            const sess = getSubAdminSession();
            const allowedTypes = Array.isArray(sess?.historyPermissions) && sess.historyPermissions.length > 0
                ? sess.historyPermissions
                : (Array.isArray(sess?.permissions) ? sess.permissions : []);
            history = history.filter(log => allowedTypes.includes(log.type || 'general'));
        }

        container.replaceChildren();
        if (history.length === 0) {
            const emptyState = document.createElement('div');
            emptyState.className = 'empty-state';
            const emptyText = document.createElement('p');
            emptyText.textContent = 'אין פעולות מתועדות';
            emptyState.appendChild(emptyText);
            container.appendChild(emptyState);
            return;
        }

        history.forEach(log => {
            const div = document.createElement('div');
            div.className = 'history-item';

            const iconDiv = document.createElement('div');
            iconDiv.className = `history-icon ${log.type || 'general'}`;
            const iconI = document.createElement('i');
            iconI.className = `fas ${getIconForType(log.type)}`;
            iconDiv.appendChild(iconI);

            const timeDiv = document.createElement('div');
            timeDiv.className = 'history-time';
            timeDiv.textContent = log.timestamp;

            const userDiv = document.createElement('div');
            userDiv.className = 'history-user';
            userDiv.textContent = log.user;

            const actionDiv = document.createElement('div');
            actionDiv.className = 'history-action';
            actionDiv.textContent = log.action;

            div.appendChild(iconDiv);
            div.appendChild(timeDiv);
            div.appendChild(userDiv);
            div.appendChild(actionDiv);
            container.appendChild(div);
        });
    } catch (err) {
        const p = document.createElement('p');
        p.style.cssText = 'color:red; text-align:center;';
        p.textContent = 'שגיאה בטעינת היסטוריה: ' + err.message;
        container.replaceChildren();
        container.appendChild(p);
    }
}

function getIconForType(type) {
    switch (type) {
        case 'login': return 'fa-sign-in-alt';
        case 'news': return 'fa-newspaper';
        case 'gallery': return 'fa-images';
        default: return 'fa-info-circle';
    }
}

async function fetchDeletedMessages() {
    try {
        const delUrl = "https://api.github.com/repos/" + REPO_OWNER + "/" + REPO_NAME + "/contents/data/deleted_messages.json";
        const delRes = await githubApiFetch(delUrl, {
            headers: { 'Authorization': "token " + GITHUB_TOKEN }
        });
        if (delRes.ok) {
            const delData = await delRes.json();
            return JSON.parse(decodeBase64ToUtf8(delData.content.replace(/\n/g, '')));
        }
    } catch (e) {
        console.error('Error fetching deleted messages:', e);
    }
    return [];
}

const REPLY_FROM_EMAIL = 'beit.halevi.6@gmail.com';

async function fetchMessagesBundle() {
    const errors = [];

    if (APPS_SCRIPT_URL) {
        try {
            const response = await window.fetch(APPS_SCRIPT_URL, {
                method: 'POST',
                body: JSON.stringify({
                    action: "getMessages",
                    ...getAppsScriptAuth()
                })
            });
            if (response.ok) {
                const data = await response.json();
                if (data.success && Array.isArray(data.rows)) {
                    return {
                        rows: data.rows,
                        threads: (data.threads && typeof data.threads === 'object') ? data.threads : {},
                        gmailSync: Boolean(data.gmailSync),
                        gmailError: data.gmailError || ''
                    };
                }
                errors.push(`שרת Apps Script החזיר שגיאה: ${data.error || 'תגובה לא תקינה מהשרת'}`);
            } else {
                errors.push(`שרת Apps Script החזיר שגיאת HTTP ${response.status}`);
            }
        } catch (e) {
            console.warn("Apps Script messages fetch error:", e);
            errors.push(`חיבור ל-Apps Script נכשל: ${e.message}`);
        }
    } else {
        errors.push('לא הוגדרה כתובת APPS_SCRIPT_URL');
    }

    throw new Error(errors.join(' | ') || 'לא ניתן לטעון את גיליון ההודעות');
}

async function fetchMessagesFromSheet() {
    const bundle = await fetchMessagesBundle();
    return bundle.rows;
}

function renderMessageThreadItems(threadItems) {
    if (!Array.isArray(threadItems) || threadItems.length === 0) return null;

    const threadWrap = document.createElement('div');
    threadWrap.className = 'message-thread-container';

    const header = document.createElement('div');
    header.className = 'message-thread-header';
    const headerIcon = document.createElement('i');
    headerIcon.className = 'fas fa-comments';
    header.appendChild(headerIcon);
    header.appendChild(document.createTextNode(` תכתובת מייל (${threadItems.length})`));
    threadWrap.appendChild(header);

    threadItems.forEach((item) => {
        const isOutgoing = item.direction === 'outgoing';
        const itemDiv = document.createElement('div');
        itemDiv.className = `message-thread-item ${isOutgoing ? 'outgoing' : 'incoming'}`;

        const metaDiv = document.createElement('div');
        metaDiv.className = 'thread-item-meta';

        const badge = document.createElement('span');
        badge.className = `thread-badge ${isOutgoing ? 'outgoing' : 'incoming'}`;
        badge.textContent = isOutgoing ? 'נשלח מבית הלוי' : 'תגובה שהתקבלה מהפונה';

        const dateSpan = document.createElement('span');
        dateSpan.style.color = '#64748b';
        dateSpan.textContent = item.date || '';

        metaDiv.appendChild(badge);
        metaDiv.appendChild(dateSpan);

        const bodyDiv = document.createElement('div');
        bodyDiv.className = 'thread-item-body';
        if (item.htmlBody && typeof window !== 'undefined' && window.DOMPurify) {
            bodyDiv.innerHTML = window.DOMPurify.sanitize(item.htmlBody, {
                FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed']
            });
        } else {
            bodyDiv.style.whiteSpace = 'pre-line';
            bodyDiv.textContent = item.body || '';
        }

        itemDiv.appendChild(metaDiv);
        itemDiv.appendChild(bodyDiv);

        if (Array.isArray(item.attachments) && item.attachments.length > 0) {
            const attWrap = document.createElement('div');
            attWrap.className = 'thread-attachments';
            item.attachments.forEach((attName) => {
                const tag = document.createElement('span');
                tag.className = 'thread-attachment-tag';
                const clipIcon = document.createElement('i');
                clipIcon.className = 'fas fa-paperclip';
                tag.appendChild(clipIcon);
                tag.appendChild(document.createTextNode(` ${attName}`));
                attWrap.appendChild(tag);
            });
            itemDiv.appendChild(attWrap);
        }

        threadWrap.appendChild(itemDiv);
    });

    return threadWrap;
}

function createMessageCardElement(timestamp, name, email, body, messageId, threadItems = []) {
    const div = document.createElement('div');
    div.className = 'message-card';
    div.dataset.contactEmail = (email || '').trim().toLowerCase();

    // ✅ Fix XSS: בנה DOM elements בטוח במקום innerHTML
    const headerDiv = document.createElement('div');
    headerDiv.className = 'message-header';

    const infoDiv = document.createElement('div');
    infoDiv.className = 'message-info';
    const nameH4 = document.createElement('h4');
    nameH4.textContent = name;
    const emailP = document.createElement('p');
    emailP.textContent = email;
    infoDiv.appendChild(nameH4);
    infoDiv.appendChild(emailP);

    const dateDiv = document.createElement('div');
    dateDiv.className = 'message-date';
    dateDiv.textContent = timestamp;

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-msg-btn premium-btn small danger';
    deleteBtn.dataset.id = messageId;
    const deleteIcon = document.createElement('i');
    deleteIcon.className = 'fas fa-trash-alt';
    deleteBtn.appendChild(deleteIcon);
    deleteBtn.appendChild(document.createTextNode(' מחק'));
    // Listener removed - handled by delegated listener

    const cleanEmail = (email || '').trim();
    const hasValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);

    const replyBtn = document.createElement('button');
    replyBtn.type = 'button';
    replyBtn.className = 'premium-btn small secondary reply-btn';
    const subjectText = "תגובה לפנייתך באתר ישיבת בית הלוי";
    const rawBody = (body || '').trim();
    const defaultReplyBody = `שלום ${name || ''},\n\nבהמשך להודעתך באתר:\n"${rawBody}"\n\n---\nישיבת בית הלוי`;
    if (hasValidEmail) {
        replyBtn.title = `השב ישירות מהאתר מכתובת ${REPLY_FROM_EMAIL}`;
        replyBtn.addEventListener('click', () => {
            openReplyModal({
                to: cleanEmail,
                name: name || '',
                subject: subjectText,
                body: defaultReplyBody,
                rawBody
            });
        });
    } else {
        replyBtn.disabled = true;
        replyBtn.title = 'לא ניתן להשיב — לא צוינה כתובת אימייל תקינה';
        replyBtn.style.opacity = '0.5';
    }
    const replyIcon = document.createElement('i');
    replyIcon.className = 'fas fa-reply';
    replyBtn.appendChild(replyIcon);
    replyBtn.appendChild(document.createTextNode(' השב'));
    replyBtn.style.marginLeft = '8px';

    headerDiv.appendChild(infoDiv);
    headerDiv.appendChild(dateDiv);
    headerDiv.appendChild(replyBtn);
    headerDiv.appendChild(deleteBtn);

    const bodyDiv = document.createElement('div');
    bodyDiv.className = 'message-body';
    bodyDiv.textContent = body;

    div.appendChild(headerDiv);
    div.appendChild(bodyDiv);

    const threadEl = renderMessageThreadItems(threadItems);
    if (threadEl) {
        div.appendChild(threadEl);
    }

    return div;
}

function setMessagesBadge(count) {
    const label = count > 99 ? '99+' : String(count);
    ['messages-badge', 'bnav-messages-badge'].forEach((id) => {
        const badge = document.getElementById(id);
        if (!badge) return;
        if (count > 0) {
            badge.textContent = label;
            badge.style.display = 'inline-flex';
        } else {
            badge.style.display = 'none';
        }
    });
}

async function updateMessagesBadgeCount() {
    try {
        const [deletedMessages, rows] = await Promise.all([
            fetchDeletedMessages(),
            fetchMessagesFromSheet()
        ]);
        if (!Array.isArray(rows) || rows.length <= 1) {
            setMessagesBadge(0);
            return;
        }
        const visibleCount = rows.slice(1).filter((row) => {
            if (!Array.isArray(row) || row.length < 4) return false;
            const [timestamp, , email] = row;
            const messageId = `${timestamp}-${email}`;
            return !deletedMessages.includes(messageId);
        }).length;
        setMessagesBadge(visibleCount);
    } catch (e) {
        console.warn('Could not update messages badge count:', e);
    }
}

// [חדש] טעינה ורינדור של הודעות (מתוך Google Sheets) - תומך במחיקה מקומית
async function loadAndRenderMessages() {
    const container = document.getElementById('messages-list-container');
    if (!container) return;

    if (!APPS_SCRIPT_URL && (!MESSAGES_SHEET_URL || MESSAGES_SHEET_URL.includes("נא_להזין"))) {
        container.replaceChildren();
        const emptyState = document.createElement('div');
        emptyState.className = 'empty-state';
        const icon = document.createElement('i');
        icon.className = 'fas fa-exclamation-triangle';
        const p = document.createElement('p');
        p.textContent = 'טרם הוגדר קישור לגיליון ההודעות ב-admin.js';
        emptyState.appendChild(icon);
        emptyState.appendChild(p);
        container.appendChild(emptyState);
        return;
    }

    // הצגת חיווי טעינה עם אחוזים
    container.replaceChildren();
    const loadingDiv = document.createElement('div');
    loadingDiv.className = 'messages-loading-state';
    const spinner = document.createElement('i');
    spinner.className = 'fas fa-spinner fa-spin';
    const loadingLabel = document.createElement('p');
    loadingLabel.textContent = 'טוען הודעות מהאתר... 15%';
    const track = document.createElement('div');
    track.className = 'messages-progress-track';
    const fill = document.createElement('div');
    fill.className = 'messages-progress-fill';
    fill.style.width = '15%';
    track.appendChild(fill);
    loadingDiv.appendChild(spinner);
    loadingDiv.appendChild(loadingLabel);
    loadingDiv.appendChild(track);
    container.appendChild(loadingDiv);

    const setLoadingProgress = (percent, text) => {
        fill.style.width = `${percent}%`;
        loadingLabel.textContent = `${text} ${percent}%`;
    };

    try {
        setLoadingProgress(35, 'טוען הודעות שנמחקו ונתוני שרת...');
        const deletedPromise = fetchDeletedMessages().then(res => {
            setLoadingProgress(65, 'מושך הודעות ותכתובות מייל...');
            return res;
        });
        const bundlePromise = fetchMessagesBundle().then(res => {
            setLoadingProgress(85, 'מעבד הודעות...');
            return res;
        });

        const [deletedMessages, bundle] = await Promise.all([deletedPromise, bundlePromise]);
        const rows = bundle.rows || [];
        const threads = bundle.threads || {};
        setLoadingProgress(100, 'הושלם!');

        container.replaceChildren();
        if (!bundle.gmailSync && bundle.gmailError) {
            const notice = document.createElement('div');
            notice.className = 'gmail-sync-notice';
            notice.textContent = 'ℹ️ תגובות חוזרות מ-Gmail טרם סונכרנו (יש לפרוס את הגרסה החדשה של Code.gs ולאשר הרשאת קריאת מייל). תשובות שנשלחו מהאתר יוצגו מיידית.';
            container.appendChild(notice);
        }
        if (rows.length <= 1) {
            const emptyState = document.createElement('div');
            emptyState.className = 'empty-state';
            const emptyIcon = document.createElement('i');
            emptyIcon.className = 'fas fa-envelope-open';
            const emptyText = document.createElement('p');
            emptyText.textContent = 'אין הודעות להצגה';
            emptyState.appendChild(emptyIcon);
            emptyState.appendChild(emptyText);
            container.appendChild(emptyState);
            return;
        }

        const messages = rows.slice(1).reverse();
        let visibleCount = 0;

        messages.forEach((row) => {
            if (row.length < 4) return;
            const [timestamp, name, email, body] = row;
            const messageId = `${timestamp}-${email}`;

            // סינון הודעות שנמחקו
            if (deletedMessages.includes(messageId)) return;
            visibleCount++;

            const emailKey = (email || '').trim().toLowerCase();
            const threadItems = Array.isArray(threads[emailKey]) ? threads[emailKey] : [];
            const messageCard = createMessageCardElement(timestamp, name, email, body, messageId, threadItems);
            container.appendChild(messageCard);
        });

        setMessagesBadge(visibleCount);

        if (visibleCount === 0) {
            const emptyState = document.createElement('div');
            emptyState.className = 'empty-state';
            const emptyIcon = document.createElement('i');
            emptyIcon.className = 'fas fa-envelope-open';
            const emptyText = document.createElement('p');
            emptyText.textContent = 'אין הודעות להצגה';
            emptyState.appendChild(emptyIcon);
            emptyState.appendChild(emptyText);
            container.appendChild(emptyState);
        }
    } catch (err) {
        const errorBox = document.createElement('div');
        errorBox.className = 'messages-error-state';
        const errTitle = document.createElement('strong');
        errTitle.textContent = '❌ שגיאה בטעינת הודעות מהאתר';
        const errReason = document.createElement('p');
        errReason.textContent = `סיבת השגיאה: ${err.message}`;
        const retryBtn = document.createElement('button');
        retryBtn.className = 'premium-btn small';
        retryBtn.textContent = 'נסה שוב';
        retryBtn.addEventListener('click', () => loadAndRenderMessages());

        errorBox.appendChild(errTitle);
        errorBox.appendChild(errReason);
        errorBox.appendChild(retryBtn);
        container.replaceChildren(errorBox);
    }
}

async function handleDeleteMessage(messageId) {
    if (!confirm('האם אתה בטוח שברצונך למחוק הודעה זו מהתצוגה?')) return;

    showStatus('מוחק הודעה...', 50);
    const FILE_PATH = 'data/deleted_messages.json';
    const API_URL = `https://api.github.com/repos/${REPO_OWNER}/${REPO_NAME}/contents/${FILE_PATH}`;

    try {
        let deletedMessages = [];
        let sha = null;

        const res = await githubApiFetch(API_URL, {
            headers: { 'Authorization': "token " + GITHUB_TOKEN },
            cache: 'no-store'
        });

        if (res.ok) {
            const data = await res.json();
            sha = data.sha;
            deletedMessages = JSON.parse(decodeBase64ToUtf8(data.content.replace(/\n/g, '')));
        }

        if (!deletedMessages.includes(messageId)) {
            deletedMessages.push(messageId);
        }

        const payload = {
            message: `Delete message: ${messageId}`,
            content: encodeToBase64(JSON.stringify(deletedMessages, null, 2)),
            branch: 'main'
        };
        const putRes = await putWithShaRetry(API_URL, payload, GITHUB_TOKEN, sha, 2);

        if (putRes && putRes.ok) {
            showStatus('ההודעה נמחקה מהתצוגה', 100);
            setTimeout(hideStatus, 1000);
            loadAndRenderMessages();
        } else {
            throw new Error('Failed to update deleted_messages.json');
        }
    } catch (err) {
        handleApiError(err);
    }
}

// פיענוח CSV תקני מתבצע דרך parseCSV המיובאת מ-admin-core.js


// עריכת ידיעה קיימת
async function handleEditNews(slug) {
    showStatus('טוען ידיעה לעריכה...', 30);
    const API_URL = "https://api.github.com/repos/" + REPO_OWNER + "/" + REPO_NAME + "/contents/" + JSON_FILE_PATH;

    try {
        const fileResponse = await githubApiFetch(API_URL, {
            headers: {
                'Authorization': "token " + GITHUB_TOKEN,
                'Content-Type': 'application/json'
            },
            cache: 'no-store'
        });

        if (!fileResponse.ok) throw new Error('Failed to fetch news item');

        const fileData = await fileResponse.json();
        const existingContent = JSON.parse(decodeBase64ToUtf8(fileData.content.replace(/\n/g, '')));

        const newsItem = existingContent.find(item =>
            generateSlug(item.data.title, item.data.date) === slug
        );

        if (!newsItem) throw new Error('News item not found');

        document.getElementById('news-title').value = newsItem.data.title;
        document.getElementById('news-date').value = newsItem.data.date;
        easyMDE.value(newsItem.data.body);

        editingNewsSlug = slug;
        editingNewsSHA = fileData.sha;

        const cBtn = document.getElementById('cancel-news-edit');
        if (cBtn) cBtn.style.display = 'inline-block';
        addNewsForm.querySelector('button[type="submit"]').textContent = 'שמור שינויים';
        hideStatus();
    } catch (error) {
        handleApiError(error);
    }
}

export function resetNewsForm() {
    addNewsForm.reset();
    easyMDE.value('');
    editingNewsSlug = null;
    editingNewsSHA = null;
    addNewsForm.querySelector('button[type="submit"]').textContent = 'פרסם ידיעה';
    const cBtn = document.getElementById('cancel-news-edit');
    if (cBtn) cBtn.style.display = 'none';
}

// שמירת ידיעה (חדשה או עריכה)
async function handleSaveNews(e) {
    e.preventDefault();
    showStatus('מבצע גישה ל-GitHub... נא להמתין', 20);

    const title = document.getElementById('news-title').value.trim();
    const date = document.getElementById('news-date').value.trim();
    const body = easyMDE.value().trim();

    if (!title || !date || !body) {
        showStatus('נא למלא את כל השדות', null, true);
        return;
    }

    const newItem = {
        data: { title, date, body },
    };

    const API_URL = "https://api.github.com/repos/" + REPO_OWNER + "/" + REPO_NAME + "/contents/" + JSON_FILE_PATH;

    try {
        const fileResponse = await githubApiFetch(API_URL, {
            headers: { 'Authorization': "token " + GITHUB_TOKEN },
            cache: 'no-store'
        });

        if (!fileResponse.ok) throw new Error('Failed to fetch JSON: ' + fileResponse.status);
        showStatus('מעבד נתונים ושומר שינויים...', 60);

        const fileData = await fileResponse.json();
        const existingContent = JSON.parse(decodeBase64ToUtf8(fileData.content.replace(/\n/g, '')));
        const sha = fileData.sha;

        const targetSlug = editingNewsSlug;
        const isEdit = Boolean(targetSlug);

        if (isEdit) {
            const index = existingContent.findIndex(item =>
                generateSlug(item.data.title, item.data.date) === targetSlug
            );
            if (index !== -1) existingContent[index] = newItem;
            else existingContent.unshift(newItem);
        } else {
            existingContent.unshift(newItem);
        }

        const transformFn = (latestContent) => {
            if (isEdit) {
                const index = latestContent.findIndex(item =>
                    generateSlug(item.data.title, item.data.date) === targetSlug
                );
                if (index !== -1) latestContent[index] = newItem;
                else latestContent.unshift(newItem);
            } else {
                latestContent.unshift(newItem);
            }
            return encodeToBase64(JSON.stringify(latestContent, null, 2));
        };

        const initialContent = encodeToBase64(JSON.stringify(existingContent, null, 2));
        const updateResponse = await putWithShaRetry(API_URL, {
            message: `${isEdit ? 'Update' : 'Add'} news: ${title}`,
            content: initialContent,
            branch: 'main'
        }, GITHUB_TOKEN, sha, 3, transformFn);

        if (updateResponse && updateResponse.ok) {
            clearNewsDraft();
            showStatus('הידיעה פורסמה בהצלחה!', 100);
            setTimeout(hideStatus, 1500);
            logEvent(`${isEdit ? 'עדכן' : 'הוסיף'} ידיעה: ${title}`, 'news');

            if (!isEdit) {
                sendPushNotification(title, "פרסום חדש באתר ישיבת בית הלוי: היכנסו לקריאה מלאה.", false);
            } else {
                sendPushNotification(title, "עדכון בפרסום באתר ישיבת בית הלוי: היכנסו לצפייה בפרטים המעודכנים.", true);
            }

            resetNewsForm();
            await loadAndRenderNewsList();
        } else {
            const errorData = updateResponse ? await updateResponse.json().catch(() => ({})) : {};
            throw new Error(errorData.message || 'Unknown error saving news');
        }
    } catch (err) {
        handleApiError(err);
    }
}

// ============================================================
// 5. Event Listeners
// ============================================================

// אתחול הדף
async function initAdmin() {
    // אתחול עורך Markdown
    try {
        easyMDE = new EasyMDE({
            element: document.getElementById("news-body"),
            status: false,
            spellChecker: false,
            direction: 'rtl',
            autosave: {
                enabled: true,
                uniqueId: "news-editor",
                delay: 1000,
            },
        });
    } catch (e) {
        showStatus('שגיאה בטעינת עורך הטקסט', null, true);
    }

    if (typeof google !== 'undefined') {
        initGoogleLogin();
    }

    // בדיקת תוקף הטוקן מול GitHub בכל כניסה לדף (מדלג במצב מנהל משנה)
    const tokenToCheck = sessionStorage.getItem(GITHUB_TOKEN_KEY) || GITHUB_TOKEN;
    if (tokenToCheck === SUB_ADMIN_TOKEN_SENTINEL && getSubAdminSession()) {
        const sess = getSubAdminSession();
        updateGithubAuth(SUB_ADMIN_TOKEN_SENTINEL, sess.username);
    } else if (tokenToCheck) {
        const isValid = await verifyGitHubToken(tokenToCheck);
        if (!isValid) {
            // הטוקן פג תוקפו – נקה sessionstorage והצג הודעה
            clearSubAdminSession();
            sessionStorage.removeItem(GITHUB_TOKEN_KEY);
            sessionStorage.removeItem(GITHUB_USERNAME_KEY);
            sessionStorage.removeItem('onesignal_rest_key');
            localStorage.removeItem(GITHUB_TOKEN_KEY);
            localStorage.removeItem(GITHUB_USERNAME_KEY);
            localStorage.removeItem('onesignal_rest_key');
            updateGithubAuth(null, null); // איפוס המשתנה בזיכרון
            // הצג הודעת שגיאה מותאמת בטופס הכניסה
            showAdminPanel(); // יראה את מסך הכניסה
            const errMsg = document.getElementById('login-error-msg') || (() => {
                const p = document.createElement('p');
                p.id = 'login-error-msg';
                p.style.cssText = 'color:#e74c3c;text-align:center;margin-top:10px;font-weight:bold;';
                const loginForm = document.getElementById('login-form');
                if (loginForm) loginForm.appendChild(p);
                return p;
            })();
            errMsg.textContent = '⚠️ הטוקן שנשמר אינו תקין, פג תוקפו, או שאין לו הרשאות כתיבה למאגר. נא להזין טוקן תקין.';
            return;
        }
        // סנכרון טוקן שרת עבור מנהלי משנה ברקע
        syncServerGithubToken(tokenToCheck);
    } else {
        updateGithubAuth(null, null);
    }

    showAdminPanel();

    // כפתור כניסת מנהל ראשי (טוקן) בראש המסך + חזרה לכניסת משתמש רגילה
    const mainTokenBtn = document.getElementById('main-admin-token-btn');
    const backToUserBtn = document.getElementById('back-to-user-login-btn');
    const subLoginForm = document.getElementById('sub-admin-login-form');
    const loginCardTitle = document.getElementById('login-card-title');
    if (mainTokenBtn && subLoginForm && loginForm) {
        mainTokenBtn.addEventListener('click', () => {
            subLoginForm.style.display = 'none';
            loginForm.style.display = 'block';
            if (loginCardTitle) loginCardTitle.textContent = 'כניסת מנהל ראשי (טוקן)';
            document.getElementById('github-token')?.focus();
        });
    }
    if (backToUserBtn && subLoginForm && loginForm) {
        backToUserBtn.addEventListener('click', () => {
            loginForm.style.display = 'none';
            subLoginForm.style.display = 'block';
            if (loginCardTitle) loginCardTitle.textContent = 'כניסת מנהלים';
        });
    }

    if (subLoginForm) {
        subLoginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = (document.getElementById('sub-admin-username')?.value || '').trim();
            const password = document.getElementById('sub-admin-password')?.value || '';
            const msgEl = document.getElementById('sub-login-message');
            if (msgEl) msgEl.textContent = '';

            if (!username || !password) {
                if (msgEl) msgEl.textContent = 'נא להזין שם משתמש וסיסמה.';
                return;
            }

            showStatus('מאמת פרטי התחברות...', 40);
            try {
                const passwordHash = await hashPasswordSha256(password);
                const res = await window.fetch(APPS_SCRIPT_URL, {
                    method: 'POST',
                    body: JSON.stringify({
                        action: 'subAdminLogin',
                        username,
                        passwordHash
                    })
                });
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.error || 'שם משתמש או סיסמה שגויים');
                }
                if (data.sessionToken) {
                    setAppsScriptSessionToken(data.sessionToken);
                }
                setSubAdminSession({
                    username: data.username,
                    passwordHash,
                    permissions: Array.isArray(data.permissions) ? data.permissions : [],
                    historyPermissions: Array.isArray(data.historyPermissions) ? data.historyPermissions : [],
                    mustChangePassword: !!data.mustChangePassword
                });
                sessionStorage.setItem(GITHUB_USERNAME_KEY, data.username);
                sessionStorage.setItem(GITHUB_TOKEN_KEY, SUB_ADMIN_TOKEN_SENTINEL);
                updateGithubAuth(SUB_ADMIN_TOKEN_SENTINEL, data.username);

                showStatus('התחברות הצליחה! ברוך הבא.', 100);
                logEvent('התחבר כמנהל משנה', 'login');
                setTimeout(() => {
                    hideStatus();
                    showAdminPanel();
                    if (!data.hasServerToken) {
                        showToast('⚠️ שים לב: המנהל הראשי טרם סנכרן הרשאת שרת (ניתן לצפות, לשמירה נדרש סנכרון חד-פעמי)', 5000, 'error');
                    }
                }, 800);
            } catch (err) {
                hideStatus();
                const isNetworkErr = !err.message || err.message === 'Failed to fetch' || err.name === 'TypeError';
                if (msgEl) {
                    msgEl.textContent = isNetworkErr
                        ? 'שגיאת תקשורת מול השרת — נא לבדוק חיבור אינטרנט ולנסות שוב.'
                        : err.message;
                }
            }
        });
    }

    // אתחול בחירת שם מנהל
    const adminNameSelect = document.getElementById('admin-name-select');
    const customAdminNameGroup = document.getElementById('custom-admin-name-group');
    const customAdminNameInput = document.getElementById('custom-admin-name');

    if (adminNameSelect) {
        adminNameSelect.addEventListener('change', () => {
            if (adminNameSelect.value === 'custom') {
                if (customAdminNameGroup) customAdminNameGroup.style.display = 'block';
                if (customAdminNameInput) customAdminNameInput.required = true;
            } else {
                if (customAdminNameGroup) customAdminNameGroup.style.display = 'none';
                if (customAdminNameInput) {
                    customAdminNameInput.required = false;
                    customAdminNameInput.value = '';
                }
            }
        });

        // שחזור שם מנהל שמור
        const savedAdminName = localStorage.getItem('saved_admin_display_name') || sessionStorage.getItem('admin_github_username');
        if (savedAdminName) {
            let isPredefined = false;
            const options = Array.from(adminNameSelect.options);
            for (let option of options) {
                if (option.value === savedAdminName) {
                    adminNameSelect.value = savedAdminName;
                    isPredefined = true;
                    break;
                }
            }
            if (!isPredefined && savedAdminName.trim() !== '') {
                adminNameSelect.value = 'custom';
                if (customAdminNameGroup) customAdminNameGroup.style.display = 'block';
                if (customAdminNameInput) {
                    customAdminNameInput.value = savedAdminName;
                    customAdminNameInput.required = true;
                }
            }
        }
    }

    // ניווט
    document.getElementById('nav-news-btn')?.addEventListener('click', () => navigateTo('news-section'));
    document.getElementById('nav-gallery-btn')?.addEventListener('click', () => navigateTo('gallery-section'));
    document.getElementById('nav-history-btn')?.addEventListener('click', () => navigateTo('history-section'));
    document.getElementById('nav-messages-btn')?.addEventListener('click', () => navigateTo('messages-section'));
    document.getElementById('nav-tasks-btn')?.addEventListener('click', () => navigateTo('tasks-section'));
    document.getElementById('nav-analytics-btn')?.addEventListener('click', () => {
        navigateTo('analytics-section');
        loadOneSignalStats();
        loadSearchConsoleStats();
        loadBingStats();
    });
    document.getElementById('refresh-analytics-btn')?.addEventListener('click', refreshAllAnalytics);
    document.getElementById('nav-site-btn')?.addEventListener('click', async () => {
        navigateTo('site-section');
        await loadSiteConfig();
    });
    document.getElementById('nav-users-btn')?.addEventListener('click', () => navigateTo('users-section'));
    document.getElementById('nav-about-btn')?.addEventListener('click', () => navigateTo('about-section'));
    initWhatsNewModalEvents(() => navigateTo('about-section'));
    document.getElementById('sync-server-token-btn')?.addEventListener('click', async () => {
        if (!GITHUB_TOKEN || isSubAdminMode()) return;
        showStatus('מסנכרן הרשאת שרת למנהלי משנה...', 50);
        const ok = await syncServerGithubToken(GITHUB_TOKEN);
        if (ok) {
            showStatus('הרשאת השרת סונכרנה בהצלחה! ✅', 100);
            setTimeout(hideStatus, 1500);
        } else {
            showStatus('שגיאה בסנכרון מול Google Apps Script. יש לוודא שהגרסה החדשה של Code.gs פרוסה.', null, true);
        }
    });
    document.getElementById('sub-admin-user-form')?.addEventListener('submit', handleSaveSubAdmin);
    document.getElementById('cancel-sub-admin-edit')?.addEventListener('click', resetSubAdminForm);
    document.querySelector('.sub-perm-cb[value="history"]')?.addEventListener('change', syncHistoryPermsBoxVisibility);
    document.getElementById('change-password-btn')?.addEventListener('click', () => openChangePasswordModal(false));
    document.getElementById('close-change-password-modal')?.addEventListener('click', closeChangePasswordModal);
    document.getElementById('change-password-form')?.addEventListener('submit', handleChangeSubAdminPassword);
    document.getElementById('close-reply-modal')?.addEventListener('click', closeReplyModal);
    document.getElementById('reply-message-form')?.addEventListener('submit', handleSendReplySubmit);
    initReplyRichEditorAndAttachments();
    document.getElementById('save-all-site-settings')?.addEventListener('click', saveAllSiteSettings);
    document.getElementById('ping-indexnow-btn')?.addEventListener('click', pingIndexNow);

    document.querySelectorAll('.back-to-dashboard-btn').forEach(btn => {
        btn.addEventListener('click', () => navigateTo('dashboard-section'));
    });
    document.getElementById('close-status-btn')?.addEventListener('click', hideStatus);

    // Logout and Theme listeners
    document.getElementById('logout-btn')?.addEventListener('click', logout);
    document.getElementById('logout-btn-mobile')?.addEventListener('click', logout);
    document.getElementById('theme-toggle-btn')?.addEventListener('click', toggleTheme);
    document.getElementById('theme-toggle-btn-mobile')?.addEventListener('click', toggleTheme);

    initGalleryAdminEvents();

    try {
        const savedTheme = localStorage.getItem(THEME_KEY) || 'light';
        applyTheme(savedTheme);
    } catch (e) { }

    // Draft & editor controls
    document.getElementById('undo-news-btn')?.addEventListener('click', undoEditor);
    document.getElementById('redo-news-btn')?.addEventListener('click', redoEditor);
    document.getElementById('save-draft-btn')?.addEventListener('click', () => saveNewsDraft(true));
    document.getElementById('load-draft-btn')?.addEventListener('click', () => loadNewsDraft(true));
    document.getElementById('clear-draft-btn')?.addEventListener('click', clearNewsDraft);

    document.getElementById('banner-load-draft')?.addEventListener('click', (e) => {
        e.preventDefault();
        loadNewsDraft(true);
    });
    document.getElementById('banner-clear-draft')?.addEventListener('click', (e) => {
        e.preventDefault();
        if (confirm('האם אתה בטוח שברצונך למחוק את הטיוטה?')) clearNewsDraft();
    });

    document.getElementById('cancel-news-edit')?.addEventListener('click', resetNewsForm);

    // Bottom nav
    document.getElementById('bnav-dashboard')?.addEventListener('click', () => navigateTo('dashboard-section'));
    document.getElementById('bnav-news')?.addEventListener('click', () => navigateTo('news-section'));
    document.getElementById('bnav-tasks')?.addEventListener('click', () => navigateTo('tasks-section'));
    document.getElementById('bnav-gallery')?.addEventListener('click', () => navigateTo('gallery-section'));
    document.getElementById('bnav-messages')?.addEventListener('click', () => navigateTo('messages-section'));
    document.getElementById('bnav-site')?.addEventListener('click', () => navigateTo('site-section'));

    // [חדש] כפתור מחיקה מרובה
    document.getElementById('bulk-delete-btn')?.addEventListener('click', handleBulkDelete);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAdmin);
} else {
    initAdmin();
}

// Delegated events
document.addEventListener('click', (e) => {
    const editBtn = e.target.closest('.edit-news-btn');
    const deleteBtn = e.target.closest('.delete-news-btn');

    if (editBtn) {
        handleEditNews(editBtn.dataset.slug);
    } else if (deleteBtn) {
        handleDeleteNews(deleteBtn.dataset.slug);
    }

    const deleteMsgBtn = e.target.closest('.delete-msg-btn');
    if (deleteMsgBtn) {
        handleDeleteMessage(deleteMsgBtn.dataset.id);
    }

    const togglePwdIcon = e.target.closest('.toggle-password');
    if (togglePwdIcon) {
        const targetId = togglePwdIcon.getAttribute('data-target');
        const input = document.getElementById(targetId);
        if (input && input.type === 'password') {
            input.type = 'text';
            togglePwdIcon.classList.remove('fa-eye');
            togglePwdIcon.classList.add('fa-eye-slash');
        } else if (input) {
            input.type = 'password';
            togglePwdIcon.classList.remove('fa-eye-slash');
            togglePwdIcon.classList.add('fa-eye');
        }
    }
});

if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const adminNameSelect = document.getElementById('admin-name-select');
        const customAdminNameInput = document.getElementById('custom-admin-name');
        const tokenInput = document.getElementById('github-token').value.trim();

        let adminDisplayName = 'ידידיה תפילין';
        if (adminNameSelect && adminNameSelect.value) {
            if (adminNameSelect.value === 'custom') {
                adminDisplayName = customAdminNameInput ? customAdminNameInput.value.trim() : 'ידידיה תפילין';
            } else {
                adminDisplayName = adminNameSelect.value;
            }
        }

        showStatus('מבצע אימות מול GitHub...', 40);

        if (tokenInput) {
            const verifiedLogin = await verifyGitHubToken(tokenInput);

            if (verifiedLogin) {
                // שמירת השם בצורה מקומית קבועה ושמירה עבור סשן ה-API
                localStorage.setItem('saved_admin_display_name', adminDisplayName);
                sessionStorage.setItem(GITHUB_USERNAME_KEY, adminDisplayName);
                updateGithubAuth(tokenInput, adminDisplayName);

                sessionStorage.setItem(GITHUB_TOKEN_KEY, tokenInput);

                showStatus('התחברות הצליחה! ברוך הבא.', 100);
                await syncServerGithubToken(tokenInput);
                logEvent('התחבר למערכת', 'login');
                setTimeout(() => {
                    hideStatus();
                    showAdminPanel();
                }, 1000);
            } else {
                showStatus('טוקן GitHub אינו תקין או שפג תוקפו.', null, true);
            }
        } else {
            showStatus('נדרש Token כדי להמשיך.', null, true);
        }
    });
}

if (addNewsForm) {
    addNewsForm.addEventListener('submit', handleSaveNews);
}

// ============================================================
// ניהול משתמשים והרשאות (מנהלי משנה) - למנהל הראשי בלבד
// ============================================================
let cachedSubAdmins = [];

async function fetchSubAdminsFromServer() {
    if (!APPS_SCRIPT_URL) throw new Error('לא הוגדרה כתובת שרת (APPS_SCRIPT_URL)');
    const res = await window.fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({
            action: 'getSubAdmins',
            ...getAppsScriptAuth()
        })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'טעינת משתמשים נכשלה');
    return Array.isArray(data.users) ? data.users : [];
}

async function saveSubAdminsToServer(users) {
    if (!APPS_SCRIPT_URL) throw new Error('לא הוגדרה כתובת שרת (APPS_SCRIPT_URL)');
    const res = await window.fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({
            action: 'saveSubAdmins',
            ...getAppsScriptAuth(),
            users
        })
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'שמירת משתמשים נכשלה');
    return Array.isArray(data.users) ? data.users : [];
}

function syncHistoryPermsBoxVisibility() {
    const historyCb = document.querySelector('.sub-perm-cb[value="history"]');
    const box = document.getElementById('sub-admin-history-perms-box');
    if (box) {
        box.style.display = historyCb && historyCb.checked ? 'block' : 'none';
    }
}

function resetSubAdminForm() {
    const form = document.getElementById('sub-admin-user-form');
    if (form) form.reset();
    const orig = document.getElementById('edit-sub-admin-original-name');
    if (orig) orig.value = '';
    const pass = document.getElementById('new-sub-admin-password');
    if (pass) pass.required = true;
    const tempCb = document.getElementById('new-sub-admin-temp-password');
    if (tempCb) tempCb.checked = true;
    const cancel = document.getElementById('cancel-sub-admin-edit');
    if (cancel) cancel.style.display = 'none';
    syncHistoryPermsBoxVisibility();
}

async function loadAndRenderSubAdmins() {
    const container = document.getElementById('sub-admins-list-container');
    if (!container || isSubAdminMode()) return;
    container.textContent = 'טוען משתמשים...';
    try {
        const users = await fetchSubAdminsFromServer();
        cachedSubAdmins = users;
        container.replaceChildren();
        if (users.length === 0) {
            const p = document.createElement('p');
            p.style.cssText = 'text-align:center; color:#64748b;';
            p.textContent = 'טרם נוצרו מנהלי משנה.';
            container.appendChild(p);
            return;
        }
        users.forEach((u) => {
            const row = document.createElement('div');
            row.className = 'news-item-admin';

            const details = document.createElement('div');
            details.className = 'item-details';
            const info = document.createElement('div');
            const nameH3 = document.createElement('h3');
            nameH3.textContent = u.username + (u.mustChangePassword ? ' (סיסמה זמנית — ממתין להחלפה)' : ' (סיסמה קבועה ✓)');
            const permsP = document.createElement('p');
            const labels = (u.permissions || []).map(p => PERMISSION_MAP.find(m => m.perm === p)?.label || p);
            const histLabels = (u.historyPermissions || []).map(h => PERMISSION_MAP.find(m => m.perm === h)?.label || (h === 'users' ? 'משתמשים' : h === 'login' ? 'כניסות' : h));
            permsP.textContent = (labels.length ? `הרשאות: ${labels.join(' • ')}` : 'ללא הרשאות') +
                (histLabels.length ? ` | היסטוריה: ${histLabels.join(', ')}` : '');
            info.appendChild(nameH3);
            info.appendChild(permsP);
            details.appendChild(info);

            const actions = document.createElement('div');
            actions.className = 'item-actions';

            const editBtn = document.createElement('button');
            editBtn.className = 'premium-btn small';
            editBtn.textContent = 'ערוך';
            editBtn.addEventListener('click', () => {
                document.getElementById('edit-sub-admin-original-name').value = u.username;
                document.getElementById('new-sub-admin-username').value = u.username;
                const passEl = document.getElementById('new-sub-admin-password');
                if (passEl) {
                    passEl.value = '';
                    passEl.required = false;
                }
                const tempCb = document.getElementById('new-sub-admin-temp-password');
                if (tempCb) tempCb.checked = !!u.mustChangePassword;
                document.querySelectorAll('.sub-perm-cb').forEach(cb => {
                    cb.checked = (u.permissions || []).includes(cb.value);
                });
                const histList = Array.isArray(u.historyPermissions) && u.historyPermissions.length > 0
                    ? u.historyPermissions
                    : (u.permissions || []);
                document.querySelectorAll('.sub-hist-cb').forEach(cb => {
                    cb.checked = histList.includes(cb.value);
                });
                const cancel = document.getElementById('cancel-sub-admin-edit');
                if (cancel) cancel.style.display = 'inline-block';
                syncHistoryPermsBoxVisibility();
            });

            const delBtn = document.createElement('button');
            delBtn.className = 'premium-btn small danger';
            delBtn.textContent = 'מחק';
            delBtn.addEventListener('click', () => handleDeleteSubAdmin(u.username));

            actions.appendChild(editBtn);
            actions.appendChild(delBtn);
            row.appendChild(details);
            row.appendChild(actions);
            container.appendChild(row);
        });
    } catch (err) {
        container.textContent = `שגיאה בטעינת משתמשים: ${err.message}`;
    }
}

async function handleSaveSubAdmin(e) {
    e.preventDefault();
    if (isSubAdminMode()) return;

    const origName = (document.getElementById('edit-sub-admin-original-name')?.value || '').trim();
    const username = (document.getElementById('new-sub-admin-username')?.value || '').trim();
    const password = document.getElementById('new-sub-admin-password')?.value || '';
    const mustChangePassword = !!document.getElementById('new-sub-admin-temp-password')?.checked;
    const permissions = Array.from(document.querySelectorAll('.sub-perm-cb:checked')).map(cb => cb.value);
    const historyPermissions = Array.from(document.querySelectorAll('.sub-hist-cb:checked')).map(cb => cb.value);

    if (!username) {
        showStatus('נא להזין שם משתמש', null, true);
        return;
    }
    if (!origName && !password) {
        showStatus('נא להזין סיסמה למשתמש חדש', null, true);
        return;
    }
    if (permissions.length === 0) {
        showStatus('נא לבחור לפחות הרשאה אחת', null, true);
        return;
    }

    showStatus('שומר משתמש...', 40);
    try {
        const users = await fetchSubAdminsFromServer();
        const existingIdx = users.findIndex(u => u.username === (origName || username));
        const passwordHash = password ? await hashPasswordSha256(password) : '';

        const record = {
            username,
            passwordHash,
            permissions,
            historyPermissions,
            mustChangePassword
        };
        if (existingIdx >= 0) {
            users[existingIdx] = record;
        } else {
            users.push(record);
        }

        await saveSubAdminsToServer(users);
        await syncServerGithubToken(GITHUB_TOKEN);
        logEvent(`עדכן הרשאות משתמש: ${username}${mustChangePassword ? ' (סיסמה זמנית)' : ''}`, 'users');
        resetSubAdminForm();
        showStatus('המשתמש נשמר בהצלחה בשרת! ✅', 100);
        setTimeout(hideStatus, 1500);
        await loadAndRenderSubAdmins();
    } catch (err) {
        handleApiError(err);
    }
}

async function handleDeleteSubAdmin(username) {
    if (isSubAdminMode()) return;
    if (!confirm(`למחוק את המשתמש "${username}"?`)) return;
    showStatus('מוחק משתמש...', 50);
    try {
        const users = await fetchSubAdminsFromServer();
        const updated = users.filter(u => u.username !== username);
        await saveSubAdminsToServer(updated);
        logEvent(`מחק משתמש: ${username}`, 'users');
        showStatus('המשתמש נמחק', 100);
        setTimeout(hideStatus, 1200);
        await loadAndRenderSubAdmins();
    } catch (err) {
        handleApiError(err);
    }
}

// ============================================================
// החלפת סיסמה למנהל משנה (זמנית או יזומה)
// ============================================================

function openChangePasswordModal(forced = false) {
    const modal = document.getElementById('change-password-modal');
    if (!modal) return;
    isForcedPasswordChange = forced;
    const notice = document.getElementById('change-password-notice');
    const closeBtn = document.getElementById('close-change-password-modal');
    const curGroup = document.getElementById('current-password-group');
    const curInput = document.getElementById('current-sub-password');
    const errEl = document.getElementById('change-password-error');
    const form = document.getElementById('change-password-form');
    if (form) form.reset();
    if (errEl) errEl.textContent = '';
    if (notice) notice.style.display = forced ? 'block' : 'none';
    if (closeBtn) closeBtn.style.display = forced ? 'none' : 'inline-block';
    if (curGroup) curGroup.style.display = forced ? 'none' : 'flex';
    if (curInput) curInput.required = !forced;
    modal.style.display = 'flex';
}

function closeChangePasswordModal() {
    if (isForcedPasswordChange) return;
    const modal = document.getElementById('change-password-modal');
    if (modal) modal.style.display = 'none';
}

async function handleChangeSubAdminPassword(e) {
    e.preventDefault();
    const errEl = document.getElementById('change-password-error');
    if (errEl) errEl.textContent = '';

    const currentPwd = document.getElementById('current-sub-password')?.value || '';
    const newPwd = document.getElementById('new-sub-password-input')?.value || '';
    const confirmPwd = document.getElementById('confirm-sub-password-input')?.value || '';

    if (newPwd.length < 4) {
        if (errEl) errEl.textContent = 'הסיסמה החדשה חייבת להכיל לפחות 4 תווים.';
        return;
    }
    if (newPwd !== confirmPwd) {
        if (errEl) errEl.textContent = 'הסיסמאות החדשות אינן תואמות.';
        return;
    }

    showStatus('מעדכן סיסמה...', 50);
    try {
        const newPasswordHash = await hashPasswordSha256(newPwd);
        const currentPasswordHash = !isForcedPasswordChange && currentPwd
            ? await hashPasswordSha256(currentPwd)
            : '';

        const res = await window.fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: 'changeSubAdminPassword',
                ...getAppsScriptAuth(),
                currentPasswordHash,
                newPasswordHash
            })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'עדכון הסיסמה נכשל');
        }

        const sess = getSubAdminSession();
        if (sess) {
            setSubAdminSession({
                ...sess,
                passwordHash: newPasswordHash,
                mustChangePassword: false
            });
        }

        logEvent(isForcedPasswordChange ? 'החליף סיסמה זמנית לסיסמה קבועה' : 'שינה את סיסמת המשתמש', 'users');
        isForcedPasswordChange = false;
        const modal = document.getElementById('change-password-modal');
        if (modal) modal.style.display = 'none';
        showStatus('הסיסמה הוחלפה בהצלחה! ✅', 100);
        setTimeout(hideStatus, 1500);
    } catch (err) {
        hideStatus();
        if (errEl) errEl.textContent = err.message || 'שגיאה בעדכון הסיסמה';
    }
}

// ============================================================
// שליחת תשובה להודעות ישירות מהאתר (דרך beit.halevi.6@gmail.com)
// ============================================================
let replyAttachments = [];
const MAX_REPLY_ATTACHMENTS = 5;
const MAX_REPLY_TOTAL_BYTES = 8 * 1024 * 1024;

function formatFileSize(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || '');
            const commaIdx = result.indexOf(',');
            resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error(`שגיאה בקריאת הקובץ ${file.name}`));
        reader.readAsDataURL(file);
    });
}

function renderReplyAttachmentsList() {
    const listEl = document.getElementById('reply-attachments-list');
    if (!listEl) return;
    listEl.replaceChildren();
    replyAttachments.forEach((att, index) => {
        const chip = document.createElement('span');
        chip.className = 'reply-attachment-chip';

        const icon = document.createElement('i');
        icon.className = 'fas fa-paperclip';
        const label = document.createElement('span');
        label.textContent = `${att.name} (${formatFileSize(att.size)})`;

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'reply-attachment-remove';
        removeBtn.title = 'הסר קובץ';
        removeBtn.textContent = '✕';
        removeBtn.addEventListener('click', () => {
            replyAttachments.splice(index, 1);
            renderReplyAttachmentsList();
        });

        chip.appendChild(icon);
        chip.appendChild(label);
        chip.appendChild(removeBtn);
        listEl.appendChild(chip);
    });
}

function initReplyRichEditorAndAttachments() {
    const toolbar = document.getElementById('reply-editor-toolbar');
    const editor = document.getElementById('reply-body-editor');
    if (toolbar && editor) {
        toolbar.querySelectorAll('.reply-tool-btn[data-cmd]').forEach((btn) => {
            btn.addEventListener('click', () => {
                editor.focus();
                document.execCommand(btn.dataset.cmd, false, null);
            });
        });

        document.getElementById('reply-insert-link-btn')?.addEventListener('click', () => {
            const url = prompt('הזן כתובת קישור (https://...):', 'https://');
            if (!url || !/^https?:\/\//i.test(url.trim())) return;
            editor.focus();
            document.execCommand('createLink', false, url.trim());
        });

        document.getElementById('reply-text-color')?.addEventListener('input', (e) => {
            editor.focus();
            document.execCommand('foreColor', false, e.target.value);
        });
    }

    const fileInput = document.getElementById('reply-attachments-input');
    if (fileInput) {
        fileInput.addEventListener('change', async () => {
            const errEl = document.getElementById('reply-modal-error');
            if (errEl) errEl.textContent = '';
            const files = Array.from(fileInput.files || []);
            for (const file of files) {
                if (replyAttachments.length >= MAX_REPLY_ATTACHMENTS) {
                    if (errEl) errEl.textContent = `ניתן לצרף עד ${MAX_REPLY_ATTACHMENTS} קבצים להודעה.`;
                    break;
                }
                const currentTotal = replyAttachments.reduce((sum, a) => sum + a.size, 0);
                if (currentTotal + file.size > MAX_REPLY_TOTAL_BYTES) {
                    if (errEl) errEl.textContent = 'סך הקבצים המצורפים חורג ממגבלת 8MB.';
                    break;
                }
                try {
                    const base64 = await readFileAsBase64(file);
                    replyAttachments.push({
                        name: file.name,
                        mimeType: file.type || 'application/octet-stream',
                        size: file.size,
                        base64
                    });
                } catch (err) {
                    if (errEl) errEl.textContent = err.message;
                }
            }
            fileInput.value = '';
            renderReplyAttachmentsList();
        });
    }
}

function escapeHtmlBasic(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function openReplyModal({ to, name, subject, rawBody }) {
    const modal = document.getElementById('reply-message-modal');
    if (!modal) return;
    document.getElementById('reply-to-input').value = to;
    document.getElementById('reply-subject-input').value = subject;
    document.getElementById('reply-modal-error').textContent = '';

    replyAttachments = [];
    renderReplyAttachmentsList();

    const editor = document.getElementById('reply-body-editor');
    if (editor) {
        const safeName = escapeHtmlBasic(name || '');
        const safeQuote = escapeHtmlBasic(rawBody || '').replace(/\n/g, '<br>');
        editor.innerHTML = `<p>שלום ${safeName},</p><p><br></p><p>בהמשך להודעתך באתר:</p><blockquote>${safeQuote}</blockquote><p>בברכה,<br><strong>ישיבת בית הלוי</strong></p>`;
    }

    const fallbackLink = document.getElementById('reply-gmail-fallback-link');
    if (fallbackLink) {
        const shortExcerpt = (rawBody || '').length > 300 ? rawBody.slice(0, 300) + '...' : (rawBody || '');
        const mailBody = encodeURIComponent(`שלום ${name || ''},\n\nבהמשך להודעתך באתר:\n"${shortExcerpt}"\n\n---\nישיבת בית הלוי`);
        fallbackLink.href = `https://mail.google.com/mail/?view=cm&fs=1&authuser=${encodeURIComponent(REPLY_FROM_EMAIL)}&to=${encodeURIComponent(to)}&su=${encodeURIComponent(subject)}&body=${mailBody}`;
    }

    modal.style.display = 'flex';
}

function closeReplyModal() {
    const modal = document.getElementById('reply-message-modal');
    if (modal) modal.style.display = 'none';
}

async function handleSendReplySubmit(e) {
    e.preventDefault();
    const errEl = document.getElementById('reply-modal-error');
    const submitBtn = document.getElementById('send-reply-submit-btn');
    if (errEl) errEl.textContent = '';

    const to = (document.getElementById('reply-to-input')?.value || '').trim();
    const subject = (document.getElementById('reply-subject-input')?.value || '').trim();
    const editor = document.getElementById('reply-body-editor');
    const rawHtml = editor ? editor.innerHTML : '';
    const cleanInnerHtml = (typeof window !== 'undefined' && window.DOMPurify)
        ? window.DOMPurify.sanitize(rawHtml, { FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed'] })
        : rawHtml;
    const plainText = (editor ? (editor.innerText || editor.textContent || '') : '').trim();

    if (!to || !plainText) {
        if (errEl) errEl.textContent = 'יש למלא כתובת נמען ותוכן לתשובה.';
        return;
    }

    const htmlBody = `<div dir="rtl" style="font-family: Arial, Helvetica, sans-serif; font-size: 15px; line-height: 1.65; color: #1e293b; text-align: right;">${cleanInnerHtml}</div>`;

    if (submitBtn) submitBtn.disabled = true;
    showStatus(`שולח מייל מ-${REPLY_FROM_EMAIL}...`, 50);
    try {
        const res = await window.fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: 'replyToMessage',
                ...getAppsScriptAuth(),
                to,
                subject,
                body: plainText,
                htmlBody,
                attachments: replyAttachments.map(({ name, mimeType, base64 }) => ({ name, mimeType, base64 }))
            })
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
            throw new Error(data.error || 'שליחת המייל נכשלה');
        }
        logEvent(`שלח תשובה במייל אל ${to}`, 'messages');
        closeReplyModal();
        showStatus(`התשובה נשלחה בהצלחה מ-${REPLY_FROM_EMAIL}! ✅`, 100);
        setTimeout(hideStatus, 1800);
        loadAndRenderMessages();
    } catch (err) {
        hideStatus();
        if (errEl) errEl.textContent = err.message || 'שגיאה בשליחת המייל';
    } finally {
        if (submitBtn) submitBtn.disabled = false;
    }
}
