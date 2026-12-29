const GALLERY_FOLDER_ID = '1EgMhM8Y99zobIiXqA_Qg3q2JAr1kPpXU';
const NOTIFICATION_EMAIL = 'beit.halevi.6@gmail.com';
const MESSAGES_SHEET_NAME = 'הודעות מאתר ישיבת בית הלוי';
const DEFAULT_ONESIGNAL_APP_ID = '797cabf1-0a4b-45dc-a0d6-769d0c388882';
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function doGet() {
  return json_({ status: 'alive' });
}

function setupBackend() {
  const folderName = DriveApp.getFolderById(GALLERY_FOLDER_ID).getName();
  const sheet = getMessagesSheet_();
  const mailQuota = MailApp.getRemainingDailyQuota();
  const fetchStatus = UrlFetchApp.fetch('https://www.google.com/generate_204', {
    muteHttpExceptions: true
  }).getResponseCode();

  return {
    success: true,
    folderName: folderName,
    spreadsheetId: sheet.getParent().getId(),
    mailQuota: mailQuota,
    fetchStatus: fetchStatus
  };
}

function doPost(e) {
  try {
    const data = JSON.parse(e && e.postData && e.postData.contents || '{}');
    let result;

    switch (data.action) {
      case 'submitContact':
        result = submitContact_(data);
        break;
      case 'uploadImage':
        authorize_(data, 'gallery');
        result = uploadImage_(data);
        break;
      case 'getMessages':
        authorize_(data, 'messages');
        result = getMessages_();
        break;
      case 'sendPush':
        authorize_(data, ['news', 'gallery']);
        result = sendPush_(data);
        break;
      case 'getOneSignalStats':
        authorize_(data, 'analytics');
        result = getOneSignalStats_(data);
        break;
      case 'getBingStats':
        authorize_(data, 'analytics');
        result = getBingStats_(data);
        break;
      case 'getSearchConsoleStats':
        authorize_(data, 'analytics');
        result = getSearchConsoleStats_();
        break;
      case 'saveAnalyticsKeys':
        authorize_(data, 'main_only');
        result = saveAnalyticsKeys_(data);
        break;
      case 'mainAdminLogin':
      case 'setGithubToken':
        result = mainAdminLogin_(data);
        break;
      case 'subAdminLogin':
        result = subAdminLogin_(data);
        break;
      case 'changeSubAdminPassword':
        authorize_(data);
        result = changeSubAdminPassword_(data);
        break;
      case 'replyToMessage':
        authorize_(data, 'messages');
        result = replyToMessage_(data);
        break;
      case 'getSubAdmins':
        authorize_(data, 'main_only');
        result = getSubAdmins_();
        break;
      case 'saveSubAdmins':
        authorize_(data, 'main_only');
        result = saveSubAdmins_(data);
        break;
      case 'githubProxy':
        authorize_(data);
        result = githubProxy_(data);
        break;
      case 'pingIndexNow':
        authorize_(data, ['news', 'site']);
        result = pingIndexNow_(data);
        break;
      default:
        result = { success: false, error: 'Unknown action' };
    }

    return json_(result);
  } catch (error) {
    console.error(error && error.stack || error);
    return json_({ success: false, error: error.message || 'Request failed' });
  }
}

function submitContact_(data) {
  const name = cleanText_(data.name, 200);
  const email = cleanText_(data.email, 320);
  const message = cleanText_(data.message, 10000);
  if (!message) throw new Error('Message is required');

  const timestamp = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd/MM/yyyy HH:mm:ss');
  getMessagesSheet_().appendRow([
    timestamp,
    safeCell_(name),
    safeCell_(email),
    safeCell_(message)
  ]);

  let notificationSent = false;
  try {
    const options = {
      to: NOTIFICATION_EMAIL,
      subject: 'הודעה חדשה מאתר ישיבת בית הלוי',
      body: [
        'התקבלה הודעה חדשה מטופס צור קשר באתר:',
        '',
        'תאריך ושעה: ' + timestamp,
        'שם מלא: ' + (name || 'לא צוין'),
        'אימייל: ' + (email || 'לא צוין'),
        '',
        'תוכן ההודעה:',
        message
      ].join('\n')
    };
    if (isValidEmail_(email)) options.replyTo = email;
    MailApp.sendEmail(options);
    notificationSent = true;
  } catch (error) {
    console.error('Contact notification email failed: ' + (error.message || error));
  }

  return { success: true, notificationSent: notificationSent };
}

