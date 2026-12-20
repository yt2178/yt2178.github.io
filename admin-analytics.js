/**
 * admin-analytics.js - מודול אנליטיקס וסטטיסטיקות לוח בקרה
 * כולל אינטגרציה עם:
 * 1. OneSignal REST API (דרך שרת Apps Script - מאובטח)
 * 2. Google Search Console API (באמצעות Google OAuth Access Token)
 * 3. Bing Webmaster Tools API (באמצעות Apps Script / מפתח API מקומי)
 */

import { APPS_SCRIPT_URL, getAppsScriptAuth, googleLogin, hasCachedGoogleToken, showStatus, hideStatus } from './admin-core.js';

// Cache נתונים
let oneSignalDataCache = null;
let gscDataCache = null;
let gscPreviousDataCache = null;
let bingDataCache = null;

const ANALYTICS_SNAPSHOT_KEY = 'bh_analytics_snapshot_v1';
const analyticsState = {
    osConnected: false,
    gscConnected: false,
    bingConnected: false,
    osSubs: null,
    gscClicks: null,
    gscImpressions: null
};

function readSnapshot() {
    try {
        return JSON.parse(localStorage.getItem(ANALYTICS_SNAPSHOT_KEY) || '{}');
    } catch {
        return {};
    }
}

function saveSnapshotMetric(key, val) {
    if (typeof val !== 'number' || Number.isNaN(val)) return;
    try {
        const snap = readSnapshot();
        snap[key] = val;
        snap.updatedAt = new Date().toISOString();
        localStorage.setItem(ANALYTICS_SNAPSHOT_KEY, JSON.stringify(snap));
    } catch { /* ignore */ }
}

function formatTrend(currentVal, prevVal) {
    if (typeof currentVal !== 'number' || typeof prevVal !== 'number' || Number.isNaN(prevVal)) {
        return { text: 'מדידה ראשונה', dir: 'flat' };
    }
    const diff = currentVal - prevVal;
    if (diff === 0) {
        return { text: `ללא שינוי (היה ${prevVal.toLocaleString()})`, dir: 'flat' };
    }
    const pct = prevVal > 0 ? Math.round((diff / prevVal) * 100) : 100;
    const arrow = diff > 0 ? '▲' : '▼';
    const sign = diff > 0 ? '+' : '';
    return {
        text: `${arrow} ${sign}${pct}% (היה ${prevVal.toLocaleString()})`,
        dir: diff > 0 ? 'up' : 'down'
    };
}

function applyTrendToEls(sublineId, pillId, currentVal, prevVal) {
    const { text, dir } = formatTrend(currentVal, prevVal);
    const subEl = sublineId ? document.getElementById(sublineId) : null;
    if (subEl) {
        subEl.textContent = text;
        subEl.className = `trend-subline ${dir}`;
    }
    const pillEl = pillId ? document.getElementById(pillId) : null;
    if (pillEl) {
        pillEl.textContent = text;
        pillEl.className = `trend-pill trend-${dir}`;
    }
}

function updateOverviewSummary() {
    const connected = [analyticsState.gscConnected, analyticsState.osConnected, analyticsState.bingConnected].filter(Boolean).length;
    const countEl = document.getElementById('ov-connected-count');
    const detailEl = document.getElementById('ov-connected-detail');
    const badgeEl = document.getElementById('overview-health-badge');
    const subtitleEl = document.getElementById('ov-summary-subtitle');
    const updatedEl = document.getElementById('ov-last-updated');

    if (countEl) countEl.textContent = `${connected} / 3`;
    if (detailEl) {
        const names = [];
        if (analyticsState.gscConnected) names.push('Google');
        if (analyticsState.osConnected) names.push('OneSignal');
        if (analyticsState.bingConnected) names.push('Bing');
        detailEl.textContent = names.length ? names.join(' • ') : 'ממתין לחיבור';
        detailEl.className = `trend-pill ${connected > 0 ? 'trend-up' : 'trend-flat'}`;
    }
    if (badgeEl) {
        if (connected === 3) {
            badgeEl.textContent = 'מצוין — כל המערכות מחוברות ✓';
            badgeEl.className = 'trend-pill trend-up';
        } else if (connected >= 1) {
            badgeEl.textContent = `פעיל (${connected} מתוך 3 מחוברים)`;
            badgeEl.className = 'trend-pill trend-up';
        } else {
            badgeEl.textContent = 'דורש חיבור ראשוני';
            badgeEl.className = 'trend-pill trend-flat';
        }
    }
    if (subtitleEl) {
        subtitleEl.textContent = analyticsState.gscConnected
            ? `האתר צבר ${analyticsState.gscClicks?.toLocaleString() || 0} קליקים ו-${analyticsState.gscImpressions?.toLocaleString() || 0} חשיפות בגוגל ב-28 הימים האחרונים.`
            : 'תמונת מצב מרוכזת של חשיפות האתר במנועי החיפוש ומנויי ההתראות.';
    }
    if (updatedEl) {
        updatedEl.textContent = `עודכן: ${new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}`;
    }
}

