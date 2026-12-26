/* Page Summarizer — reads the page, extracts contacts locally, asks Gemini for five lines. */

const DEFAULTS = { key: '', model: 'gemini-3.8-flash', lang: 'auto', uiLang: 'ar' };

const I18N = {
  ar: {
    title: 'ملخص الصفحة', sub: '٥ سطور + بيانات التواصل',
    key: 'مفتاح Gemini', model: 'الموديل', lang: 'لغة الملخص',
    langAuto: 'نفس لغة الصفحة', langAr: 'عربي', langEn: 'إنجليزي',
    save: 'حفظ', saved: 'تم',
    keyHint: 'مفتاح مجاني من',
    summarize: 'لخّص الصفحة', working: 'بيقرأ الصفحة…', thinking: 'بيلخص…',
    copy: 'نسخ', copyAll: 'نسخ الكل', copied: 'تم النسخ',
    summary: 'الملخص', contacts: 'بيانات التواصل', noContacts: 'مفيش بيانات تواصل ظاهرة على الصفحة.',
    foot: 'بيانات التواصل تُستخرج من الصفحة نفسها بدون إنترنت. الملخص فقط هو اللي بيروح لـ Gemini.',
    notPage: 'دي مش صفحة ويب — افتح صفحة عادية الأول.',
    needKey: 'محتاج مفتاح Gemini في الإعدادات عشان الملخص. بيانات التواصل ظاهرة تحت على طول.',
    errors: {
      'no-key': 'لا يوجد مفتاح. افتح الإعدادات.', 'bad-key': 'المفتاح مرفوض. راجعه من aistudio.google.com/apikey.',
      forbidden: 'المفتاح مش مسموح له بالموديل ده.', 'no-model': 'الموديل غير متاح للمفتاح.',
      rate: 'وصلت لحد الاستخدام المجاني. انتظر دقيقة.', server: 'خدمة Gemini متعثرة. جرّب بعد شوية.',
      network: 'لا يوجد اتصال بـ Gemini.', empty: 'الرد جه فاضي.', parse: 'الرد مش مفهوم. جرّب تاني.', api: 'فشل الطلب.'
    }
  },
  en: {
    title: 'Page Summarizer', sub: '5 lines + contact details',
    key: 'Gemini API key', model: 'Model', lang: 'Summary language',
    langAuto: 'Page language', langAr: 'Arabic', langEn: 'English',
    save: 'Save', saved: 'Saved',
    keyHint: 'Free key from',
    summarize: 'Summarise this page', working: 'Reading the page…', thinking: 'Summarising…',
    copy: 'Copy', copyAll: 'Copy all', copied: 'Copied',
    summary: 'Summary', contacts: 'Contact details', noContacts: 'No contact details visible on this page.',
    foot: 'Contacts are read from the page itself, offline. Only the summary goes to Gemini.',
    notPage: 'This is not a web page. Open a normal page first.',
    needKey: 'The summary needs a Gemini key in Settings. Contacts are below already.',
    errors: {
      'no-key': 'No key yet. Open Settings.', 'bad-key': 'That key was rejected. Check it at aistudio.google.com/apikey.',
      forbidden: 'This key cannot use that model.', 'no-model': 'That model is not available for this key.',
      rate: 'Free-tier limit reached. Wait a minute.', server: 'Gemini is having a moment. Try again.',
      network: 'No connection to Gemini.', empty: 'The model returned nothing.', parse: 'The reply was not readable. Try again.', api: 'The request failed.'
    }
  }
};

const $ = (id) => document.getElementById(id);
const el = {
  settings: $('settings'), settingsBtn: $('settingsBtn'), langBtn: $('langBtn'),
  apiKey: $('apiKey'), model: $('model'), lang: $('lang'), save: $('saveSettings'), saveNote: $('saveNote'),
  go: $('go'), status: $('status'), error: $('error'),
  page: $('page'), pageTitle: $('pageTitle'), pageUrl: $('pageUrl'),
  summaryBox: $('summaryBox'), summary: $('summary'), copySummary: $('copySummary'),
  contactsBox: $('contactsBox'), contacts: $('contacts'), copyContacts: $('copyContacts'), noContacts: $('noContacts')
};