function uploadImage_(data) {
  if (typeof data.base64 !== 'string' || !data.base64) throw new Error('Image data is required');
  if (data.base64.length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3) + 8) {
    throw new Error('Image exceeds the 8 MB limit');
  }

  const mimeType = cleanText_(data.mimeType || 'image/jpeg', 100);
  if (!/^image\/(jpeg|png|gif|webp)$/i.test(mimeType)) throw new Error('Unsupported image type');
  const bytes = Utilities.base64Decode(data.base64);
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('Image exceeds the 8 MB limit');

  const filename = cleanText_(data.filename || 'image.jpg', 200).replace(/[\\/:*?"<>|]/g, '_');
  const blob = Utilities.newBlob(bytes, mimeType, filename || 'image.jpg');
  const file = DriveApp.getFolderById(GALLERY_FOLDER_ID).createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return {
    success: true,
    fileId: file.getId(),
    viewUrl: 'https://lh3.googleusercontent.com/d/' + file.getId()
  };
}

function getMessages_() {
  const sheet = getMessagesSheet_();
  const values = sheet.getDataRange().getDisplayValues();
  const threadsByEmail = {};

  // 1. Load outgoing replies saved in the private Replies sheet tab
  try {
    const repliesSheet = getRepliesSheet_(sheet.getParent());
    const replyRows = repliesSheet.getDataRange().getDisplayValues();
    for (var i = 1; i < replyRows.length; i++) {
      var r = replyRows[i];
      if (!r || r.length < 4) continue;
      var emailKey = String(r[1] || '').trim().toLowerCase();
      if (!emailKey) continue;
      if (!threadsByEmail[emailKey]) threadsByEmail[emailKey] = [];
      threadsByEmail[emailKey].push({
        direction: 'outgoing',
        date: String(r[0] || ''),
        ts: parseSheetDateTs_(r[0]),
        subject: String(r[2] || ''),
        body: String(r[3] || ''),
        htmlBody: String(r[4] || ''),
        attachments: r[5] ? String(r[5]).split(' | ').filter(Boolean) : []
      });
    }
  } catch (e) {
    console.warn('Replies sheet load skipped: ' + (e.message || e));
  }

  // 2. Sync incoming & outgoing Gmail threads for contacts
  var gmailSync = false;
  var gmailError = '';
  try {
    var gmailThreads = fetchGmailThreadsByEmail_(values);
    Object.keys(gmailThreads).forEach(function (emailKey) {
      if (!threadsByEmail[emailKey]) threadsByEmail[emailKey] = [];
      gmailThreads[emailKey].forEach(function (gMsg) {
        var isDuplicate = threadsByEmail[emailKey].some(function (existing) {
          return existing.direction === gMsg.direction &&
            Math.abs((existing.ts || 0) - (gMsg.ts || 0)) < 120000 &&
            String(existing.body || '').trim().slice(0, 60) === String(gMsg.body || '').trim().slice(0, 60);
        });
        if (!isDuplicate) {
          threadsByEmail[emailKey].push(gMsg);
        }
      });
    });
    gmailSync = true;
  } catch (err) {
    gmailError = err.message || String(err);
    console.warn('Gmail sync unavailable: ' + gmailError);
  }

  Object.keys(threadsByEmail).forEach(function (emailKey) {
    threadsByEmail[emailKey].sort(function (a, b) {
      return (a.ts || 0) - (b.ts || 0);
    });
  });

  return {
    success: true,
    rows: values,
    threads: threadsByEmail,
    gmailSync: gmailSync,
    gmailError: gmailError
  };
}

function getRepliesSheet_(spreadsheet) {
  var existing = spreadsheet.getSheetByName('תשובות שנשלחו');
  if (existing) return existing;
  var sheet = spreadsheet.insertSheet('תשובות שנשלחו');
  sheet.appendRow(['תאריך ושעה', 'אל אימייל', 'נושא', 'תוכן טקסט', 'תוכן HTML', 'קבצים מצורפים']);
  return sheet;
}

function parseSheetDateTs_(str) {
  var m = String(str || '').match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return 0;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6] || 0)).getTime();
}