/**
 * טעינת נתוני OneSignal
 */
export async function loadOneSignalStats(forceRefresh = false) {
    const subscribersCountEl = document.getElementById('os-subscribers-count');
    const messagableCountEl = document.getElementById('os-messagable-count');
    const lastSentListEl = document.getElementById('os-notifications-list');
    const statusNoteEl = document.getElementById('os-status-note');

    if (!subscribersCountEl || !messagableCountEl) return;

    if (!forceRefresh && oneSignalDataCache) {
        renderOneSignalData(oneSignalDataCache);
        return;
    }

    subscribersCountEl.textContent = 'טוען...';
    messagableCountEl.textContent = 'טוען...';
    if (lastSentListEl) lastSentListEl.innerHTML = '<li class="analytics-loading-item">טוען נתונים מ-OneSignal...</li>';

    try {
        const localRestKey = sessionStorage.getItem('onesignal_rest_key') || localStorage.getItem('onesignal_rest_key') || '';
        const res = await window.fetch(APPS_SCRIPT_URL, {
            method: 'POST',
            body: JSON.stringify({
                action: 'getOneSignalStats',
                ...getAppsScriptAuth(),
                restKey: localRestKey
            })
        });

        if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
        const data = await res.json();

        if (data.success) {
            oneSignalDataCache = data;
            renderOneSignalData(data);
            if (statusNoteEl) statusNoteEl.textContent = 'עודכן זה עתה ✓';
        } else {
            throw new Error(data.error || 'שגיאה בקבלת נתונים מ-Apps Script');
        }
    } catch (err) {
        console.warn('OneSignal stats fetch failed:', err);
        subscribersCountEl.textContent = '-';
        messagableCountEl.textContent = '-';
        if (lastSentListEl) {
            lastSentListEl.innerHTML = `
                <li style="padding:10px 0; font-size:0.85rem; color:#555;">
                    <div style="color:#e74c3c; margin-bottom:8px;">
                        <i class="fas fa-exclamation-circle"></i> טרם הוגדר מפתח OneSignal REST API ב-Apps Script.
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <div class="password-field-wrapper" style="flex:1;">
                            <input type="password" id="os-rest-key-input" placeholder="הזן OneSignal REST API Key" class="premium-input" style="width:100%; font-size:0.8rem; padding:6px 10px;">
                            <i class="fas fa-eye toggle-password" data-target="os-rest-key-input" title="הצג / הסתר"></i>
                        </div>
                        <button id="save-os-key-btn" type="button" class="premium-btn small" style="background-color:#2980b9;">שמור בשרת</button>
                    </div>
                    <small style="color:#888; display:block; margin-top:6px;">המפתח יישמר ב-Apps Script עבור כל המנהלים.</small>
                </li>`;
            document.getElementById('save-os-key-btn')?.addEventListener('click', async () => {
                const key = document.getElementById('os-rest-key-input')?.value?.trim();
                if (!key) return;
                sessionStorage.setItem('onesignal_rest_key', key);
                try {
                    await window.fetch(APPS_SCRIPT_URL, {
                        method: 'POST',
                        body: JSON.stringify({
                            action: 'saveAnalyticsKeys',
                            ...getAppsScriptAuth(),
                            oneSignalRestKey: key
                        })
                    });
                } catch { /* fallback to sessionStorage */ }
                loadOneSignalStats(true);
            });
        }
        if (statusNoteEl) statusNoteEl.textContent = 'לא מחובר';
        analyticsState.osConnected = false;
        updateOverviewSummary();
    }
}

