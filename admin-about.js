// ============================================================
// admin-about.js - אודות האתר, היסטוריית גרסאות והודעת עדכונים חד-פעמית
// ============================================================

export const CURRENT_RELEASE_VERSION = 'v1.0.36';
export const WHATS_NEW_STORAGE_KEY = 'admin_seen_release_version';

export const WHATS_NEW_ITEMS = [
    {
        icon: 'fas fa-envelope-open-text',
        title: 'שליחת תשובות מעוצבות וצירוף קבצים',
        desc: 'כעת אפשר לעצב הודעות מייל (הדגשה, צבעים, רשימות וקישורים) ולצרף תמונות ומסמכים ישירות מתוך האתר.'
    },
    {
        icon: 'fas fa-comments',
        title: 'מעקב אחרי תגובות והתכתבויות',
        desc: 'תשובות שנשלחו מהאתר ותגובות חוזרות של הפונים מוצגות כשרשור מסודר מתחת לכל הודעה.'
    },
    {
        icon: 'fas fa-palette',
        title: 'עיצוב מחודש ומצב כהה משופר',
        desc: 'שדרוג הנראות של דפי הניהול, ההגדרות, הגלריה, הידיעות, המשתמשים וציר הזמן של הפעולות.'
    },
    {
        icon: 'fas fa-circle-info',
        title: 'מדור "אודות האתר" חדש',
        desc: 'נוספה קטגוריה ייעודית בלוח הבקרה עם מידע על האתר והיסטוריית השינויים המלאה מאז הקמתו.'
    }
];