function extractEmailList_(headerValue) {
  var matches = String(headerValue || '').toLowerCase().match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/g);
  return matches || [];
}

function fetchGmailThreadsByEmail_(sheetValues) {
  var contactSet = {};
  var recentEmails = [];
  for (var i = sheetValues.length - 1; i >= 1; i--) {
    var em = String((sheetValues[i] && sheetValues[i][2]) || '').trim().toLowerCase();
    if (em && isValidEmail_(em) && !contactSet[em]) {
      contactSet[em] = true;
      recentEmails.push(em);
    }
  }

  var queryParts = ['subject:"ישיבת בית הלוי"'];
  recentEmails.slice(0, 12).forEach(function (em) {
    queryParts.push('from:' + em);
    queryParts.push('to:' + em);
  });
  var threads = GmailApp.search(queryParts.join(' OR '), 0, 50);
  var result = {};
  var ourEmail = NOTIFICATION_EMAIL.toLowerCase();

  threads.forEach(function (thread) {
    var msgs = thread.getMessages();
    msgs.forEach(function (msg) {
      var fromList = extractEmailList_(msg.getFrom());
      var toList = extractEmailList_(msg.getTo());
      var subject = msg.getSubject() || '';
      var isFromUs = fromList.indexOf(ourEmail) !== -1;

      // Skip automated notification emails sent to ourselves
      if (isFromUs && toList.length === 1 && toList[0] === ourEmail && subject.indexOf('הודעה חדשה מאתר') !== -1) {
        return;
      }

      var direction = isFromUs ? 'outgoing' : 'incoming';
      var matchedContacts = (isFromUs ? toList : fromList).filter(function (addr) {
        return addr !== ourEmail && contactSet[addr];
      });
      if (matchedContacts.length === 0) return;

      var msgDate = msg.getDate();
      var formattedDate = Utilities.formatDate(msgDate, 'Asia/Jerusalem', 'dd/MM/yyyy HH:mm');
      var attNames = [];
      try {
        attNames = msg.getAttachments({ includeInlineImages: false }).map(function (a) {
          return a.getName();
        });
      } catch (attErr) {}

      var entry = {
        direction: direction,
        date: formattedDate,
        ts: msgDate.getTime(),
        subject: subject,
        body: cleanText_(msg.getPlainBody() || '', 8000),
        htmlBody: cleanText_(msg.getBody() || '', 25000),
        attachments: attNames
      };

      matchedContacts.forEach(function (addr) {
        if (!result[addr]) result[addr] = [];
        result[addr].push(entry);
      });
    });
  });

  return result;
}

function getMessagesSheet_() {
  const properties = PropertiesService.getScriptProperties();
  let spreadsheetId = properties.getProperty('MESSAGES_SPREADSHEET_ID');
  if (spreadsheetId) {
    return SpreadsheetApp.openById(spreadsheetId).getSheets()[0];
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    spreadsheetId = properties.getProperty('MESSAGES_SPREADSHEET_ID');
    if (spreadsheetId) return SpreadsheetApp.openById(spreadsheetId).getSheets()[0];

    const spreadsheet = SpreadsheetApp.create(MESSAGES_SHEET_NAME);
    const sheet = spreadsheet.getSheets()[0];
    sheet.setName('הודעות');
    sheet.appendRow(['תאריך ושעה', 'שם מלא', 'אימייל', 'תוכן ההודעה']);
    properties.setProperty('MESSAGES_SPREADSHEET_ID', spreadsheet.getId());
    return sheet;
  } finally {
    lock.releaseLock();
  }
}

