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
        title: 'מערכת הודעות ומיילים מתקדמת, עיצוב מחודש ועמוד אודות',
        items: [
            'הוספת עורך טקסט מעוצב לשליחת תשובות במייל (הדגשה, קו תחתון, צבעים, רשימות, קישורים ויישור לימין).',
            'אפשרות לצרף עד 5 קבצים (תמונות, PDF ומסמכים) ישירות מתוך חלון התשובה באתר.',
            'הצגת שרשור ההתכתבות (תשובות שנשלחו ותגובות שהתקבלו במייל) מתחת לכל פנייה באתר.',
            'שמירת גיליון ההודעות כפרטי ומאובטח כך שהמידע נטען אך ורק דרך פאנל הניהול.',
            'שדרוג העיצוב של דפי הגלריה, הידיעות, ההגדרות, המשתמשים, ציר הזמן ומצב הכהה (Dark Mode).',
            'הוספת קטגוריית "אודות האתר" והודעת עדכונים קופצת בכניסה הראשונה לאחר שדרוג.'
        ]
    },
    {
        version: 'גרסה 1.0.35 (עדכון דצמבר)',
        date: '20 בדצמבר 2026',
        badge: '',
        title: 'סיסמאות זמניות, הרשאות היסטוריה ושליחת מייל מהאתר',
        items: [
            'שליחת תשובות במייל ישירות מכתובת בית הלוי (beit.halevi.6@gmail.com) בלי צורך לפתוח את תיבת המייל.',
            'אפשרות להגדיר סיסמה זמנית למשתמשים חדשים עם בקשת החלפת סיסמה אוטומטית בכניסה הראשונה.',
            'קביעה מדויקת אילו פעולות כל מנהל משנה יוכל לראות בהיסטוריית הפעולות.',
            'הוספת כפתור עין להצגת והסתרת סיסמה בכל שדות הסיסמה באתר הניהול.'
        ]
    },
    {
        version: 'גרסה 1.0.35 (אנליטיקס)',
        date: '17 בדצמבר 2026',
        badge: '',
        title: 'שדרוג לוח הסטטיסטיקות והמבט הכללי',
        items: [
            'שדרוג מסך "אנליטיקס וחיפוש" עם כרטיסי סיכום כלליים והשוואת מגמות מול התקופה הקודמת.',
            'הוספת אפשרות לשמור מפתחות חיבור ל-OneSignal ול-Bing ישירות מתוך מסך הניהול בצורה מאובטחת.',
            'שיפור טעינת הגלריה, חיתוך הכותרות והצגת הודעות מרובות שורות.'
        ]
    },
    {
        version: 'גרסה 1.0.35 (ניהול משנה)',
        date: '2–9 בדצמבר 2026',
        badge: '',
        title: 'כניסת מנהלי משנה, אבטחת משתמשים ועדכון מנועי חיפוש',
        items: [
            'הוספת מערכת מנהלי משנה עם כניסה נוחה בשם משתמש וסיסמה והרשאות מותאמות לכל אזור.',
            'העברת נתוני המשתמשים וסטטיסטיקות החיפוש לאחסון מאובטח בצד השרת (Google Apps Script).',
            'הוספת תגית מספר הודעות שלא נקראו על כרטיס ההודעות ובסרגל הנייד.',
            'חיווי אחוזים חי בזמן כיווץ והעלאת תמונות וטעינת הודעות, ומניעת שליחות כפולות בטפסים.',
            'הוספת עדכון מהיר למנועי חיפוש (IndexNow) ותיקון הורדת תמונות ישירה מהגלריה.'
        ]
    },
    {
        version: 'גרסה 1.0.35',
        date: '22–26 בנובמבר 2026',
        badge: '',
        title: 'איחוד לכתובת ראשית אחת ושיפור נוכחות בגוגל ובבינה מלאכותית',
        items: [
            'איחוד האתר ופאנל הניהול למאגר אחד מרכזי בכתובת https://yt2178.github.io לפשטות וליציבות.',
            'הוספת הפניה אוטומטית מקישורים ישנים אל הכתובת הראשית של האתר.',
            'הוספת קובץ מידע ייעודי למנועי בינה מלאכותית (llms.txt) ועדכון מפת האתר.'
        ]
    },
    {
        version: 'גרסה 1.0.34',
        date: '19 בנובמבר 2026',
        badge: '',
        title: 'שיפורי יציבות, קידום אתרים והגדרות SEO',
        items: [
            'שיפור מפת האתר (Sitemap), כתובת קנונית ונתוני קידום בגוגל.',
            'עדכון מנגנון הרענון של האתר (גרסת מטמון SW v66) לטעינה עדכנית יותר.'
        ]
    },
    {
        version: 'גרסה 1.0.33',
        date: '15 בנובמבר 2026',
        badge: '',
        title: 'האצת גלריית התמונות, אבטחה ובדיקות אוטומטיות',
        items: [
            'שדרוג מהירות טעינת התמונות והשלמת אלבומים ותמונות מוקטנות שחסרו בגלריה.',
            'חיבור מנגנון התראות מנויים (OneSignal) לשרת Google Apps Script לפתרון בעיות חיבור.',
            'חיזוק האבטחה בהצגת תכנים והרחבת מערך הבדיקות האוטומטיות של האתר.'
        ]
    },
    {
        version: 'גרסה 1.0.31',
        date: '6–7 בספטמבר 2026',
        badge: '',
        title: 'אייקונים צבעוניים חדשים והתקנה כאפליקציה (PWA)',
        items: [
            'עיצוב סמלים צבעוניים וברורים להתקנת האתר כאפליקציה בנייד ובמחשב.',
            'התאמת סמל הכרטיסייה בדפדפן ותיעוד מלא של יכולות האתר.'
        ]
    },
    {
        version: 'יולי – אוגוסט 2026',
        date: 'יולי–אוגוסט 2026',
        badge: '',
        title: 'מדידת גלישה ושיפור העלאות תמונות במקביל',
        items: [
            'האצת העלאת אלבומי תמונות מרובים על ידי שליחה מקבילית חכמה.',
            'חיבור מערכת מדידת שימוש (Microsoft Clarity) לשיפור חוויית המשתמשים באתר.',
            'עדכוני הגדרות שוטפים וניהול משימות צוות.'
        ]
    },
    {
        version: 'יוני 2026',
        date: 'יוני 2026',
        badge: '',
        title: 'שדרוג קידום בגוגל, מהירות טעינה ואבטחת נתונים',
        items: [
            'שיפור מבנה הנתונים עבור גוגל, הוספת קובץ הנחיות לסריקה ומניעת קפיצות תצוגה בטעינת תמונות.',
            'תיקון סידור האלבומים לפי סדר כרונולוגי והאצת טעינת זמני היום והודעות בניהול.',
            'שמירת שמות המנהלים בהיסטוריית הפעולות והקשחת אבטחת ההתחברות.',
            'שיפור מנגנון התראות הדחיפה (Push) והטעינה של שירותי ההתראות.'
        ]
    },
    {
        version: 'מאי 2026',
        date: 'מאי 2026',
        badge: '',
        title: 'שיפורי ביצועים, ניקיון קוד ושיפור שמירת טיוטות',
        items: [
            'זירוז טעינת רשימות המשימות, החדשות והתמונות בגלריה והורדת קבצים מרובים.',
            'הסרת מפתחות מיותרים והוספת בדיקות תקינות לטופס העלאת גלריה.',
            'שיפור מנגנון השמירה מול GitHub ומניעת התנגשויות בעת שמירה.'
        ]
    },
    {
        version: 'גרסאות 1.0.2 – 1.0.9',
        date: '23–28 באפריל 2026',
        badge: '',
        title: 'זמני היום המלאים, תיקון גלילה בנייד ומנוע חיפוש',
        items: [
            'גרסה 1.0.2–1.0.5: כתיבה מחודשת ונקייה של לוח זמני היום, הוספת זמנים הלכתיים ושיפור הגלילה בנייד.',
            'גרסה 1.0.6–1.0.8: חיזוק החיפוש הפנימי באתר, התאמת מפת המיקום של הישיבה וחיבור הרשאות התראות.',
            'גרסה 1.0.9 ו-Hotfix: תיקון פעמון ההתראות, מניעת פסי גלילה כפולים ושיפור תצוגת המשימות בנייד.'
        ]
    },
    {
        version: 'גרסה 1.0.1',
        date: '19 באפריל 2026',
        badge: '',
        title: 'עורך האתר מתוך הניהול, ניהול משימות וכיווץ תמונות',
        items: [
            'הוספת מערכת ניהול משימות למנהלים ומעקב ביצוע.',
            'הוספת כיווץ תמונות אוטומטי לפני העלאה לחיסכון במקום ובזמן טעינה.',
            'שדרוג ממשק הניהול והתחלת מעקב מספר הגרסה בתחתית העמוד (v1.0.1).'
        ]
    },
    {
        version: 'ינואר – מרץ 2026',
        date: 'ינואר–מרץ 2026',
        badge: '',
        title: 'הרחבת הגלריה, ניקוי הודעות ישנות ושיפורי תפריט',
        items: [
            'הוספת תמונות ואלבומים מאירועי הישיבה במהלך זמן חורף.',
            'שיפור מערכת מחיקת הודעות ישנות וארגון ראשוני של ממשק הניהול.'
        ]
    },
    {
        version: 'נובמבר – דצמבר 2025',
        date: '3 בנובמבר – סוף דצמבר 2025',
        badge: '',
        title: 'הקמת אתר ישיבת בית הלוי ופאנל הניהול',
        items: [
            'השקת האתר הראשון של ישיבת בית הלוי עם מדור חדשות ועדכונים, גלריית תמונות, זמני היום וטופס יצירת קשר.',
            'מעבר מהעלאה ידנית של קבצים לפאנל ניהול בעברית המאפשר פרסום ידיעות ואלבומי תמונות בלחיצת כפתור.'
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