function renderOneSignalData(data) {
    const subscribersCountEl = document.getElementById('os-subscribers-count');
    const messagableCountEl = document.getElementById('os-messagable-count');
    const lastSentListEl = document.getElementById('os-notifications-list');

    const app = data.app || {};
    const notifications = data.notifications || [];

    const total = app.players ?? app.player_count ?? '-';
    const messagable = app.messagable_players ?? app.players ?? app.player_count ?? '-';

    if (subscribersCountEl) subscribersCountEl.textContent = typeof total === 'number' ? total.toLocaleString() : total;
    if (messagableCountEl) messagableCountEl.textContent = typeof messagable === 'number' ? messagable.toLocaleString() : messagable;

    const snap = readSnapshot();
    if (typeof total === 'number') {
        analyticsState.osConnected = true;
        analyticsState.osSubs = total;
        const ovOsEl = document.getElementById('ov-os-subs');
        if (ovOsEl) ovOsEl.textContent = total.toLocaleString();
        applyTrendToEls('os-subscribers-trend', 'ov-os-subs-trend', total, snap.osSubs);
        saveSnapshotMetric('osSubs', total);
    }
    if (typeof messagable === 'number') {
        applyTrendToEls('os-messagable-trend', null, messagable, snap.osMessagable);
        saveSnapshotMetric('osMessagable', messagable);
    }
    updateOverviewSummary();

    if (lastSentListEl) {
        lastSentListEl.innerHTML = '';
        if (notifications.length === 0) {
            lastSentListEl.innerHTML = '<li style="color:#777; padding:8px 0;">לא נשלחו התראות לאחרונה</li>';
            return;
        }

        notifications.slice(0, 5).forEach(notif => {
            const li = document.createElement('li');
            li.className = 'analytics-list-item';

            const title = (notif.headings && (notif.headings.he || notif.headings.en)) || 'התראה ללא כותרת';
            const sentAt = notif.queued_at ? new Date(notif.queued_at * 1000).toLocaleDateString('he-IL', {
                month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
            }) : '-';
            const successful = notif.successful ?? 0;
            const converted = notif.converted ?? 0;

            li.innerHTML = `
                <div style="flex:1;">
                    <strong style="display:block; color:#2c3e50; font-size:0.95rem;">${escapeHtml(title)}</strong>
                    <span style="font-size:0.8rem; color:#7f8c8d;">${sentAt}</span>
                </div>
                <div style="text-align:left; font-size:0.85rem; display:flex; gap:12px;">
                    <span title="נמסר בהצלחה"><i class="fas fa-check-circle" style="color:#27ae60;"></i> ${successful}</span>
                    <span title="הקלקות"><i class="fas fa-mouse-pointer" style="color:#2980b9;"></i> ${converted}</span>
                </div>
            `;
            lastSentListEl.appendChild(li);
        });
    }
}

/**
 * טעינת נתוני Google Search Console
 */