function sendPush_(data) {
  const restKey = cleanText_(data.restKey, 500);
  const appId = cleanText_(data.appId || DEFAULT_ONESIGNAL_APP_ID, 100);
  const title = cleanText_(data.title, 200);
  const message = cleanText_(data.message, 4000);
  if (!restKey || !title || !message) throw new Error('Push notification settings are incomplete');

  const payload = {
    app_id: appId,
    headings: { en: title, he: title },
    contents: { en: message, he: message },
    url: 'https://yt2178.github.io/'
  };
  if (data.isUpdate) {
    payload.filters = [{ field: 'tag', key: 'subscribe_updates', relation: '=', value: 'true' }];
  } else {
    payload.included_segments = ['Subscribed Users'];
  }

  const response = UrlFetchApp.fetch('https://onesignal.com/api/v1/notifications', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Basic ' + restKey },
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  });
  const result = JSON.parse(response.getContentText() || '{}');
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300 || result.errors) {
    throw new Error('OneSignal request failed: ' + (result.errors || response.getResponseCode()));
  }
  return { success: true, data: result };
}

function getOneSignalStats_(data) {
  const properties = PropertiesService.getScriptProperties();
  const restKey = properties.getProperty('ONESIGNAL_REST_API_KEY') || cleanText_(data && data.restKey, 500);
  if (!restKey) throw new Error('Set ONESIGNAL_REST_API_KEY in Script Properties to enable OneSignal statistics');

  const appId = properties.getProperty('ONESIGNAL_APP_ID') || DEFAULT_ONESIGNAL_APP_ID;
  const headers = { Authorization: 'Basic ' + restKey };
  const appResponse = UrlFetchApp.fetch('https://onesignal.com/api/v1/apps/' + encodeURIComponent(appId), {
    headers: headers,
    muteHttpExceptions: true
  });
  const notificationsResponse = UrlFetchApp.fetch(
    'https://onesignal.com/api/v1/notifications?app_id=' + encodeURIComponent(appId) + '&limit=5',
    { headers: headers, muteHttpExceptions: true }
  );
  const app = JSON.parse(appResponse.getContentText() || '{}');
  const notifications = JSON.parse(notificationsResponse.getContentText() || '{}');
  if (appResponse.getResponseCode() < 200 || appResponse.getResponseCode() >= 300) {
    throw new Error('OneSignal app statistics request failed');
  }
  if (notificationsResponse.getResponseCode() < 200 || notificationsResponse.getResponseCode() >= 300) {
    throw new Error('OneSignal notification statistics request failed');
  }
  return { success: true, app: app, notifications: notifications.notifications || [] };
}

function getSearchConsoleStats_() {
  const token = ScriptApp.getOAuthToken();
  const today = new Date();
  const end = new Date(today.getTime() - 2 * 86400000);
  const start = new Date(end.getTime() - 28 * 86400000);
  const prevEnd = new Date(start.getTime() - 86400000);
  const prevStart = new Date(prevEnd.getTime() - 28 * 86400000);
  const fmt = function(d) { return d.toISOString().split('T')[0]; };
  const candidates = [
    'https://yt2178.github.io/',
    'https://yt2178.github.io',
    'sc-domain:yt2178.github.io'
  ];
  let lastErr = 'No Search Console property matched';
  for (let i = 0; i < candidates.length; i++) {
    const site = candidates[i];
    const queryUrl = 'https://searchconsole.googleapis.com/webmasters/v3/sites/' +
      encodeURIComponent(site) + '/searchAnalytics/query';
    const res = UrlFetchApp.fetch(queryUrl, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify({
        startDate: fmt(start),
        endDate: fmt(end),
        dimensions: ['page'],
        rowLimit: 5
      }),
      muteHttpExceptions: true
    });
    if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) {
      let previousData = null;
      try {
        const prevRes = UrlFetchApp.fetch(queryUrl, {
          method: 'post',
          contentType: 'application/json',
          headers: { Authorization: 'Bearer ' + token },
          payload: JSON.stringify({
            startDate: fmt(prevStart),
            endDate: fmt(prevEnd),
            dimensions: ['page'],
            rowLimit: 5
          }),
          muteHttpExceptions: true
        });
        if (prevRes.getResponseCode() >= 200 && prevRes.getResponseCode() < 300) {
          previousData = JSON.parse(prevRes.getContentText() || '{}');
        }
      } catch (e) {}
      return {
        success: true,
        site: site,
        data: JSON.parse(res.getContentText() || '{}'),
        previousData: previousData
      };
    }
    lastErr = 'HTTP ' + res.getResponseCode() + ': ' + res.getContentText();
  }
  throw new Error(lastErr);
}