let settings = Object.assign({}, DEFAULTS);
let uiLang = 'ar';
let contacts = [];
let summaryLines = [];

const t = () => I18N[uiLang];

function storageGet() {
  return new Promise((resolve) => {
    chrome.storage.local.get(DEFAULTS, (value) => resolve(Object.assign({}, DEFAULTS, value)));
  });
}

function storageSet(value) {
  return new Promise((resolve) => chrome.storage.local.set(value, resolve));
}

function applyLanguage() {
  const dict = t();
  document.documentElement.lang = uiLang;
  document.documentElement.dir = uiLang === 'ar' ? 'rtl' : 'ltr';
  document.body.dir = uiLang === 'ar' ? 'rtl' : 'ltr';
  $('appTitle').textContent = dict.title;
  $('appSub').textContent = dict.sub;
  $('lblKey').textContent = dict.key;
  $('lblModel').textContent = dict.model;
  $('lblLang').textContent = dict.lang;
  $('lblSummary').textContent = dict.summary;
  $('lblContacts').textContent = dict.contacts;
  $('keyHint').textContent = dict.keyHint;
  $('foot').textContent = dict.foot;
  el.go.textContent = dict.summarize;
  el.copySummary.textContent = dict.copy;
  el.copyContacts.textContent = dict.copyAll;
  el.noContacts.textContent = dict.noContacts;
  el.langBtn.textContent = uiLang === 'ar' ? 'EN' : 'ع';
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const key = node.getAttribute('data-i18n');
    if (dict[key]) node.textContent = dict[key];
  });
  document.title = dict.title;
  if (contacts.length) renderContacts();
}

function fillModels() {
  el.model.innerHTML = '';
  Gemini.MODELS.forEach((id) => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = id;
    el.model.appendChild(option);
  });
}

function showError(message) {
  el.error.hidden = !message;
  el.error.textContent = message || '';
}

function copyText(text, button) {
  const done = () => {
    if (!button) return;
    const original = button.textContent;
    button.textContent = t().copied;
    setTimeout(() => { button.textContent = original; }, 1100);
  };
  const fallback = () => {
    const helper = document.createElement('textarea');
    helper.value = text;
    document.body.appendChild(helper);
    helper.select();
    try { document.execCommand('copy'); } catch (_) { /* nothing else to try */ }
    helper.remove();
    done();
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(fallback);
  } else {
    fallback();
  }
}

/* ---------- page reading ---------- */

function grabPage() {
  const body = document.body ? document.body.innerText : '';
  const links = Array.prototype.slice.call(document.querySelectorAll('a[href]'), 0, 800).map((a) => ({
    href: a.href,
    text: (a.textContent || '').trim().slice(0, 80)
  }));
  const meta = document.querySelector('meta[name="description"]');
  return {
    title: document.title || '',
    description: meta ? meta.getAttribute('content') || '' : '',
    url: location.href,
    text: body.replace(/\s+/g, ' ').trim().slice(0, 24000),
    links: links
  };
}

function readActiveTab() {
  return new Promise((resolve, reject) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || !tab.id || !/^https?:/i.test(tab.url || '')) {
        reject(new Error('not-page'));
        return;
      }
      chrome.scripting.executeScript({ target: { tabId: tab.id }, func: grabPage }, (results) => {
        if (chrome.runtime.lastError || !results || !results[0] || !results[0].result) {
          reject(new Error('read'));
          return;
        }
        resolve(results[0].result);
      });
    });
  });
}

/* ---------- contact extraction (local, no API) ---------- */