export async function loadSearchConsoleStats(forceRefresh = false) {
    const clicksEl = document.getElementById('gsc-clicks-count');
    const impressionsEl = document.getElementById('gsc-impressions-count');
    const ctrEl = document.getElementById('gsc-ctr-val');
    const positionEl = document.getElementById('gsc-pos-val');
    const pagesListEl = document.getElementById('gsc-pages-list');
    const statusNoteEl = document.getElementById('gsc-status-note');

    if (!clicksEl || !impressionsEl) return;

    if (!forceRefresh && gscDataCache) {
        renderGscData(gscDataCache);
        return;
    }

    clicksEl.textContent = 'טוען...';
    impressionsEl.textContent = 'טוען...';
    if (ctrEl) ctrEl.textContent = '...';
    if (positionEl) positionEl.textContent = '...';
    if (pagesListEl) pagesListEl.innerHTML = '<li class="analytics-loading-item">טוען נתונים מ-Search Console...</li>';

    try {
        // 1. נסה תחילה למשוך דרך שרת Apps Script (ללא חלון התחברות קופץ)
        if (APPS_SCRIPT_URL) {
            try {
                const scriptRes = await window.fetch(APPS_SCRIPT_URL, {
                    method: 'POST',
                    body: JSON.stringify({
                        action: 'getSearchConsoleStats',
                        ...getAppsScriptAuth()
                    })
                });
                if (scriptRes.ok) {
                    const scriptJson = await scriptRes.json();
                    if (scriptJson.success && scriptJson.data) {
                        gscDataCache = scriptJson.data;
                        gscPreviousDataCache = scriptJson.previousData || null;
                        renderGscData(scriptJson.data, gscPreviousDataCache);
                        if (statusNoteEl) statusNoteEl.textContent = '28 ימים אחרונים ✓';
                        return;
                    }
                }
            } catch (scriptErr) {
                console.warn('Apps Script GSC fallback to browser OAuth:', scriptErr);
            }
        }

        if (!forceRefresh && !hasCachedGoogleToken()) {
            clicksEl.textContent = '-';
            impressionsEl.textContent = '-';
            if (ctrEl) ctrEl.textContent = '-';
            if (positionEl) positionEl.textContent = '-';
            if (statusNoteEl) statusNoteEl.textContent = 'דורש התחברות לגוגל';
            if (pagesListEl) {
                pagesListEl.innerHTML = `
                    <li style="padding:10px 0; text-align:center;">
                        <p style="color:#64748b; font-size:0.88rem; margin:0 0 10px;">
                            לצפייה בנתוני Google Search Console יש לאשר התחברות חד־פעמית לחשבון גוגל המנהל את האתר.
                        </p>
                        <button type="button" id="gsc-connect-btn" class="premium-btn small" style="background-color:#2980b9;">
                            <i class="fab fa-google"></i> התחבר ל-Search Console
                        </button>
                    </li>`;
                document.getElementById('gsc-connect-btn')?.addEventListener('click', () => loadSearchConsoleStats(true));
            }
            return;
        }

        const token = await googleLogin();
        if (!token) throw new Error('נדרשת התחברות לחשבון גוגל');

        // תאריכים: 28 ימים אחרונים
        const today = new Date();
        const end = new Date(today);
        end.setDate(today.getDate() - 2); // נתוני GSC מתעכבים ביומיים
        const start = new Date(end);
        start.setDate(end.getDate() - 28);

        const formatDate = d => d.toISOString().split('T')[0];
        // ננסה את כל צורות הרישום האפשריות של הנכס ב-Google Search Console
        const candidateSites = [
            "https://yt2178.github.io/",
            "https://yt2178.github.io/Beit-Halevi/",
            "https://yt2178.github.io",
            "sc-domain:yt2178.github.io"
        ];

        let response = null;
        let successData = null;
        let lastErrorMsg = '';

        for (const site of candidateSites) {
            try {
                const encodedSite = encodeURIComponent(site);
                const queryUrl = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodedSite}/searchAnalytics/query`;
                const res = await window.fetch(queryUrl, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        startDate: formatDate(start),
                        endDate: formatDate(end),
                        dimensions: ['page'],
                        rowLimit: 5
                    })
                });

                if (res.ok) {
                    successData = await res.json();
                    response = res;
                    console.log("GSC matched verified property:", site);
                    break;
                } else {
                    const errBody = await res.json().catch(() => ({}));
                    lastErrorMsg = errBody.error?.message || `HTTP ${res.status}`;
                    console.warn(`GSC check failed for ${site}:`, res.status, lastErrorMsg);
                }
            } catch (err) {
                lastErrorMsg = err.message;
            }
        }

        if (!response || !response.ok) {
            throw new Error(`שגיאת הרשאה (${lastErrorMsg}): ודא שהתחברת לחשבון גוגל המנהל את האתר ואישרת הרשאת Search Console`);
        }

        const data = successData;
        gscDataCache = data;
        renderGscData(data);
        if (statusNoteEl) statusNoteEl.textContent = '28 ימים אחרונים ✓';
    } catch (err) {
        console.warn('GSC stats fetch failed:', err);
        clicksEl.textContent = '-';
        impressionsEl.textContent = '-';
        if (ctrEl) ctrEl.textContent = '-';
        if (positionEl) positionEl.textContent = '-';
        if (pagesListEl) {
            pagesListEl.innerHTML = `
                <li style="color:#e67e22; padding:8px 0; font-size:0.88rem;">
                    <i class="fas fa-info-circle"></i> ${escapeHtml(err.message || 'התחבר עם חשבון גוגל המנהל את Search Console כדי לצפות בנתונים')}.
                </li>`;
        }
        if (statusNoteEl) statusNoteEl.textContent = 'דורש התחברות/הרשאה';
    }
}

function renderGscData(data, previousData = gscPreviousDataCache) {
    const clicksEl = document.getElementById('gsc-clicks-count');
    const impressionsEl = document.getElementById('gsc-impressions-count');
    const ctrEl = document.getElementById('gsc-ctr-val');
    const positionEl = document.getElementById('gsc-pos-val');
    const pagesListEl = document.getElementById('gsc-pages-list');

    const rows = data.rows || [];
    let totalClicks = 0;
    let totalImpressions = 0;
    let totalCtrSum = 0;
    let totalPosSum = 0;

    rows.forEach(r => {
        totalClicks += r.clicks || 0;
        totalImpressions += r.impressions || 0;
        totalCtrSum += (r.ctr || 0) * (r.impressions || 1);
        totalPosSum += (r.position || 0) * (r.impressions || 1);
    });

    const avgCtr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) + '%' : '0%';
    const avgPos = totalImpressions > 0 ? (totalPosSum / totalImpressions).toFixed(1) : '-';

    if (clicksEl) clicksEl.textContent = totalClicks.toLocaleString();
    if (impressionsEl) impressionsEl.textContent = totalImpressions.toLocaleString();
    if (ctrEl) ctrEl.textContent = avgCtr;
    if (positionEl) positionEl.textContent = avgPos;

    // השוואה מול 28 הימים הקודמים (או מול המדידה השמורה הקודמת)
    const snap = readSnapshot();
    let prevClicks = snap.gscClicks;
    let prevImpressions = snap.gscImpressions;
    if (previousData && Array.isArray(previousData.rows)) {
        prevClicks = previousData.rows.reduce((s, r) => s + (r.clicks || 0), 0);
        prevImpressions = previousData.rows.reduce((s, r) => s + (r.impressions || 0), 0);
    }
    analyticsState.gscConnected = true;
    analyticsState.gscClicks = totalClicks;
    analyticsState.gscImpressions = totalImpressions;
    const ovClicks = document.getElementById('ov-gsc-clicks');
    const ovImp = document.getElementById('ov-gsc-impressions');
    if (ovClicks) ovClicks.textContent = totalClicks.toLocaleString();
    if (ovImp) ovImp.textContent = totalImpressions.toLocaleString();
    applyTrendToEls('gsc-clicks-trend', 'ov-gsc-clicks-trend', totalClicks, prevClicks);
    applyTrendToEls('gsc-impressions-trend', 'ov-gsc-impressions-trend', totalImpressions, prevImpressions);
    saveSnapshotMetric('gscClicks', totalClicks);
    saveSnapshotMetric('gscImpressions', totalImpressions);
    updateOverviewSummary();

    if (pagesListEl) {
        pagesListEl.innerHTML = '';
        if (rows.length === 0) {
            pagesListEl.innerHTML = '<li style="color:#777; padding:8px 0;">אין עדיין נתוני חשיפות לתקופה זו</li>';
            return;
        }

        rows.forEach(row => {
            const li = document.createElement('li');
            li.className = 'analytics-list-item';
            const pagePath = row.keys ? row.keys[0].replace('https://yt2178.github.io', '') || '/' : '/';

            li.innerHTML = `
                <div style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; direction:ltr; text-align:right;">
                    <strong style="color:#1a4b84; font-size:0.9rem;" title="${escapeHtml(row.keys[0])}">${escapeHtml(pagePath)}</strong>
                </div>
                <div style="text-align:left; font-size:0.85rem; display:flex; gap:12px; margin-right:10px;">
                    <span title="קליקים"><i class="fas fa-mouse-pointer" style="color:#27ae60;"></i> ${row.clicks || 0}</span>
                    <span title="חשיפות"><i class="fas fa-eye" style="color:#2980b9;"></i> ${row.impressions || 0}</span>
                    <span title="מיקום ממוצע"><i class="fas fa-chart-line" style="color:#8e44ad;"></i> ${(row.position || 0).toFixed(1)}</span>
                </div>
            `;
            pagesListEl.appendChild(li);
        });
    }
}

/**
 * טעינת נתוני Bing Webmaster Tools
 */
export async function loadBingStats(forceRefresh = false) {
    const clicksEl = document.getElementById('bing-clicks-count');
    const impressionsEl = document.getElementById('bing-impressions-count');
    const queriesListEl = document.getElementById('bing-queries-list');
    const statusNoteEl = document.getElementById('bing-status-note');

    if (!clicksEl || !impressionsEl) return;

    if (!forceRefresh && bingDataCache) {
        renderBingData(bingDataCache);
        return;
    }

    clicksEl.textContent = 'טוען...';
    impressionsEl.textContent = 'טוען...';
    if (queriesListEl) queriesListEl.innerHTML = '<li class="analytics-loading-item">טוען נתונים מ-Bing...</li>';

    const localApiKey = sessionStorage.getItem('bing_webmaster_api_key') || '';

    const bingCandidateSites = [
        "https://yt2178.github.io/",
        "https://yt2178.github.io",
        "https://yt2178.github.io/Beit-Halevi/",
        "https://yt2178.github.io/Beit-Halevi"
    ];

    let successBingData = null;
    let lastBingError = '';

    for (const siteUrl of bingCandidateSites) {
        try {
            const res = await window.fetch(APPS_SCRIPT_URL, {
                method: 'POST',
                body: JSON.stringify({
                    action: 'getBingStats',
                    ...getAppsScriptAuth(),
                    bingApiKey: localApiKey,
                    siteUrl: siteUrl
                })
            });

            if (res.ok) {
                const data = await res.json();
                if (data.success && data.d) {
                    successBingData = data.d;
                    console.log("Bing matched site URL:", siteUrl);
                    break;
                } else if (data.error) {
                    lastBingError = data.error;
                }
            }
        } catch (err) {
            lastBingError = err.message;
        }
    }

    if (successBingData) {
        bingDataCache = successBingData;
        renderBingData(successBingData);
        if (statusNoteEl) statusNoteEl.textContent = 'עודכן זה עתה ✓';
    } else {
        console.warn('Bing stats fetch failed for all candidates:', lastBingError);
        clicksEl.textContent = '-';
        impressionsEl.textContent = '-';
        if (queriesListEl) {
            queriesListEl.innerHTML = `
                <li style="padding:10px 0; font-size:0.85rem; color:#555;">
                    <div style="margin-bottom:8px;">
                        <i class="fas fa-key" style="color:#f39c12;"></i> <strong>חיבור מפתח Bing Webmaster API:</strong>
                    </div>
                    <div style="display:flex; gap:6px; align-items:center;">
                        <div class="password-field-wrapper" style="flex:1;">
                            <input type="password" id="bing-api-key-input" placeholder="הזן מפתח API של Bing" class="premium-input" style="width:100%; font-size:0.8rem; padding:6px 10px;" value="${escapeHtml(localApiKey)}">
                            <i class="fas fa-eye toggle-password" data-target="bing-api-key-input" title="הצג / הסתר"></i>
                        </div>
                        <button id="save-bing-key-btn" class="premium-btn small" style="background-color:#2980b9;">שמור</button>
                    </div>
                    <small style="color:#888; display:block; margin-top:6px;">ניתן להפיק מפתח ב-Bing Webmasters > Settings > API Access</small>
                    ${lastBingError ? `<div style="color:#e67e22; font-size:0.8rem; margin-top:5px;"><i class="fas fa-info-circle"></i> שגיאה: ${escapeHtml(lastBingError)}</div>` : ''}
                </li>`;
            
            document.getElementById('save-bing-key-btn')?.addEventListener('click', async () => {
                const key = document.getElementById('bing-api-key-input')?.value?.trim();
                if (key) {
                    sessionStorage.setItem('bing_webmaster_api_key', key);
                    try {
                        await window.fetch(APPS_SCRIPT_URL, {
                            method: 'POST',
                            body: JSON.stringify({
                                action: 'saveAnalyticsKeys',
                                ...getAppsScriptAuth(),
                                bingApiKey: key
                            })
                        });
                    } catch { /* fallback to sessionStorage */ }
                    loadBingStats(true);
                }
            });
        }
        if (statusNoteEl) statusNoteEl.textContent = localApiKey ? 'שגיאת מפתח/אתר' : 'דרוש מפתח';
        analyticsState.bingConnected = false;
        updateOverviewSummary();
    }
}

function renderBingData(rows) {
    const clicksEl = document.getElementById('bing-clicks-count');
    const impressionsEl = document.getElementById('bing-impressions-count');
    const queriesListEl = document.getElementById('bing-queries-list');

    let totalClicks = 0;
    let totalImpressions = 0;

    if (Array.isArray(rows)) {
        rows.forEach(r => {
            totalClicks += r.Clicks || 0;
            totalImpressions += r.Impressions || 0;
        });
    }

    if (clicksEl) clicksEl.textContent = totalClicks.toLocaleString();
    if (impressionsEl) impressionsEl.textContent = totalImpressions.toLocaleString();

    const snap = readSnapshot();
    analyticsState.bingConnected = true;
    applyTrendToEls('bing-clicks-trend', null, totalClicks, snap.bingClicks);
    applyTrendToEls('bing-impressions-trend', null, totalImpressions, snap.bingImpressions);
    saveSnapshotMetric('bingClicks', totalClicks);
    saveSnapshotMetric('bingImpressions', totalImpressions);
    updateOverviewSummary();

    if (queriesListEl) {
        queriesListEl.innerHTML = '';
        if (!Array.isArray(rows) || rows.length === 0) {
            queriesListEl.innerHTML = '<li style="color:#777; padding:8px 0;">אין עדיין נתוני חיפוש מ-Bing</li>';
            return;
        }

        rows.slice(0, 5).forEach(row => {
            const li = document.createElement('li');
            li.className = 'analytics-list-item';
            const pos = row.AvgClickPosition ? (row.AvgClickPosition / 10).toFixed(1) : '-';

            li.innerHTML = `
                <div style="flex:1;">
                    <strong style="color:#2c3e50; font-size:0.9rem;">${escapeHtml(row.Query || 'כללי')}</strong>
                </div>
                <div style="text-align:left; font-size:0.85rem; display:flex; gap:12px;">
                    <span title="קליקים"><i class="fas fa-mouse-pointer" style="color:#27ae60;"></i> ${row.Clicks || 0}</span>
                    <span title="חשיפות"><i class="fas fa-eye" style="color:#2980b9;"></i> ${row.Impressions || 0}</span>
                    <span title="מיקום"><i class="fas fa-chart-line" style="color:#8e44ad;"></i> ${pos}</span>
                </div>
            `;
            queriesListEl.appendChild(li);
        });
    }
}

/**
 * רענון כל הנתונים
 */
export async function refreshAllAnalytics() {
    showStatus('מרענן נתוני אנליטיקס...', 40);
    try {
        await Promise.allSettled([
            loadOneSignalStats(true),
            loadSearchConsoleStats(true),
            loadBingStats(true)
        ]);
        showStatus('הנתונים עודכנו בהצלחה!', 100);
        setTimeout(hideStatus, 1200);
    } catch (e) {
        hideStatus();
    }
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