function getBingStats_(data) {
  const properties = PropertiesService.getScriptProperties();
  const apiKey = cleanText_(data.bingApiKey || properties.getProperty('BING_API_KEY'), 500);
  const siteUrl = cleanText_(data.siteUrl, 500);
  if (!apiKey || !siteUrl) throw new Error('Bing API key and site URL are required');

  const url = 'https://ssl.bing.com/webmaster/api.svc/json/GetRankAndTrafficStats?siteUrl=' +
    encodeURIComponent(siteUrl) + '&apikey=' + encodeURIComponent(apiKey);
  const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  const result = JSON.parse(response.getContentText() || '{}');
  if (response.getResponseCode() < 200 || response.getResponseCode() >= 300 || result.ErrorCode) {
    throw new Error('Bing statistics request failed');
  }
  return { success: true, d: result.d || [] };
}

function saveAnalyticsKeys_(data) {
  const properties = PropertiesService.getScriptProperties();
  const osKey = cleanText_(data && data.oneSignalRestKey, 500);
  const bingKey = cleanText_(data && data.bingApiKey, 500);
  if (!osKey && !bingKey) throw new Error('יש להזין לפחות מפתח אחד לשמירה');
  if (osKey) properties.setProperty('ONESIGNAL_REST_API_KEY', osKey);
  if (bingKey) properties.setProperty('BING_API_KEY', bingKey);
  return { success: true };
}

const GITHUB_OWNER = 'yt2178';
const SESSION_TTL_SECONDS = 21600; // 6 hours (Apps Script CacheService max)

function createSession_(sessionObj) {
  const sessionToken = Utilities.getUuid() + '_' + Utilities.getUuid();
  CacheService.getScriptCache().put('sess_' + sessionToken, JSON.stringify(sessionObj), SESSION_TTL_SECONDS);
  return sessionToken;
}

function verifyGithubOwnerToken_(token) {
  const clean = cleanText_(token, 500);
  if (!clean) return null;
  const res = UrlFetchApp.fetch('https://api.github.com/user', {
    headers: {
      'Authorization': 'token ' + clean,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'BeitHalevi-AppsScript'
    },
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) return null;
  const user = JSON.parse(res.getContentText() || '{}');
  if (!user.login || String(user.login).toLowerCase() !== GITHUB_OWNER.toLowerCase()) {
    return null;
  }
  return user;
}

function mainAdminLogin_(data) {
  const token = cleanText_(data.githubToken || data.token, 500);
  if (!token) throw new Error('GitHub token is required');
  const user = verifyGithubOwnerToken_(token);
  if (!user) throw new Error('Unauthorized: טוקן GitHub אינו תקין או אינו שייך לבעל המאגר');

  PropertiesService.getScriptProperties().setProperty('GITHUB_TOKEN', token);
  const sessionToken = createSession_({
    role: 'main',
    username: user.name || user.login,
    permissions: ['*']
  });
  return {
    success: true,
    sessionToken: sessionToken,
    username: user.name || user.login
  };
}

function getSubAdminsList_() {
  const raw = PropertiesService.getScriptProperties().getProperty('SUB_ADMINS_JSON');
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {}
  }
  return [];
}

function saveSubAdminsList_(list) {
  PropertiesService.getScriptProperties().setProperty('SUB_ADMINS_JSON', JSON.stringify(list || []));
}

function getSubAdmins_() {
  const list = getSubAdminsList_().map(function(u) {
    return {
      username: u.username,
      permissions: Array.isArray(u.permissions) ? u.permissions : [],
      historyPermissions: Array.isArray(u.historyPermissions) ? u.historyPermissions : [],
      mustChangePassword: !!u.mustChangePassword,
      passwordUpdatedAt: u.passwordUpdatedAt || null
    };
  });
  return { success: true, users: list };
}