export const SITE_CHANGELOG = [
    {
        version: 'גרסה 1.0.36',
        date: 'סוף דצמבר 2026',
        badge: 'חדש',
        title: 'מערכת הודעות ומיילים מתקדמת + עמוד אודות',
        items: [
            'הוספת עורך טקסט מעוצב לשליחת תשובות במייל (הדגשה, קו תחתון, צבעים, רשימות, קישורים ויישור לימין).',
            'אפשרות לצרף עד 5 קבצים (תמונות, PDF ומסמכים) ישירות מתוך חלון התשובה באתר.',
            'הצגת שרשור ההתכתבות (תשובות שנשלחו ותגובות שהתקבלו במייל) מתחת לכל פנייה באתר.',
            'שמירת גיליון ההודעות כפרטי ומאובטח כך שהמידע נטען אך ורק דרך פאנל הניהול.',
            'הוספת קטגוריית "אודות האתר" והודעת עדכונים קופצת בכניסה הראשונה לאחר שדרוג.'
        ]
    },
    {
        version: 'גרסה 1.0.35',
        date: 'אמצע–סוף דצמבר 2026',
        badge: '',
        title: 'שדרוג עיצוב פאנל הניהול, מצב כהה וניהול משתמשים מתקדם',
        items: [
            'עיצוב מחדש של דפי ניהול הידיעות, הגלריה, ההגדרות, המשתמשים והיסטוריית הפעולות (כציר זמן ברור).',
            'שיפור מלא של מצב כהה (Dark Mode) והוספת כפתור עין להצגת/הסתרת סיסמה בכל שדות הסיסמה.',
            'שליחת תשובות במייל ישירות מכתובת בית הלוי (beit.halevi.6@gmail.com) בלי צורך לפתוח את תיבת המייל.',
            'אפשרות להגדיר סיסמה זמנית למשתמשים חדשים עם בקשת החלפת סיסמה אוטומטית בכניסה הראשונה.',
            'קביעה מדויקת אילו פעולות כל מנהל משנה יוכל לראות בהיסטוריית הפעולות.'
        ]
    },
    {
        version: 'גרסאות 1.0.33 – 1.0.34',
        date: 'תחילת–אמצע דצמבר 2026',
        badge: '',
        title: 'כניסה קלה למנהלי משנה, סטטיסטיקות אתר וחוויית עבודה מהירה',
        items: [
            'מסך כניסה נפרד ופשוט למנהלי משנה עם שם משתמש וסיסמה, עם שמירת הנתונים בצד השרת המאובטח.',
            'מסך "אנליטיקס וחיפוש" משודרג להצגת נתוני צפיות מ-Google, Bing והתראות עם השוואת מגמות.',
            'חיווי התקדמות באחוזים בעת העלאת תמונות וטעינת הודעות, ומניעת שליחות כפולות בטפסים.',
            'חיבור כפתור עדכון מהיר למנועי חיפוש (IndexNow) ותיקון הורדת תמונות ישירה מהגלריה.'
        ]
    },
    {
        version: 'גרסאות 1.0.28 – 1.0.32',
        date: 'נובמבר 2026',
        badge: '',
        title: 'מעבר לכתובת ראשית אחת ושיפורי חיפוש בגוגל',
        items: [
            'איחוד האתר ופאנל הניהול למאגר אחד מרכזי בכתובת https://yt2178.github.io/ לפשטות ויציבות.',
            'הפניה אוטומטית של קישורים ישנים לכתובת הראשית של האתר.',
            'שיפור מפת האתר, תגיות קידום בגוגל והוספת קובץ מידע למנועי בינה מלאכותית (llms.txt).'
        ]
    },
    {
        version: 'גרסאות 1.0.15 – 1.0.27',
        date: 'אביב–קיץ 2026',
        badge: '',
        title: 'התראות למנויים, אפליקציה לנייד ומסך משימות',
        items: [
            'התאמת האתר להתקנה כאפליקציה בנייד (PWA) ושיפור מהירות הטעינה.',
            'הוספת מערכת שליחת התראות (Push) לעדכונים חשובים מהישיבה.',
            'פתיחת מסך "משימות מנהלים" לניהול משימות לביצוע ושיפורים באתר.',
            'הוספת עורך טקסטים, צבעים ועיצוב האתר מתוך פאנל הניהול, ותמיכה במצב כהה.'
        ]
    },
    {
        version: 'גרסאות 1.0.0 – 1.0.14',
        date: 'נובמבר 2025 – תחילת 2026',
        badge: '',
        title: 'הקמת אתר ישיבת בית הלוי ופאנל הניהול',
        items: [
            'הקמת האתר הציבורי של ישיבת בית הלוי: חדשות ועדכונים, גלריית תמונות, זמני היום וטופס יצירת קשר.',
            'בניית פאנל ניהול עצמאי בעברית להעלאת ידיעות, ניהול אלבומי תמונות, צפייה בהודעות מהאתר ותיעוד היסטוריית פעולות.'
        ]
    }
];