const SOCIALS = [
  ['facebook', /facebook\.com\/(?!sharer|dialog|plugins|tr)/i],
  ['instagram', /instagram\.com\//i],
  ['x', /(?:^|\/\/)(?:www\.)?(?:x|twitter)\.com\//i],
  ['linkedin', /linkedin\.com\//i],
  ['tiktok', /tiktok\.com\//i],
  ['youtube', /youtube\.com\/|youtu\.be\//i],
  ['telegram', /t\.me\//i],
  ['whatsapp', /wa\.me\/|api\.whatsapp\.com\/send/i]
];

function extractContacts(text, links) {
  const found = [];
  const emails = new Set();
  const phones = new Map();
  const socials = {};

  // The same number shows up as 0100…, +20100… and wa.me/20100…; keep one, prefer the + form.
  const addPhone = (raw) => {
    const digits = String(raw).replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return;
    const key = digits.slice(-9);
    const value = String(raw).trim().replace(/\s+/g, ' ');
    const score = (candidate) => (candidate.trim().startsWith('+') ? 2 : 0) + candidate.length / 100;
    const existing = phones.get(key);
    if (!existing || score(value) > score(existing)) phones.set(key, value);
  };

  (String(text).match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).forEach((value) => {
    emails.add(value.toLowerCase());
  });
  (String(text).match(/(?:\+?\d[\d\s\-().]{6,18}\d)/g) || []).forEach(addPhone);

  (links || []).forEach((link) => {
    const href = link.href || '';
    if (/^mailto:/i.test(href)) {
      const address = href.replace(/^mailto:/i, '').split('?')[0].trim();
      if (address.includes('@')) emails.add(address.toLowerCase());
    }
    if (/^tel:/i.test(href)) {
      addPhone(href.replace(/^tel:/i, '').replace(/[^\d+]/g, ''));
    }
    const wa = href.match(/wa\.me\/(\+?\d{8,15})/i);
    if (wa) addPhone('+' + wa[1].replace(/\D/g, ''));
    SOCIALS.forEach(([name, pattern]) => {
      if (!socials[name] && pattern.test(href) && href.length < 160) socials[name] = href;
    });
  });

  Array.from(emails).slice(0, 8).forEach((value) => found.push({ kind: 'email', value: value }));
  Array.from(phones.values()).slice(0, 8).forEach((value) => found.push({ kind: 'phone', value: value }));
  Object.keys(socials).forEach((name) => found.push({ kind: name, value: socials[name] }));
  return found;
}

function renderContacts() {
  el.contacts.innerHTML = '';
  el.contactsBox.hidden = false;
  el.noContacts.hidden = contacts.length > 0;
  contacts.forEach((contact) => {
    const row = document.createElement('div');
    row.className = 'contact';

    const kind = document.createElement('span');
    kind.className = 'kind';
    kind.textContent = contact.kind;

    const value = document.createElement('span');
    value.className = 'value';
    value.textContent = contact.value;
    value.title = contact.value;

    const copy = document.createElement('button');
    copy.className = 'ghost copy';
    copy.type = 'button';
    copy.textContent = t().copy;
    copy.addEventListener('click', () => copyText(contact.value, copy));

    row.append(kind, value, copy);
    el.contacts.appendChild(row);
  });
}

/* ---------- summary ---------- */

function buildPrompt(page) {
  const languageRule = settings.lang === 'auto'
    ? 'اكتب الملخص بنفس لغة محتوى الصفحة (لو الصفحة إنجليزية اكتب إنجليزي، ولو عربية اكتب عربي).'
    : (settings.lang === 'ar' ? 'اكتب الملخص بالعربية.' : 'Write the summary in English.');
  return [
    'لخّص الصفحة التالية في خمسة أسطر بالضبط.',
    '',
    `العنوان: ${page.title}`,
    `الرابط: ${page.url}`,
    page.description ? `الوصف: ${page.description}` : '',
    'النص:',
    '"""',
    page.text,
    '"""',
    '',
    'القواعد:',
    '- كل سطر جملة واحدة قصيرة، أقل من 90 حرفًا.',
    '- السطر الأول: موضوع الصفحة الأساسي.',
    '- الأسطر ٢ إلى ٤: أهم المعلومات أو الأرقام أو الخطوات.',
    '- السطر الخامس: الخلاصة أو الخطوة العملية للقارئ.',
    '- بدون مقدمات، بدون «هذه الصفحة تتحدث عن»، وبدون إعادة عنوان الصفحة حرفيًا.',
    `- ${languageRule}`,
    '',
    'أعد JSON فقط: {"summary":["","","","",""]}'
  ].filter(Boolean).join('\n');
}

function renderSummary(lines) {
  el.summary.innerHTML = '';
  lines.forEach((line) => {
    const li = document.createElement('li');
    li.textContent = line;
    li.dir = 'auto';
    el.summary.appendChild(li);
  });
  el.summaryBox.hidden = false;
}

async function summarize() {
  showError('');
  el.go.disabled = true;
  el.go.textContent = t().working;
  summaryLines = [];
  contacts = [];

  let page;
  try {
    page = await readActiveTab();
  } catch (error) {
    el.go.disabled = false;
    el.go.textContent = t().summarize;
    showError(t().notPage);
    return;
  }

  el.page.hidden = false;
  el.pageTitle.textContent = page.title || page.url;
  el.pageUrl.textContent = page.url;

  contacts = extractContacts(page.text + ' ' + (page.description || ''), page.links);
  renderContacts();

  if (!settings.key) {
    el.go.disabled = false;
    el.go.textContent = t().summarize;
    showError(t().needKey);
    el.settings.hidden = false;
    return;
  }

  el.go.textContent = t().thinking;
  const started = Date.now();
  try {
    const text = await Gemini.generate({
      key: settings.key,
      model: settings.model,
      prompt: buildPrompt(page),
      temperature: 0.4,
      maxTokens: 900
    });
    const parsed = Gemini.parseJson(text);
    const lines = parsed && Array.isArray(parsed.summary)
      ? parsed.summary.map((line) => String(line || '').trim()).filter(Boolean).slice(0, 5)
      : [];
    if (!lines.length) throw Object.assign(new Error('parse'), { code: 'parse' });
    summaryLines = lines;
    renderSummary(lines);
    el.status.textContent = ((Date.now() - started) / 1000).toFixed(1) + 's';
  } catch (error) {
    const code = error && error.code ? error.code : 'api';
    showError(t().errors[code] || t().errors.api);
  } finally {
    el.go.disabled = false;
    el.go.textContent = t().summarize;
  }
}

/* ---------- wiring ---------- */

el.settingsBtn.addEventListener('click', () => {
  el.settings.hidden = !el.settings.hidden;
});
el.save.addEventListener('click', async () => {
  settings.key = el.apiKey.value.trim();
  settings.model = el.model.value;
  settings.lang = el.lang.value;
  settings.uiLang = uiLang;
  await storageSet(settings);
  el.saveNote.textContent = t().saved;
  setTimeout(() => { el.saveNote.textContent = ''; }, 1400);
});
el.langBtn.addEventListener('click', async () => {
  uiLang = uiLang === 'ar' ? 'en' : 'ar';
  settings.uiLang = uiLang;
  await storageSet({ uiLang: uiLang });
  applyLanguage();
});
el.go.addEventListener('click', summarize);
el.copySummary.addEventListener('click', () => {
  if (summaryLines.length) copyText(summaryLines.map((line, index) => (index + 1) + '. ' + line).join('\n'), el.copySummary);
});
el.copyContacts.addEventListener('click', () => {
  if (!contacts.length) return;
  copyText(contacts.map((contact) => contact.kind + ': ' + contact.value).join('\n'), el.copyContacts);
});

(async function init() {
  settings = await storageGet();
  uiLang = settings.uiLang === 'en' ? 'en' : 'ar';
  fillModels();
  el.model.value = settings.model;
  el.lang.value = settings.lang;
  el.apiKey.value = settings.key;
  applyLanguage();
  if (!settings.key) {
    el.settings.hidden = false;
  }
})();