function saveSubAdmins_(data) {
  const incoming = Array.isArray(data.users) ? data.users : null;
  if (!incoming) throw new Error('רשימת משתמשים לא תקינה');

  const existing = getSubAdminsList_();
  const existingByName = {};
  existing.forEach(function(u) {
    if (u && u.username) existingByName[u.username] = u;
  });

  const nextList = incoming.map(function(u) {
    const username = cleanText_(u.username, 120);
    if (!username) throw new Error('שם משתמש חסר');
    const perms = Array.isArray(u.permissions) ? u.permissions : [];
    const histPerms = Array.isArray(u.historyPermissions) ? u.historyPermissions : perms;
    const prev = existingByName[username];
    let passwordHash = cleanText_(u.passwordHash, 128);
    let mustChangePassword = prev ? !!prev.mustChangePassword : false;
    let passwordUpdatedAt = prev ? (prev.passwordUpdatedAt || null) : null;

    if (passwordHash) {
      mustChangePassword = !!u.mustChangePassword;
      passwordUpdatedAt = new Date().toISOString();
    } else if (prev) {
      passwordHash = prev.passwordHash;
      if (typeof u.mustChangePassword === 'boolean') {
        mustChangePassword = u.mustChangePassword;
      }
    }
    if (!passwordHash) throw new Error('נדרשת סיסמה עבור ' + username);
    return {
      username: username,
      passwordHash: passwordHash,
      permissions: perms,
      historyPermissions: histPerms,
      mustChangePassword: mustChangePassword,
      passwordUpdatedAt: passwordUpdatedAt
    };
  });

  saveSubAdminsList_(nextList);
  return getSubAdmins_();
}

function subAdminLogin_(data) {
  const username = cleanText_(data.username, 120);
  const passwordHash = cleanText_(data.passwordHash, 128);
  if (!username || !passwordHash) throw new Error('שם משתמש וסיסמה נדרשים');

  const githubToken = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN') || '';
  const list = getSubAdminsList_();
  const user = list.find(function(u) {
    return u && u.username === username;
  });
  if (!user) throw new Error('שם המשתמש שגוי');
  if (user.passwordHash !== passwordHash) throw new Error('הסיסמה שגויה');

  const perms = Array.isArray(user.permissions) ? user.permissions : [];
  const histPerms = Array.isArray(user.historyPermissions) ? user.historyPermissions : perms;
  const sessionToken = createSession_({
    role: 'sub',
    username: user.username,
    permissions: perms,
    historyPermissions: histPerms
  });

  return {
    success: true,
    sessionToken: sessionToken,
    username: user.username,
    permissions: perms,
    historyPermissions: histPerms,
    mustChangePassword: !!user.mustChangePassword,
    hasServerToken: !!githubToken
  };
}

function changeSubAdminPassword_(data) {
  const session = data._session;
  if (!session || session.role !== 'sub' || !session.username) {
    throw new Error('פעולה זו מיועדת למנהלי משנה בלבד');
  }
  const newPasswordHash = cleanText_(data.newPasswordHash, 128);
  const currentPasswordHash = cleanText_(data.currentPasswordHash, 128);
  if (!newPasswordHash) throw new Error('יש להזין סיסמה חדשה');

  const list = getSubAdminsList_();
  const idx = list.findIndex(function(u) {
    return u && u.username === session.username;
  });
  if (idx === -1) throw new Error('המשתמש לא נמצא');

  const user = list[idx];
  if (!user.mustChangePassword) {
    if (!currentPasswordHash || currentPasswordHash !== user.passwordHash) {
      throw new Error('הסיסמה הנוכחית שגויה');
    }
  }
  if (newPasswordHash === user.passwordHash) {
    throw new Error('הסיסמה החדשה חייבת להיות שונה מהסיסמה הקודמת');
  }

  user.passwordHash = newPasswordHash;
  user.mustChangePassword = false;
  user.passwordUpdatedAt = new Date().toISOString();
  list[idx] = user;
  saveSubAdminsList_(list);

  return { success: true, mustChangePassword: false };
}