export function renderAboutSection() {
    const infoGrid = document.getElementById('about-site-info');
    if (infoGrid && infoGrid.childElementCount === 0) {
        const infoItems = [
            { icon: 'fas fa-globe', label: 'כתובת האתר הציבורי', value: 'https://yt2178.github.io', isLtr: true },
            { icon: 'fas fa-code-branch', label: 'גרסת מערכת נוכחית', value: CURRENT_RELEASE_VERSION, isLtr: true },
            { icon: 'fas fa-envelope', label: 'דוא"ל רשמי של הישיבה', value: 'beit.halevi.6@gmail.com', isLtr: true },
            { icon: 'fas fa-shield-alt', label: 'אבטחה והרשאות', value: 'ניהול ראשי + מנהלי משנה עם הרשאות מותאמות אישית' }
        ];

        infoItems.forEach((item) => {
            const box = document.createElement('div');
            box.className = 'about-info-item';

            const iconWrap = document.createElement('div');
            iconWrap.className = 'about-info-icon';
            const icon = document.createElement('i');
            icon.className = item.icon;
            iconWrap.appendChild(icon);

            const textWrap = document.createElement('div');
            const labelEl = document.createElement('div');
            labelEl.className = 'about-info-label';
            labelEl.textContent = item.label;
            const valueEl = document.createElement('div');
            valueEl.className = 'about-info-value';
            if (item.isLtr) {
                valueEl.dir = 'ltr';
                valueEl.style.textAlign = 'right';
            }
            valueEl.textContent = item.value;

            textWrap.appendChild(labelEl);
            textWrap.appendChild(valueEl);
            box.appendChild(iconWrap);
            box.appendChild(textWrap);
            infoGrid.appendChild(box);
        });
    }

    const listEl = document.getElementById('about-changelog-list');
    if (!listEl || listEl.childElementCount > 0) return;

    SITE_CHANGELOG.forEach((release) => {
        const card = document.createElement('div');
        card.className = 'changelog-version-card';

        const topRow = document.createElement('div');
        topRow.className = 'changelog-version-header';

        const titleWrap = document.createElement('div');
        titleWrap.className = 'changelog-version-title-wrap';

        const verBadge = document.createElement('span');
        verBadge.className = 'changelog-version-badge';
        verBadge.textContent = release.version;
        titleWrap.appendChild(verBadge);

        if (release.badge) {
            const newBadge = document.createElement('span');
            newBadge.className = 'changelog-new-badge';
            newBadge.textContent = release.badge;
            titleWrap.appendChild(newBadge);
        }

        const heading = document.createElement('h4');
        heading.textContent = release.title;
        titleWrap.appendChild(heading);

        const dateSpan = document.createElement('span');
        dateSpan.className = 'changelog-version-date';
        dateSpan.textContent = release.date;

        topRow.appendChild(titleWrap);
        topRow.appendChild(dateSpan);

        const ul = document.createElement('ul');
        ul.className = 'changelog-items-list';
        release.items.forEach((text) => {
            const li = document.createElement('li');
            li.textContent = text;
            ul.appendChild(li);
        });

        card.appendChild(topRow);
        card.appendChild(ul);
        listEl.appendChild(card);
    });
}

function renderWhatsNewModalContent() {
    const listEl = document.getElementById('whats-new-list');
    if (!listEl || listEl.childElementCount > 0) return;

    WHATS_NEW_ITEMS.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'whats-new-item';

        const iconBox = document.createElement('div');
        iconBox.className = 'whats-new-item-icon';
        const icon = document.createElement('i');
        icon.className = item.icon;
        iconBox.appendChild(icon);

        const textBox = document.createElement('div');
        const titleEl = document.createElement('strong');
        titleEl.textContent = item.title;
        const descEl = document.createElement('p');
        descEl.textContent = item.desc;

        textBox.appendChild(titleEl);
        textBox.appendChild(descEl);
        row.appendChild(iconBox);
        row.appendChild(textBox);
        listEl.appendChild(row);
    });
}

export function closeWhatsNewModal() {
    const modal = document.getElementById('whats-new-modal');
    if (modal) modal.style.display = 'none';
    try {
        localStorage.setItem(WHATS_NEW_STORAGE_KEY, CURRENT_RELEASE_VERSION);
    } catch {
        // ignore storage errors
    }
}

export function maybeShowWhatsNewModal() {
    try {
        if (localStorage.getItem(WHATS_NEW_STORAGE_KEY) === CURRENT_RELEASE_VERSION) {
            return;
        }
    } catch {
        return;
    }

    const modal = document.getElementById('whats-new-modal');
    if (!modal) return;
    renderWhatsNewModalContent();
    modal.style.display = 'flex';
}

export function initWhatsNewModalEvents(onGoToAbout) {
    const modal = document.getElementById('whats-new-modal');
    document.getElementById('close-whats-new-modal')?.addEventListener('click', closeWhatsNewModal);
    document.getElementById('dismiss-whats-new-btn')?.addEventListener('click', closeWhatsNewModal);
    document.getElementById('whats-new-go-about-btn')?.addEventListener('click', () => {
        closeWhatsNewModal();
        if (typeof onGoToAbout === 'function') onGoToAbout();
    });
    modal?.addEventListener('click', (e) => {
        if (e.target === modal) closeWhatsNewModal();
    });
}