function replyToMessage_(data) {
  const to = cleanText_(data.to, 320);
  const subject = cleanText_(data.subject || 'תגובה לפנייתך באתר ישיבת בית הלוי', 300);
  const body = cleanText_(data.body, 15000);
  const htmlBody = typeof data.htmlBody === 'string' ? data.htmlBody.slice(0, 60000) : '';
  if (!isValidEmail_(to)) throw new Error('כתובת האימייל של הנמען אינה תקינה');
  if (!body) throw new Error('נא להזין תוכן לתשובה');

  const blobs = [];
  const attNames = [];
  let totalBytes = 0;
  if (Array.isArray(data.attachments)) {
    if (data.attachments.length > 5) throw new Error('ניתן לצרף עד 5 קבצים בלבד');
    for (var i = 0; i < data.attachments.length; i++) {
      var att = data.attachments[i];
      if (!att || typeof att.base64 !== 'string' || !att.base64) continue;
      var bytes = Utilities.base64Decode(att.base64);
      totalBytes += bytes.length;
      if (totalBytes > 8 * 1024 * 1024) throw new Error('סך הקבצים המצורפים חורג ממגבלת 8MB');
      var fileName = cleanText_(att.name || ('attachment_' + (i + 1)), 200).replace(/[\\/:*?"<>|]/g, '_');
      var mimeType = cleanText_(att.mimeType || 'application/octet-stream', 120);
      blobs.push(Utilities.newBlob(bytes, mimeType, fileName));
      attNames.push(fileName);
    }
  }

  const mailOptions = {
    to: to,
    subject: subject,
    body: body,
    name: 'ישיבת בית הלוי',
    replyTo: NOTIFICATION_EMAIL
  };
  if (htmlBody) mailOptions.htmlBody = htmlBody;
  if (blobs.length > 0) mailOptions.attachments = blobs;

  MailApp.sendEmail(mailOptions);

  try {
    var msgSheet = getMessagesSheet_();
    var repliesSheet = getRepliesSheet_(msgSheet.getParent());
    var timestamp = Utilities.formatDate(new Date(), 'Asia/Jerusalem', 'dd/MM/yyyy HH:mm:ss');
    repliesSheet.appendRow([
      timestamp,
      safeCell_(to.toLowerCase()),
      safeCell_(subject),
      safeCell_(body),
      safeCell_(htmlBody),
      safeCell_(attNames.join(' | '))
    ]);
  } catch (logErr) {
    console.warn('Could not save reply to Replies sheet: ' + (logErr.message || logErr));
  }

  return { success: true, sentFrom: NOTIFICATION_EMAIL, to: to, attachments: attNames };
}

function isPathAllowedForSubAdmin_(path, permissions) {
  const perms = Array.isArray(permissions) ? permissions : [];
  if (path === 'data/history.json') return true;
  if (path === 'data/news.json') return perms.indexOf('news') !== -1;
  if (path === 'data/gallery.json') return perms.indexOf('gallery') !== -1;
  if (path === 'data/deleted_messages.json') return perms.indexOf('messages') !== -1;
  if (path === 'data/admin-tasks.json') return perms.indexOf('tasks') !== -1;
  if (path === 'data/site-config.json') return perms.indexOf('site') !== -1;
  return false;
}

function githubProxy_(data) {
  const path = cleanText_(data.path, 300).replace(/^\/+/, '');
  const method = (cleanText_(data.method || 'GET', 10) || 'GET').toUpperCase();

  if (!path) throw new Error('Missing proxy path');
  if (method !== 'GET' && method !== 'PUT') throw new Error('Method not allowed');

  const githubToken = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!githubToken) throw new Error('המנהל הראשי טרם חיבר את טוקן השרת (Apps Script)');

  const session = data._session;
  if (!session || session.role !== 'main') {
    const username = cleanText_(data.username, 120);
    const passwordHash = cleanText_(data.passwordHash, 128);
    let perms = session && Array.isArray(session.permissions) ? session.permissions : null;
    if (!perms) {
      const list = getSubAdminsList_();
      const user = list.find(function(u) {
        return u && u.username === username && u.passwordHash === passwordHash;
      });
      if (!user) throw new Error('אימות מנהל משנה נכשל');
      perms = user.permissions;
    }
    if (!isPathAllowedForSubAdmin_(path, perms)) {
      throw new Error('אין הרשאה לגשת לקובץ זה: ' + path);
    }
  }

  const url = 'https://api.github.com/repos/yt2178/yt2178.github.io/contents/' + path;
  const options = {
    method: method.toLowerCase(),
    headers: {
      'Authorization': 'token ' + githubToken,
      'Accept': 'application/vnd.github.v3+json',
      'User-Agent': 'BeitHalevi-AppsScript'
    },
    muteHttpExceptions: true
  };
  if (method === 'PUT' && data.body) {
    options.contentType = 'application/json';
    options.payload = typeof data.body === 'string' ? data.body : JSON.stringify(data.body);
  }

  const res = UrlFetchApp.fetch(url, options);
  return {
    success: true,
    status: res.getResponseCode(),
    body: res.getContentText()
  };
}

function pingIndexNow_(data) {
  const targetUrl = cleanText_(data.url || 'https://yt2178.github.io/', 500);
  const key = '24896f10ac3d42c5a84385b89040c587';
  const keyLocation = 'https://yt2178.github.io/24896f10ac3d42c5a84385b89040c587.txt';
  const endpoint = 'https://api.indexnow.org/indexnow?url=' + encodeURIComponent(targetUrl) +
    '&key=' + encodeURIComponent(key) +
    '&keyLocation=' + encodeURIComponent(keyLocation);
  const res = UrlFetchApp.fetch(endpoint, { muteHttpExceptions: true });
  const status = res.getResponseCode();
  return {
    success: status >= 200 && status < 300,
    status: status,
    body: res.getContentText()
  };
}

function hasPermission_(session, requiredPerm) {
  if (!requiredPerm) return true;
  if (!session) return false;
  if (session.role === 'main') return true;
  if (requiredPerm === 'main_only') return false;
  const perms = Array.isArray(session.permissions) ? session.permissions : [];
  if (Array.isArray(requiredPerm)) {
    return requiredPerm.some(function(p) { return perms.indexOf(p) !== -1; });
  }
  return perms.indexOf(requiredPerm) !== -1;
}

function authorize_(data, requiredPerm) {
  let session = null;

  // 1. Check cached sessionToken
  if (data.sessionToken) {
    const raw = CacheService.getScriptCache().get('sess_' + cleanText_(data.sessionToken, 200));
    if (raw) {
      try { session = JSON.parse(raw); } catch (e) {}
    }
  }

  // 2. Fallback: verify main admin GitHub token directly
  if (!session && (data.githubToken || data.token)) {
    const user = verifyGithubOwnerToken_(data.githubToken || data.token);
    if (user) {
      session = { role: 'main', username: user.name || user.login, permissions: ['*'] };
    }
  }

  // 3. Fallback: verify sub-admin credentials against ScriptProperties
  if (!session && data.username && data.passwordHash) {
    const uname = cleanText_(data.username, 120);
    const phash = cleanText_(data.passwordHash, 128);
    const list = getSubAdminsList_();
    const user = list.find(function(u) {
      return u && u.username === uname && u.passwordHash === phash;
    });
    if (user) {
      session = { role: 'sub', username: user.username, permissions: Array.isArray(user.permissions) ? user.permissions : [] };
    }
  }

  // 4. Optional private ADMIN_SECRET configured explicitly in ScriptProperties
  if (!session && data.secret) {
    const expectedSecret = PropertiesService.getScriptProperties().getProperty('ADMIN_SECRET');
    if (expectedSecret && data.secret === expectedSecret) {
      session = { role: 'main', username: 'admin', permissions: ['*'] };
    }
  }

  if (!session) throw new Error('Unauthorized');
  if (!hasPermission_(session, requiredPerm)) throw new Error('Forbidden');
  data._session = session;
}

function cleanText_(value, maxLength) {
  return String(value == null ? '' : value).trim().slice(0, maxLength);
}

function safeCell_(value) {
  return /^[=+\-@]/.test(value) ? "'" + value : value;
}

function isValidEmail_(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
