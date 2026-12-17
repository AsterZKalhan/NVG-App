// Espace bénévoles (benevoles.nvg-tv.com).
// Le compte est un compte NVG (même Auth) marqué account_kind = volunteer.
// Il ouvre l'application. Les RPC du tournoi refusent ce marqueur.

const SUPABASE_URL = 'https://fxewefwwpowhnacrxfdp.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ4ZXdlZnd3cG93aG5hY3J4ZmRwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxOTQ5NTksImV4cCI6MjEwODc3MDk1OX0.nDlHFbpzBipH3Po61OkzNdAfPnCRaCNOwa1aN6ap8qk';
const SITE_URL = 'https://benevoles.nvg-tv.com';

const ROLES = [
  { id: 'restauration', label: 'Restauration' },
  { id: 'salle', label: 'Salle' },
  { id: 'administration', label: 'Administration' },
  { id: 'accueil', label: 'Accueil' },
  { id: 'volant', label: 'Volant' },
  { id: 'montage', label: 'Montage' },
  { id: 'demontage', label: 'Démontage' }
];

const SLOTS = [
  { id: 'matin', label: 'Matin' },
  { id: 'apresmidi', label: 'Après-midi' },
  { id: 'soir', label: 'Soir' }
];

const DEPARTMENTS = [
  ['01', 'Ain'], ['02', 'Aisne'], ['03', 'Allier'], ['04', 'Alpes-de-Haute-Provence'],
  ['05', 'Hautes-Alpes'], ['06', 'Alpes-Maritimes'], ['07', 'Ardèche'], ['08', 'Ardennes'],
  ['09', 'Ariège'], ['10', 'Aube'], ['11', 'Aude'], ['12', 'Aveyron'],
  ['13', 'Bouches-du-Rhône'], ['14', 'Calvados'], ['15', 'Cantal'], ['16', 'Charente'],
  ['17', 'Charente-Maritime'], ['18', 'Cher'], ['19', 'Corrèze'], ['21', 'Côte-d\'Or'],
  ['22', 'Côtes-d\'Armor'], ['23', 'Creuse'], ['24', 'Dordogne'], ['25', 'Doubs'],
  ['26', 'Drôme'], ['27', 'Eure'], ['28', 'Eure-et-Loir'], ['29', 'Finistère'],
  ['2A', 'Corse-du-Sud'], ['2B', 'Haute-Corse'], ['30', 'Gard'], ['31', 'Haute-Garonne'],
  ['32', 'Gers'], ['33', 'Gironde'], ['34', 'Hérault'], ['35', 'Ille-et-Vilaine'],
  ['36', 'Indre'], ['37', 'Indre-et-Loire'], ['38', 'Isère'], ['39', 'Jura'],
  ['40', 'Landes'], ['41', 'Loir-et-Cher'], ['42', 'Loire'], ['43', 'Haute-Loire'],
  ['44', 'Loire-Atlantique'], ['45', 'Loiret'], ['46', 'Lot'], ['47', 'Lot-et-Garonne'],
  ['48', 'Lozère'], ['49', 'Maine-et-Loire'], ['50', 'Manche'], ['51', 'Marne'],
  ['52', 'Haute-Marne'], ['53', 'Mayenne'], ['54', 'Meurthe-et-Moselle'], ['55', 'Meuse'],
  ['56', 'Morbihan'], ['57', 'Moselle'], ['58', 'Nièvre'], ['59', 'Nord'],
  ['60', 'Oise'], ['61', 'Orne'], ['62', 'Pas-de-Calais'], ['63', 'Puy-de-Dôme'],
  ['64', 'Pyrénées-Atlantiques'], ['65', 'Hautes-Pyrénées'], ['66', 'Pyrénées-Orientales'], ['67', 'Bas-Rhin'],
  ['68', 'Haut-Rhin'], ['69', 'Rhône'], ['70', 'Haute-Saône'], ['71', 'Saône-et-Loire'],
  ['72', 'Sarthe'], ['73', 'Savoie'], ['74', 'Haute-Savoie'], ['75', 'Paris'],
  ['76', 'Seine-Maritime'], ['77', 'Seine-et-Marne'], ['78', 'Yvelines'], ['79', 'Deux-Sèvres'],
  ['80', 'Somme'], ['81', 'Tarn'], ['82', 'Tarn-et-Garonne'], ['83', 'Var'],
  ['84', 'Vaucluse'], ['85', 'Vendée'], ['86', 'Vienne'], ['87', 'Haute-Vienne'],
  ['88', 'Vosges'], ['89', 'Yonne'], ['90', 'Territoire de Belfort'], ['91', 'Essonne'],
  ['92', 'Hauts-de-Seine'], ['93', 'Seine-Saint-Denis'], ['94', 'Val-de-Marne'], ['95', 'Val-d\'Oise'],
  ['971', 'Guadeloupe'], ['972', 'Martinique'], ['973', 'Guyane'], ['974', 'La Réunion'], ['976', 'Mayotte']
];

let eventDays = [];
let chosenEvent = null;
let sheetPhotoFile = null;
let sheetPhotoRemove = false;

function flashNotice(element, message, isError) {
  if (!element) return;
  element.textContent = message || '';
  if (element.id === 'questionNotice') element.classList.toggle('hidden', !message);
  window.clearTimeout(element._noticeTimer);
  if (message && !isError) {
    element._noticeTimer = window.setTimeout(() => {
      if (element.textContent === message) element.textContent = '';
    }, 2000);
  }
}

const DEFAULT_VOLUNTEER_PHOTO = './Logos/benevole-defaut.png';

function volunteerPhotoUrl(path) {
  if (!path) return DEFAULT_VOLUNTEER_PHOTO;
  return SUPABASE_URL + '/storage/v1/object/public/volunteers/' + String(path).split('/').map(encodeURIComponent).join('/');
}

function paintSheetPhoto(src) {
  const box = $('sheetPhotoPreview');
  box.innerHTML = `<img src="${escapeHtml(src || DEFAULT_VOLUNTEER_PHOTO)}" alt="" class="w-full h-full object-cover">`;
}

function compressPhoto(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const local = URL.createObjectURL(file);
    image.onload = () => {
      const max = 720;
      const scale = Math.min(1, max / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(local);
      canvas.toBlob((blob) => {
        if (!blob) reject(new Error('photo illisible'));
        else resolve(blob);
      }, 'image/jpeg', 0.82);
    };
    image.onerror = () => {
      URL.revokeObjectURL(local);
      reject(new Error('photo illisible'));
    };
    image.src = local;
  });
}

async function saveSheetPhoto() {
  const path = currentUser.id + '/photo.jpg';
  if (sheetPhotoRemove && !sheetPhotoFile) {
    await supabaseClient.storage.from('volunteers').remove([path]);
    const { error } = await supabaseClient.rpc('nvg_volunteer_set_photo', { p_path: null });
    if (error) throw error;
    return '';
  }
  if (!sheetPhotoFile) return null;
  const blob = await compressPhoto(sheetPhotoFile);
  const { error: uploadError } = await supabaseClient.storage.from('volunteers').upload(path, blob, {
    contentType: 'image/jpeg',
    upsert: true
  });
  if (uploadError) throw uploadError;
  const { error } = await supabaseClient.rpc('nvg_volunteer_set_photo', { p_path: path });
  if (error) throw error;
  sheetPhotoFile = null;
  sheetPhotoRemove = false;
  $('sheetPhoto').value = '';
  return path;
}

const STATUS_LABELS = {
  pending: 'En attente',
  confirmed: 'Confirmé',
  waitlist: 'Liste d\'attente',
  refused: 'Refusé',
  cancelled: 'Annulé'
};

const PENDING_EMAIL_KEY = 'nvg_volunteer_pending_email';
const CONFIRM_REDIRECT = SITE_URL + '/?confirmed=1';

const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    flowType: 'implicit',
    detectSessionInUrl: true,
    storage: window.NVG_SHARED_AUTH_STORAGE || window.localStorage
  }
});

let currentUser = null;
let isVolunteer = false;
let isAdmin = false;
let liveTimer = 0;
let liveWatching = false;
const liveStamp = { questions: '', messages: '', activities: '', adminQuestions: '', inbox: '' };

function fieldBusy(id) {
  const root = $(id);
  return !!(root && document.activeElement && root.contains(document.activeElement));
}

async function refreshLive() {
  if (!currentUser || document.hidden || refreshLive.running) return;
  refreshLive.running = true;
  try {
    if (isVolunteer) {
      const { data, error } = await supabaseClient.rpc('nvg_volunteer_my_space');
      if (!error && data) {
        const questions = JSON.stringify(data.questions || []);
        const messages = JSON.stringify(data.messages || []);
        const activities = JSON.stringify(data.activities || []);
        setQuestionBadge(Number(data.unanswered || 0));
        if (questions !== liveStamp.questions && !fieldBusy('myQuestions')) {
          liveStamp.questions = questions;
          renderMyQuestions(data.questions || []);
          rememberQuestions(data.questions || []);
        }
        if (messages !== liveStamp.messages && !fieldBusy('myMessages')) {
          liveStamp.messages = messages;
          renderMyMessages(data.messages || []);
        }
        if (activities !== liveStamp.activities && !fieldBusy('myActivities')) {
          liveStamp.activities = activities;
          renderMyActivities(data.activities || []);
        }
      }
    }
    if (isAdmin) {
      const { data, error } = await supabaseClient.rpc('nvg_volunteer_admin_questions');
      if (!error) {
        const stamp = JSON.stringify(data || []);
        if (stamp !== liveStamp.adminQuestions) {
          liveStamp.adminQuestions = stamp;
          questionRows = data || [];
          renderQuestionAdmin();
          rememberAnswers(questionRows);
        }
      }
    }
    if (isAdmin && !fieldBusy('inboxList')) {
      const { data, error } = await supabaseClient.rpc('nvg_volunteer_admin_messages');
      if (!error) {
        const stamp = JSON.stringify(data || []);
        if (stamp !== liveStamp.inbox) {
          liveStamp.inbox = stamp;
          renderInbox(data || []);
        }
      }
    }
  } finally {
    refreshLive.running = false;
  }
}

function startLiveRefresh() {
  if (!liveWatching) {
    liveWatching = true;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshLive();
    });
  }
  window.clearInterval(liveTimer);
  liveTimer = window.setInterval(refreshLive, 3000);
}
let adminRows = [];
let editingVolunteerId = '';
let justConfirmed = false;

const $ = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

function departmentOptions(selected) {
  const current = String(selected || '');
  return '<option value="">Choisir</option>' + DEPARTMENTS.map(([code, name]) =>
    `<option value="${code}"${code === current ? ' selected' : ''}>${escapeHtml(code + ' — ' + name)}</option>`
  ).join('');
}

function cityWithDepartment(city, department) {
  const place = city || '—';
  const code = String(department || '').trim();
  return place + (code ? ' (' + code + ')' : '');
}

function personLabel(person) {
  const first = String(person?.first_name || '').trim();
  const last = String(person?.last_name || '').trim().toLocaleUpperCase('fr');
  const pseudo = String(person?.pseudo || person?.name || '').trim();
  const parts = [];
  if (first) parts.push(first);
  if (pseudo) parts.push('"' + pseudo + '"');
  if (last) parts.push(last);
  return parts.join(' ') || 'Sans nom';
}

function friendlyAuthError(message) {
  const raw = String(message || '');
  const lower = raw.toLowerCase();
  if (lower.includes('invalid login')) return 'e-mail ou mot de passe incorrect.';
  if (lower.includes('email not confirmed')) return 'confirme d\'abord l\'adresse e-mail reçue.';
  if (lower.includes('already registered') || lower.includes('already been registered')) return 'un compte existe déjà avec cet e-mail.';
  if (lower.includes('password')) return 'mot de passe trop court (8 caractères minimum).';
  return raw;
}

function show(id, visible) {
  const el = $(id);
  if (!el) return;
  el.classList.toggle('hidden', !visible);
  if (id === 'account') el.classList.toggle('flex', visible);
}

function showAuthForm(mode) {
  const login = mode !== 'signup' && mode !== 'confirm';
  const signup = mode === 'signup';
  const confirm = mode === 'confirm';
  $('authCard')?.classList.toggle('hidden', confirm);
  $('confirmCard')?.classList.toggle('hidden', !confirm);
  $('loginForm')?.classList.toggle('hidden', !login);
  $('signupForm')?.classList.toggle('hidden', !signup);
  $('authTabLogin')?.classList.toggle('bg-red-600', login);
  $('authTabLogin')?.classList.toggle('text-white', login);
  $('authTabLogin')?.classList.toggle('text-gray-400', !login);
  $('authTabSignup')?.classList.toggle('bg-red-600', signup);
  $('authTabSignup')?.classList.toggle('text-white', signup);
  $('authTabSignup')?.classList.toggle('text-gray-400', !signup);
  if (confirm) {
    const email = sessionStorage.getItem(PENDING_EMAIL_KEY) || '';
    $('confirmLead').textContent = email
      ? 'Un e-mail a été envoyé à ' + email + '. Copie le lien de confirmation et colle-le ici : la validation se fait sur cette page.'
      : 'Copie le lien de confirmation reçu par e-mail et colle-le ici. La validation se fait sur cette page.';
  }
}

function confirmationFromLink(raw) {
  let url;
  try { url = new URL(String(raw || '').trim()); } catch (_err) { return null; }
  const type = url.searchParams.get('type') || 'signup';
  const tokenHash = url.searchParams.get('token_hash') || url.searchParams.get('token');
  if (tokenHash) return { token_hash: tokenHash, type };
  const code = url.searchParams.get('code');
  if (code) return { code };
  const hash = new URLSearchParams((url.hash || '').replace(/^#/, ''));
  if (hash.get('access_token') && hash.get('refresh_token')) {
    return { access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token') };
  }
  return null;
}

async function applyConfirmation(payload) {
  if (payload.token_hash) {
    const { error } = await supabaseClient.auth.verifyOtp({ token_hash: payload.token_hash, type: payload.type });
    if (error) throw error;
    return;
  }
  if (payload.code) {
    const { error } = await supabaseClient.auth.exchangeCodeForSession(payload.code);
    if (error) throw error;
    return;
  }
  const { error } = await supabaseClient.auth.setSession({
    access_token: payload.access_token,
    refresh_token: payload.refresh_token
  });
  if (error) throw error;
}

async function consumeAuthReturn() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const confirmed = params.get('confirmed') === '1';
  const linkError = params.get('error_description') || params.get('error');
  if (code) {
    const { error } = await supabaseClient.auth.exchangeCodeForSession(code);
    if (error) return error.message;
    justConfirmed = true;
  } else if (confirmed || window.location.hash.includes('access_token')) {
    justConfirmed = true;
  }
  if (code || confirmed || linkError || window.location.hash.includes('access_token')) {
    window.history.replaceState({}, document.title, window.location.pathname);
  }
  return linkError;
}

function paintRoles(selected) {
  const chosen = new Set(selected || []);
  $('roleChoices').innerHTML = ROLES.map((role) => `
    <label class="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#1f293d] bg-[#07090e] text-xs text-gray-200">
      <input type="checkbox" name="role" value="${role.id}" ${chosen.has(role.id) ? 'checked' : ''} class="accent-red-600">
      ${escapeHtml(role.label)}
    </label>
  `).join('');
  syncAllBox('rolesAll', '#roleChoices input[name="role"]');
}

function syncAllBox(allId, selector) {
  const boxes = [...document.querySelectorAll(selector)];
  const all = $(allId);
  if (all) all.checked = boxes.length > 0 && boxes.every((input) => input.checked);
}

function selectedRoles() {
  return [...document.querySelectorAll('input[name="role"]:checked')].map((input) => input.value);
}

function statusLabel(status) {
  return STATUS_LABELS[status] || status || 'En attente';
}

async function signOut() {
  await supabaseClient.auth.signOut();
  window.location.href = SITE_URL + '/';
}

async function loadSession() {
  const returnError = await consumeAuthReturn();
  const { data: { session } } = await supabaseClient.auth.getSession();
  currentUser = session?.user || null;
  if (!currentUser) {
    show('guestSection', true);
    show('spaceNav', false);
    document.querySelectorAll('.space-panel').forEach((panel) => panel.classList.add('hidden'));
    show('wrongAccount', false);
    show('account', false);
    const pending = sessionStorage.getItem(PENDING_EMAIL_KEY);
    showAuthForm(pending ? 'confirm' : 'login');
    if (returnError) {
      const errorEl = pending ? $('confirmError') : $('loginError');
      errorEl.textContent = 'Validation impossible : ' + friendlyAuthError(returnError);
      errorEl.classList.remove('hidden');
    }
    window.clearInterval(liveTimer);
    return;
  }
  sessionStorage.removeItem(PENDING_EMAIL_KEY);

  const { data: profile } = await supabaseClient.from('nvg_users')
    .select('name, rank, role, first_name, last_name, birth_date, account_kind')
    .eq('id', currentUser.id)
    .maybeSingle();

  isVolunteer = profile?.account_kind === 'volunteer';
  const { data: adminFlag, error: adminError } = await supabaseClient.rpc('nvg_is_admin');
  isAdmin = !adminError && adminFlag === true;

  show('account', true);
  show('guestSection', false);
  $('accountName').textContent = personLabel(profile);
  $('accountRank').textContent = isAdmin ? 'Organisation' : (isVolunteer ? 'Bénévole' : (profile?.rank || ''));

  show('wrongAccount', !isVolunteer && !isAdmin);
  show('spaceNav', isVolunteer || isAdmin);
  document.querySelectorAll('[data-space="fiche"], [data-space="presence"], [data-space="tournois"], [data-space="contact"]').forEach((button) => {
    button.classList.toggle('hidden', !isVolunteer);
  });
  document.querySelectorAll('[data-space="planning"], [data-space="admin"], [data-space="postulants"], [data-space="messages"]').forEach((button) => {
    button.classList.toggle('hidden', !isAdmin);
  });
  $('contactForm')?.classList.toggle('hidden', !isVolunteer);
  $('questionAdmin')?.classList.toggle('hidden', !isAdmin);

  if (isVolunteer) {
    await loadSheet(profile);
    if (justConfirmed) $('welcomeConfirmed')?.classList.remove('hidden');
    await loadVolunteerSpace();
    await loadCalendar();
  }
  if (isAdmin) {
    await loadAdmin();
    fillPlanningSelects();
    await loadPlanning();
    await loadInbox();
    await loadQuestionAdmin();
    await loadCalendar();
    await loadApplicants();
  }
  if (isVolunteer || isAdmin) {
    const saved = spaceFromUrl();
    showSpace(saved || (isVolunteer ? 'fiche' : 'planning'), { replace: true });
    startLiveRefresh();
    syncQuestionPushButton();
    if (isVolunteer && 'Notification' in window && Notification.permission === 'granted') enableQuestionPush(true);
  }
  justConfirmed = false;
}

async function loadSheet(profile) {
  if (profile) {
    $('sheetName').value = profile.name || '';
    $('sheetFirstName').value = profile.first_name || '';
    $('sheetLastName').value = profile.last_name || '';
    $('sheetAge').value = ageFromBirth(profile.birth_date);
    $('sheetEmail').value = currentUser.email || '';
  }
  const { data, error } = await supabaseClient.from('nvg_volunteers')
    .select('city, department, status, admin_note, age, contact_email, photo_path, updated_at')
    .eq('user_id', currentUser.id)
    .maybeSingle();
  if (error) {
    $('sheetStatus').textContent = 'Fiche illisible pour le moment. Réessaie dans un instant.';
    return;
  }
  if (!data) return;
  $('sheetCity').value = data.city || '';
  if ($('sheetDepartment')) $('sheetDepartment').value = data.department || '';
  if (data.age) $('sheetAge').value = data.age;
  if (data.contact_email) $('sheetEmail').value = data.contact_email;
  sheetPhotoFile = null;
  sheetPhotoRemove = false;
  $('sheetPhoto').value = '';
  paintSheetPhoto(data.photo_path ? volunteerPhotoUrl(data.photo_path) + '?v=' + encodeURIComponent(data.updated_at || '') : '');
  const note = $('adminNotePublic');
  if (data.admin_note) {
    note.textContent = 'Message de l\'organisation : ' + data.admin_note;
    note.classList.remove('hidden');
  } else {
    note.classList.add('hidden');
  }
}

function renderAdmin() {
  const filter = $('adminFilter').value;
  const rows = adminRows.filter((row) => !filter || row.status === filter);
  $('adminStatus').textContent = rows.length + ' fiche' + (rows.length > 1 ? 's' : '');
  if (!rows.length) {
    $('adminList').innerHTML = '<p class="text-xs text-gray-500 italic">Aucune fiche pour ce filtre.</p>';
    return;
  }
  $('adminList').innerHTML = rows.map((row) => {
    const editing = editingVolunteerId === row.user_id;
    const field = 'w-full bg-[#07090e] border border-[#1f293d] rounded-lg px-3 py-2 text-xs text-white';
    return `
      <article class="bg-[#121722] border border-[#1f293d] rounded-2xl p-5 space-y-3" data-user="${escapeHtml(row.user_id)}">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <img src="${escapeHtml(volunteerPhotoUrl(row.photo_path))}" alt="" class="w-14 h-14 rounded-xl object-cover border border-[#1f293d] bg-black">
            <div class="min-w-0">
            ${editing ? '' : `<h3 class="text-sm font-black text-white">${escapeHtml(personLabel(row))}</h3>`}
            <p class="text-[11px] text-gray-400">${escapeHtml(row.email || '')}</p>
            </div>
          </div>
          <div class="flex shrink-0 gap-2">
            ${editing ? '' : '<button type="button" data-edit class="px-3 py-2 bg-white/5 hover:bg-white/10 border border-[#1f293d] text-gray-200 font-bold text-[10px] uppercase rounded-lg">Modifier</button>'}
            <button type="button" data-delete class="px-3 py-2 border border-red-600/50 text-red-300 hover:bg-red-600/10 font-bold text-[10px] uppercase rounded-lg">Supprimer</button>
          </div>
        </div>
        ${editing ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input data-name maxlength="40" value="${escapeHtml(row.name || '')}" placeholder="Pseudo" class="${field}">
            <input data-city maxlength="80" value="${escapeHtml(row.city || '')}" placeholder="Ville" class="${field}">
            <input data-first maxlength="60" value="${escapeHtml(row.first_name || '')}" placeholder="Prénom" class="${field}">
            <input data-last maxlength="60" value="${escapeHtml(row.last_name || '')}" placeholder="Nom" class="${field}">
            <select data-department class="${field} sm:col-span-2">${departmentOptions(row.department)}</select>
          </div>` : `<p class="text-xs text-gray-300"><span class="text-gray-500">Ville</span> · ${escapeHtml(cityWithDepartment(row.city, row.department))}</p>`}
        <div class="flex flex-col sm:flex-row gap-2">
          <input data-note type="text" maxlength="2000" value="${escapeHtml(row.admin_note || '')}" placeholder="Note interne ou message au bénévole" class="flex-1 bg-[#07090e] border border-[#1f293d] rounded-lg px-3 py-2 text-xs text-white">
          <button type="button" data-save class="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs rounded-lg">Enregistrer</button>
          ${editing ? '<button type="button" data-cancel class="px-4 py-2 bg-white/5 hover:bg-white/10 border border-[#1f293d] text-gray-300 font-bold text-xs rounded-lg">Annuler</button>' : ''}
        </div>
      </article>`;
  }).join('');

  $('adminList').querySelectorAll('[data-edit]').forEach((button) => {
    button.addEventListener('click', () => {
      editingVolunteerId = button.closest('article').getAttribute('data-user');
      renderAdmin();
    });
  });
  $('adminList').querySelectorAll('[data-cancel]').forEach((button) => {
    button.addEventListener('click', () => {
      editingVolunteerId = '';
      renderAdmin();
    });
  });
  $('adminList').querySelectorAll('[data-save]').forEach((button) => {
    button.addEventListener('click', () => {
      const article = button.closest('article');
      if (editingVolunteerId === article.getAttribute('data-user')) saveVolunteerEdit(article);
      else saveAdminRow(article);
    });
  });
  $('adminList').querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', () => deleteVolunteer(button.closest('article')));
  });
}

async function loadAdmin() {
  $('adminStatus').textContent = 'Chargement…';
  const { data, error } = await supabaseClient.rpc('nvg_volunteer_admin_list');
  if (error) {
    $('adminStatus').textContent = 'Liste indisponible : ' + error.message;
    $('adminList').innerHTML = '';
    return;
  }
  adminRows = data || [];
  renderAdmin();
}

async function saveAdminRow(article) {
  const userId = article.getAttribute('data-user');
  const row = adminRows.find((item) => item.user_id === userId);
  const status = row?.status || 'confirmed';
  const note = article.querySelector('[data-note]').value;
  const { error } = await supabaseClient.rpc('nvg_volunteer_set_status', {
    p_user_id: userId,
    p_status: status,
    p_admin_note: note
  });
  if (error) {
    $('adminStatus').textContent = 'Enregistrement impossible : ' + error.message;
    return;
  }
  if (row) {
    row.admin_note = note.trim() || null;
  }
  renderAdmin();
  flashNotice($('adminStatus'), 'Note enregistrée.');
}

async function saveVolunteerEdit(article) {
  const userId = article.getAttribute('data-user');
  const row = adminRows.find((item) => item.user_id === userId);
  const name = article.querySelector('[data-name]').value.trim();
  const firstName = article.querySelector('[data-first]').value.trim();
  const lastName = article.querySelector('[data-last]').value.trim();
  const city = article.querySelector('[data-city]').value.trim();
  const department = article.querySelector('[data-department]').value.trim();
  const note = article.querySelector('[data-note]').value;
  if (name.length < 2 || !firstName || !lastName) {
    $('adminStatus').textContent = 'Pseudo, prénom et nom sont obligatoires.';
    return;
  }
  const { error } = await supabaseClient.rpc('nvg_volunteer_admin_update', {
    p_user_id: userId,
    p_name: name,
    p_first_name: firstName,
    p_last_name: lastName,
    p_city: city,
    p_department: department,
    p_admin_note: note
  });
  if (error) {
    $('adminStatus').textContent = 'Enregistrement impossible : ' + error.message;
    return;
  }
  if (row) {
    row.name = name;
    row.first_name = firstName;
    row.last_name = lastName;
    row.city = city || null;
    row.department = department || null;
    row.admin_note = note.trim() || null;
  }
  editingVolunteerId = '';
  renderAdmin();
  flashNotice($('adminStatus'), 'Fiche enregistrée.');
}

async function deleteVolunteer(article) {
  const userId = article.getAttribute('data-user');
  const row = adminRows.find((item) => item.user_id === userId);
  const label = row ? personLabel(row) : 'ce bénévole';
  if (!window.confirm('Retirer ' + label + ' des bénévoles ? Le compte NVG n’est pas supprimé.')) return;
  article.remove();
  const { error } = await supabaseClient.rpc('nvg_volunteer_admin_delete', { p_user_id: userId });
  if (error) {
    $('adminStatus').textContent = 'Suppression impossible : ' + error.message;
    await loadAdmin();
    return;
  }
  adminRows = adminRows.filter((item) => item.user_id !== userId);
  if (editingVolunteerId === userId) editingVolunteerId = '';
  renderAdmin();
  flashNotice($('adminStatus'), 'Bénévole retiré.');
}

$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const errorEl = $('loginError');
  errorEl.classList.add('hidden');
  const { error } = await supabaseClient.auth.signInWithPassword({
    email: $('loginEmail').value.trim(),
    password: $('loginPassword').value
  });
  if (error) {
    errorEl.textContent = 'Connexion impossible : ' + friendlyAuthError(error.message);
    errorEl.classList.remove('hidden');
    if (String(error.message || '').toLowerCase().includes('not confirmed')) {
      sessionStorage.setItem(PENDING_EMAIL_KEY, $('loginEmail').value.trim());
      showAuthForm('confirm');
    }
    return;
  }
  await loadSession();
});

$('signupForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const errorEl = $('signupError');
  const infoEl = $('signupInfo');
  errorEl.classList.add('hidden');
  infoEl.classList.add('hidden');
  const fail = (message) => {
    errorEl.textContent = message;
    errorEl.classList.remove('hidden');
  };

  const name = $('signupName').value.trim();
  const firstName = $('signupFirstName').value.trim();
  const lastName = $('signupLastName').value.trim();
  const birthDate = $('signupBirthDate').value;
  const email = $('signupEmail').value.trim();
  const password = $('signupPassword').value;
  const confirm = $('signupConfirm').value;

  if (name.length < 2) { fail('Choisis un pseudo d\'au moins 2 caractères.'); return; }
  if (!firstName || !lastName || !birthDate) { fail('Renseigne ton prénom, ton nom et ta date de naissance.'); return; }
  if (password.length < 8) { fail('Le mot de passe doit contenir au moins 8 caractères.'); return; }
  if (password !== confirm) { fail('Les deux mots de passe ne correspondent pas.'); return; }

  const btn = $('signupSubmit');
  btn.disabled = true;
  btn.textContent = 'Création…';
  try {
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
          first_name: firstName,
          last_name: lastName,
          birth_date: birthDate,
          account_kind: 'volunteer'
        },
        emailRedirectTo: SITE_URL + '/?confirmed=1'
      }
    });
    if (error) throw error;
    if (data.session) {
      justConfirmed = true;
      sessionStorage.removeItem(PENDING_EMAIL_KEY);
      await loadSession();
    } else {
      sessionStorage.setItem(PENDING_EMAIL_KEY, email);
      $('signupForm').reset();
      showAuthForm('confirm');
    }
  } catch (err) {
    fail('Création impossible : ' + friendlyAuthError(err.message || err));
  } finally {
    btn.disabled = false;
    btn.textContent = 'Créer mon compte bénévole';
  }
});

$('sheetForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const status = $('sheetStatus');
  status.textContent = 'Enregistrement…';
  const { error } = await supabaseClient.rpc('nvg_volunteer_save_identity', {
    p_name: $('sheetName').value.trim(),
    p_first_name: $('sheetFirstName').value.trim(),
    p_last_name: $('sheetLastName').value.trim(),
    p_age: Number($('sheetAge').value),
    p_city: $('sheetCity').value.trim(),
    p_department: $('sheetDepartment').value.trim(),
    p_email: $('sheetEmail').value.trim()
  });
  if (error) {
    status.textContent = 'Enregistrement impossible : ' + (error.message || error);
    return;
  }
  try {
    const path = await saveSheetPhoto();
    if (path !== null) paintSheetPhoto(path ? volunteerPhotoUrl(path) + '?v=' + Date.now() : '');
  } catch (err) {
    status.textContent = 'Fiche enregistrée, photo impossible : ' + (err.message || err);
    return;
  }
  flashNotice(status, 'Enregistré.');
  $('accountName').textContent = personLabel({
    first_name: $('sheetFirstName').value.trim(),
    last_name: $('sheetLastName').value.trim(),
    name: $('sheetName').value.trim()
  });
});

$('sheetPhoto').addEventListener('change', () => {
  const file = $('sheetPhoto').files && $('sheetPhoto').files[0];
  sheetPhotoFile = file || null;
  sheetPhotoRemove = false;
  if (!file) return;
  paintSheetPhoto(URL.createObjectURL(file));
});

$('sheetPhotoClear').addEventListener('click', () => {
  sheetPhotoFile = null;
  sheetPhotoRemove = true;
  $('sheetPhoto').value = '';
  paintSheetPhoto('');
});

$('confirmSubmit').addEventListener('click', async () => {
  const errorEl = $('confirmError');
  const infoEl = $('confirmInfo');
  errorEl.classList.add('hidden');
  infoEl.classList.add('hidden');
  const payload = confirmationFromLink($('confirmLink').value);
  if (!payload) {
    errorEl.textContent = 'Colle le lien complet reçu dans l\'e-mail de confirmation.';
    errorEl.classList.remove('hidden');
    return;
  }
  $('confirmSubmit').disabled = true;
  try {
    await applyConfirmation(payload);
    justConfirmed = true;
    $('confirmLink').value = '';
    await loadSession();
  } catch (err) {
    errorEl.textContent = 'Validation impossible : ' + friendlyAuthError(err.message || err);
    errorEl.classList.remove('hidden');
  } finally {
    $('confirmSubmit').disabled = false;
  }
});

$('resendConfirm').addEventListener('click', async () => {
  const errorEl = $('confirmError');
  const infoEl = $('confirmInfo');
  errorEl.classList.add('hidden');
  infoEl.classList.add('hidden');
  const email = sessionStorage.getItem(PENDING_EMAIL_KEY) || '';
  if (!email) {
    errorEl.textContent = 'Saisis à nouveau ton e-mail depuis « Créer un compte » pour renvoyer le message.';
    errorEl.classList.remove('hidden');
    return;
  }
  const { error } = await supabaseClient.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: CONFIRM_REDIRECT }
  });
  if (error) {
    errorEl.textContent = 'Envoi impossible : ' + friendlyAuthError(error.message);
    errorEl.classList.remove('hidden');
    return;
  }
  infoEl.textContent = 'E-mail renvoyé à ' + email + '.';
  infoEl.classList.remove('hidden');
});

$('adminFilter').addEventListener('change', renderAdmin);

let presenceSet = new Set();
let planningData = { volunteers: [], activities: [] };
let questionRows = [];
let calendarRows = [];
let applyCaptcha = 0;

function dayText(value) {
  return String(value || '').slice(0, 10);
}

function sectorLabel(id) {
  return ROLES.find((role) => role.id === id)?.label || id || '';
}

function slotLabel(id) {
  return SLOTS.find((slot) => slot.id === id)?.label || id || '';
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function expandDays(start, end) {
  const days = [];
  if (!start) return days;
  const cur = new Date(String(start).slice(0, 10) + 'T12:00:00');
  const last = new Date(String(end || start).slice(0, 10) + 'T12:00:00');
  if (Number.isNaN(cur.getTime()) || Number.isNaN(last.getTime())) return days;
  const fmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  while (cur <= last && days.length < 31) {
    days.push({
      day: cur.getFullYear() + '-' + pad2(cur.getMonth() + 1) + '-' + pad2(cur.getDate()),
      label: fmt.format(cur)
    });
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}

function applyEvent(event) {
  const start = event && (event.date_debut || event.dateDebut);
  chosenEvent = start ? {
    id: event.id,
    title: event.title || 'Événement',
    date_debut: String(start).slice(0, 10),
    date_fin: String(event.date_fin || event.dateFin || start).slice(0, 10)
  } : null;
  eventDays = chosenEvent ? expandDays(chosenEvent.date_debut, chosenEvent.date_fin) : [];
  const intro = $('presenceIntro');
  if (intro) {
    intro.textContent = chosenEvent
      ? 'Présences pour ' + chosenEvent.title + ', du ' + dayLabel(chosenEvent.date_debut) + ' au ' + dayLabel(chosenEvent.date_fin) + '.'
      : 'L\'organisation n\'a pas encore choisi l\'événement dans le planning.';
  }
  const hint = $('planningEventHint');
  if (hint) {
    hint.textContent = chosenEvent
      ? eventDays.length + ' jour(s), du ' + dayLabel(chosenEvent.date_debut) + ' au ' + dayLabel(chosenEvent.date_fin) + '.'
      : 'Sans événement, les présences et les activités ne peuvent pas être enregistrées.';
  }
  if ($('activityDay')) fillPlanningSelects();
}

function dayLabel(day) {
  return eventDays.find((item) => item.day === dayText(day))?.label || dayText(day);
}

function spaceFromUrl() {
  const name = new URLSearchParams(window.location.search).get('tab');
  const button = name && document.querySelector(`[data-space="${name}"]`);
  if (!button || button.classList.contains('hidden')) return null;
  return name;
}

function showSpace(name, options = {}) {
  const panels = {
    fiche: 'volunteerSection',
    tournois: 'tournoisSection',
    presence: 'presenceSection',
    planning: 'planningSection',
    postulants: 'postulantsSection',
    contact: 'contactSection',
    messages: 'messagesSection',
    questions: 'questionsSection',
    admin: 'adminSection'
  };
  if (!panels[name]) return;
  document.querySelectorAll('.space-panel').forEach((panel) => panel.classList.add('hidden'));
  $(panels[name])?.classList.remove('hidden');
  document.querySelectorAll('.space-tab').forEach((button) => {
    const on = button.dataset.space === name;
    button.classList.toggle('bg-red-600', on);
    button.classList.toggle('text-white', on);
    button.classList.toggle('border-red-600', on);
  });
  if (name === 'questions' || name === 'contact' || name === 'messages') refreshLive();
  if (options.remember === false) return;
  const url = new URL(window.location.href);
  url.searchParams.delete('confirmed');
  url.searchParams.set('tab', name);
  const next = url.pathname + url.search;
  const current = window.location.pathname + window.location.search;
  if (current === next) return;
  const state = { tab: name };
  if (options.replace) window.history.replaceState(state, '', next);
  else window.history.pushState(state, '', next);
}

window.addEventListener('popstate', () => {
  const name = spaceFromUrl();
  if (name) showSpace(name, { remember: false });
});

function fillPlanningSelects() {
  const sectorOptions = ROLES.map((role) => `<option value="${role.id}">${escapeHtml(role.label)}</option>`).join('');
  const dayOptions = eventDays.map((day) => `<option value="${day.day}">${escapeHtml(day.label)}</option>`).join('');
  const slotOptions = SLOTS.map((slot) => `<option value="${slot.id}">${escapeHtml(slot.label)}</option>`).join('');
  $('activitySector').innerHTML = sectorOptions;
  $('activityDay').innerHTML = dayOptions || '<option value="">Aucune date</option>';
  $('activitySlot').innerHTML = slotOptions;
  $('planningSector').innerHTML = `<option value="">Tous les secteurs</option>${sectorOptions}`;
  $('planningDay').innerHTML = `<option value="">Toutes les dates</option>${dayOptions}`;
  $('questionSector').innerHTML = sectorOptions;
}

function renderPresence() {
  if (!eventDays.length) {
    $('presenceBoard').innerHTML = '<p class="text-xs text-gray-500">Aucun jour pour le moment. L\'organisation choisit l\'événement dans le planning.</p>';
    $('presenceSave')?.classList.add('hidden');
    return;
  }
  $('presenceSave')?.classList.remove('hidden');
  $('presenceBoard').innerHTML = eventDays.map((day) => `
    <article class="bg-[#121722] border border-[#1f293d] rounded-2xl p-4">
      <p class="text-sm font-black text-white">${escapeHtml(day.label)}</p>
      <div class="mt-3 flex flex-wrap gap-2">
        ${SLOTS.map((slot) => `
          <label class="inline-flex items-center gap-2 rounded-xl border border-[#1f293d] bg-[#07090e] px-3 py-2 text-xs text-gray-200">
            <input type="checkbox" data-presence="${day.day}|${slot.id}" ${presenceSet.has(day.day + '|' + slot.id) ? 'checked' : ''} class="accent-red-600">
            ${escapeHtml(slot.label)}
          </label>`).join('')}
      </div>
    </article>`).join('');
}

function renderMyActivities(list) {
  if (!list.length) {
    $('myActivities').innerHTML = '<p class="text-xs text-gray-500">Aucune activité ne t\'est encore attribuée.</p>';
    return;
  }
  $('myActivities').innerHTML = list.map((item) => `
    <article class="rounded-xl border border-[#1f293d] bg-[#121722] px-4 py-3">
      <p class="text-sm font-black text-white">${escapeHtml(item.title)}</p>
      <p class="text-[11px] text-gray-400">${escapeHtml(sectorLabel(item.sector))} · ${escapeHtml(dayLabel(item.day))} · ${escapeHtml(slotLabel(item.slot))}</p>
      ${item.details ? `<p class="mt-1 text-xs text-gray-300">${escapeHtml(item.details)}</p>` : ''}
    </article>`).join('');
}

function renderMyMessages(list) {
  if (!list.length) {
    $('myMessages').innerHTML = '';
    return;
  }
  $('myMessages').innerHTML = list.map((item) => `
    <article class="rounded-xl border border-[#1f293d] bg-[#121722] px-4 py-3 space-y-1" data-message="${escapeHtml(item.id)}">
      <div class="flex items-start justify-between gap-3">
        <p class="text-sm font-black text-white">${escapeHtml(item.subject)}</p>
        <button type="button" data-delete-message class="text-[11px] font-bold text-red-400">Supprimer</button>
      </div>
      <p class="text-xs text-gray-300">${escapeHtml(item.body)}</p>
      <p class="text-xs ${item.reply ? 'text-emerald-300' : 'text-gray-500'}">${item.reply ? 'Réponse : ' + escapeHtml(item.reply) : 'En attente d\'une réponse.'}</p>
    </article>`).join('');
}

async function deleteMessage(article, reload) {
  if (!window.confirm('Supprimer ce message ?')) return;
  const { error } = await supabaseClient.rpc('nvg_volunteer_delete_message', { p_id: article.dataset.message });
  if (error) {
    window.alert(error.message);
    return;
  }
  const group = article.closest('details');
  const inInbox = Boolean(article.closest('#inboxList'));
  article.remove();
  if (group && !group.querySelector('[data-message]')) group.remove();
  if (inInbox && !$('inboxList').querySelector('[data-message]')) {
    $('inboxList').innerHTML = '<p class="text-xs text-gray-500 italic">Aucun message.</p>';
  }
  await reload();
}

function renderMyQuestions(list) {
  if (!list.length) {
    $('myQuestions').innerHTML = '<p class="text-xs text-gray-500">Aucune question pour le moment.</p>';
    return;
  }
  $('myQuestions').innerHTML = list.map((item) => {
    const selected = new Set(String(item.answer || '').split(',').map((choice) => choice.trim()));
    const field = item.kind === 'yesno'
      ? `<select data-answer class="w-full bg-[#07090e] border border-[#1f293d] rounded-xl px-3 py-2 text-sm text-white"><option value="">Choisir</option><option ${item.answer === 'Oui' ? 'selected' : ''}>Oui</option><option ${item.answer === 'Non' ? 'selected' : ''}>Non</option></select>`
      : item.kind === 'choice'
        ? `<select data-answer class="w-full bg-[#07090e] border border-[#1f293d] rounded-xl px-3 py-2 text-sm text-white"><option value="">Choisir</option>${(item.choices || []).map((choice) => `<option ${item.answer === choice ? 'selected' : ''}>${escapeHtml(choice)}</option>`).join('')}</select>`
        : item.kind === 'multi'
          ? `<div class="space-y-1">${(item.choices || []).map((choice) => `
              <label class="flex items-center gap-2 text-sm text-gray-200">
                <input type="checkbox" data-answer-choice value="${escapeHtml(choice)}" ${selected.has(choice) ? 'checked' : ''} class="accent-red-600">
                ${escapeHtml(choice)}
              </label>`).join('')}</div>`
          : `<input data-answer type="text" maxlength="2000" value="${escapeHtml(item.answer || '')}" class="w-full bg-[#07090e] border border-[#1f293d] rounded-xl px-3 py-2 text-sm text-white">`;
    return `
      <article class="rounded-2xl border border-[#1f293d] bg-[#121722] p-4 space-y-2" data-question="${escapeHtml(item.id)}">
        <p class="text-sm font-black text-white">${escapeHtml(item.label)} ${item.answer ? '' : '<span class="text-[10px] text-red-400">À répondre</span>'}</p>
        ${item.help ? `<p class="text-xs text-gray-400">${escapeHtml(item.help)}</p>` : ''}
        ${field}
        <button type="button" data-send-answer class="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs rounded-lg">Enregistrer</button>
      </article>`;
  }).join('');
}

let seenQuestionIds = null;
let seenAnswerCount = null;

function rememberAnswers(rows) {
  const count = (rows || []).reduce((sum, row) => sum + ((row.answers || []).length), 0);
  if (seenAnswerCount !== null && count > seenAnswerCount) {
    const notice = $('questionNotice');
    const added = count - seenAnswerCount;
    notice.textContent = added > 1 ? added + ' nouvelles réponses' : 'Nouvelle réponse';
    notice.classList.remove('hidden');
  }
  seenAnswerCount = count;
}

function rememberQuestions(list) {
  const items = list || [];
  const ids = new Set(items.map((item) => item.id));
  if (seenQuestionIds) {
    const fresh = items.filter((item) => item.id && !seenQuestionIds.has(item.id));
    if (fresh.length) {
      const notice = $('questionNotice');
      notice.textContent = fresh.length > 1
        ? fresh.length + ' nouvelles questions'
        : 'Nouvelle question : ' + (fresh[0].label || '');
      notice.classList.remove('hidden');
    }
  }
  seenQuestionIds = ids;
}

function syncQuestionPushButton() {
  const button = $('enableQuestionPush');
  if (!button) return;
  const available = isVolunteer && 'Notification' in window && Notification.permission !== 'granted';
  button.classList.toggle('hidden', !available);
}

function pushKeyBytes(value) {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function enableQuestionPush(silent) {
  if (!isVolunteer || !('Notification' in window) || !('serviceWorker' in navigator)) return;
  const permission = silent ? Notification.permission : await Notification.requestPermission();
  syncQuestionPushButton();
  if (permission !== 'granted') {
    if (!silent) flashNotice($('questionNotice'), 'Notifications bloquées par le navigateur.', true);
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    const subscription = (await registration.pushManager.getSubscription()) || await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: pushKeyBytes('BPsir4XP8frRCjKIWrnNcXKEe48Zwe5GnNoSQbJcOwe1QORyaO7Opu8xHjMOHiavPm85OFKXlFBWBqbX-KgttbI')
    });
    await supabaseClient.from('nvg_subscriptions').delete()
      .eq('user_id', currentUser.id)
      .filter('subscription->>endpoint', 'eq', subscription.endpoint);
    const { error } = await supabaseClient.from('nvg_subscriptions').insert([{
      user_id: currentUser.id,
      subscription
    }]);
    if (error) throw error;
    if (!silent) flashNotice($('questionNotice'), 'Notifications activées sur cet appareil.');
  } catch (err) {
    if (!silent) flashNotice($('questionNotice'), err.message || 'Activation impossible.', true);
  }
  syncQuestionPushButton();
}

function setQuestionBadge(count) {
  const badge = $('questionBadge');
  badge.textContent = String(count);
  badge.classList.toggle('hidden', count < 1);
}

async function loadVolunteerSpace() {
  const { data, error } = await supabaseClient.rpc('nvg_volunteer_my_space');
  if (error) {
    $('presenceStatus').textContent = 'Espace indisponible : ' + error.message;
    return;
  }
  const space = data || {};
  presenceSet = new Set((space.presence || []).map((item) => dayText(item.day) + '|' + item.slot));
  renderPresence();
  renderMyActivities(space.activities || []);
  renderMyMessages(space.messages || []);
  renderMyQuestions(space.questions || []);
  setQuestionBadge(Number(space.unanswered || 0));
  seenQuestionIds = new Set((space.questions || []).map((item) => item.id));
  liveStamp.questions = JSON.stringify(space.questions || []);
  liveStamp.messages = JSON.stringify(space.messages || []);
  liveStamp.activities = JSON.stringify(space.activities || []);
}

function presentOn(volunteer, day, slot) {
  return (volunteer.presence || []).some((item) => dayText(item.day) === dayText(day) && item.slot === slot);
}

function renderPlanning() {
  const sector = $('planningSector').value;
  const day = $('planningDay').value;
  const rows = (planningData.activities || []).filter((item) => (
    (!sector || item.sector === sector) && (!day || dayText(item.day) === day)
  ));
  if (!rows.length) {
    $('planningBoard').innerHTML = '<p class="text-xs text-gray-500 italic">Aucune activité pour ce filtre.</p>';
    return;
  }
  $('planningBoard').innerHTML = rows.map((item) => {
    const members = new Set(item.members || []);
    const people = (planningData.volunteers || []).slice().sort((a, b) => {
      const ap = presentOn(a, item.day, item.slot) ? 0 : 1;
      const bp = presentOn(b, item.day, item.slot) ? 0 : 1;
      return ap - bp || personLabel(a).localeCompare(personLabel(b), 'fr');
    });
    return `
      <article class="rounded-2xl border border-[#1f293d] bg-[#121722] p-4 space-y-3" data-activity="${escapeHtml(item.id)}">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p class="text-sm font-black text-white">${escapeHtml(item.title)}</p>
            <p class="text-[11px] text-gray-400">${escapeHtml(sectorLabel(item.sector))} · ${escapeHtml(dayLabel(item.day))} · ${escapeHtml(slotLabel(item.slot))} · ${members.size}/${item.needed}</p>
            ${item.details ? `<p class="mt-1 text-xs text-gray-300">${escapeHtml(item.details)}</p>` : ''}
          </div>
          <div class="flex gap-2">
            <button type="button" data-edit-activity class="px-3 py-2 text-[11px] font-bold text-amber-300">Modifier</button>
            <button type="button" data-delete-activity class="px-3 py-2 text-[11px] font-bold text-red-400">Supprimer</button>
          </div>
        </div>
        <div class="max-h-40 space-y-1 overflow-auto">
          ${people.map((person) => `
            <label class="flex items-center gap-2 text-xs ${presentOn(person, item.day, item.slot) ? 'text-gray-200' : 'text-gray-500'}">
              <input type="checkbox" data-member="${escapeHtml(person.user_id)}" ${members.has(person.user_id) ? 'checked' : ''} class="accent-red-600">
              ${escapeHtml(personLabel(person))}
              <span class="text-[10px]">${(person.roles || []).map(sectorLabel).join(', ') || 'sans secteur'}${presentOn(person, item.day, item.slot) ? '' : ' · pas déclaré présent'}</span>
            </label>`).join('')}
        </div>
        <button type="button" data-save-members class="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs rounded-lg">Enregistrer l'équipe</button>
      </article>`;
  }).join('');
}

async function loadPlanning() {
  const { data, error } = await supabaseClient.rpc('nvg_volunteer_planning');
  if (error) {
    $('planningBoard').innerHTML = `<p class="text-xs text-red-400">${escapeHtml(error.message)}</p>`;
    return;
  }
  planningData = data || { volunteers: [], activities: [] };
  renderPlanning();
  fillQuestionUsers();
}

function renderInbox(list) {
  if (!list.length) {
    $('inboxList').innerHTML = '<p class="text-xs text-gray-500 italic">Aucun message.</p>';
    return;
  }
  const groups = new Map();
  list.forEach((item) => {
    const key = item.user_id || item.email || item.name || item.id;
    if (!groups.has(key)) groups.set(key, { label: personLabel(item), email: item.email, latest: item.created_at, messages: [] });
    const group = groups.get(key);
    group.messages.push(item);
    if (String(item.created_at) > String(group.latest)) group.latest = item.created_at;
  });
  const people = [...groups.values()].sort((a, b) => String(b.latest).localeCompare(String(a.latest)));
  $('inboxList').innerHTML = people.map((group) => `
    <details open class="rounded-2xl border border-[#1f293d] bg-[#07090e] p-4 space-y-3">
      <summary class="cursor-pointer text-sm font-black text-white">${escapeHtml(group.label || 'Sans nom')} <span class="text-[11px] font-bold text-gray-400">${escapeHtml(group.email || '')} · ${group.messages.length} message${group.messages.length > 1 ? 's' : ''}</span></summary>
      <div class="space-y-3 pt-3">
        ${group.messages.map((item) => `
          <article class="rounded-2xl border border-[#1f293d] bg-[#121722] p-4 space-y-2" data-message="${escapeHtml(item.id)}">
            <div class="flex items-start justify-between gap-3">
              <p class="text-sm font-black text-white">${escapeHtml(item.subject)}</p>
              <button type="button" data-delete-message class="text-[11px] font-bold text-red-400">Supprimer</button>
            </div>
            <p class="text-xs text-gray-300">${escapeHtml(item.body)}</p>
            <textarea data-reply rows="2" class="w-full bg-[#07090e] border border-[#1f293d] rounded-xl px-3 py-2 text-xs text-white" placeholder="Réponse">${escapeHtml(item.reply || '')}</textarea>
            <button type="button" data-send-reply class="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs rounded-lg">Répondre</button>
          </article>`).join('')}
      </div>
    </details>`).join('');
}

async function loadInbox() {
  const { data, error } = await supabaseClient.rpc('nvg_volunteer_admin_messages');
  if (error) {
    $('inboxList').innerHTML = `<p class="text-xs text-red-400">${escapeHtml(error.message)}</p>`;
    return;
  }
  renderInbox(data || []);
  liveStamp.inbox = JSON.stringify(data || []);
}

function fillQuestionUsers(selected) {
  const chosen = new Set(selected || []);
  const people = planningData.volunteers?.length ? planningData.volunteers : adminRows;
  $('questionUsers').innerHTML = people.map((person) => `
    <label class="flex items-center gap-2 text-xs text-gray-200">
      <input type="checkbox" data-question-user="${escapeHtml(person.user_id)}" ${chosen.has(person.user_id) ? 'checked' : ''} class="accent-red-600">
      ${escapeHtml(personLabel(person))}
    </label>`).join('') || '<p class="text-xs text-gray-500">Aucun bénévole pour le moment.</p>';
}

function renderQuestionAdmin() {
  if (!questionRows.length) {
    $('questionAdminList').innerHTML = '<p class="text-xs text-gray-500 italic">Aucune question.</p>';
    return;
  }
  $('questionAdminList').innerHTML = questionRows.map((item) => {
    const who = item.target === 'all' ? 'Tous les bénévoles' : item.target === 'sector' ? sectorLabel(item.sector) : 'Bénévoles choisis';
    const answers = (item.answers || []).map((answer) => {
      if (item.kind !== 'multi') return `<p>${escapeHtml(personLabel(answer))} : ${escapeHtml(answer.answer)}</p>`;
      const lines = String(answer.answer || '').split(',').map((choice) => choice.trim()).filter(Boolean);
      return `<p>${escapeHtml(personLabel(answer))}</p>${lines.map((choice) => `<p>- ${escapeHtml(choice)}</p>`).join('')}`;
    }).join('');
    return `
      <article class="rounded-2xl border border-[#1f293d] bg-[#121722] p-4 space-y-2" data-admin-question="${escapeHtml(item.id)}">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p class="text-sm font-black text-white">${escapeHtml(item.label)}</p>
            <p class="text-[11px] text-gray-400">${escapeHtml(who)} · ${(item.answers || []).length} réponse(s)</p>
          </div>
          <div class="flex gap-2">
            <button type="button" data-edit-question class="text-[11px] font-bold text-amber-300">Modifier</button>
            <button type="button" data-delete-question class="text-[11px] font-bold text-red-400">Supprimer</button>
          </div>
        </div>
        ${answers ? `<div class="space-y-0.5 text-xs text-gray-300">${answers}</div>` : ''}
      </article>`;
  }).join('');
}

async function loadQuestionAdmin() {
  const { data, error } = await supabaseClient.rpc('nvg_volunteer_admin_questions');
  if (error) {
    $('questionAdminList').innerHTML = `<p class="text-xs text-red-400">${escapeHtml(error.message)}</p>`;
    return;
  }
  questionRows = data || [];
  renderQuestionAdmin();
  liveStamp.adminQuestions = JSON.stringify(questionRows);
  seenAnswerCount = questionRows.reduce((sum, row) => sum + ((row.answers || []).length), 0);
}

function resetActivityForm() {
  $('activityForm').reset();
  $('activityId').value = '';
  $('activityNeeded').value = '1';
  $('activityCancel').classList.add('hidden');
}

function resetQuestionForm() {
  $('questionForm').reset();
  $('questionId').value = '';
  $('questionSector').classList.add('hidden');
  $('questionUsers').classList.add('hidden');
  $('questionChoices').classList.add('hidden');
  $('questionCancel').classList.add('hidden');
  fillQuestionUsers();
}

$('spaceNav').addEventListener('click', (event) => {
  const button = event.target.closest('[data-space]');
  if (button && !button.classList.contains('hidden')) showSpace(button.dataset.space);
});

$('presenceSave').addEventListener('click', async () => {
  const items = [...document.querySelectorAll('[data-presence]:checked')].map((input) => {
    const [day, slot] = input.dataset.presence.split('|');
    return { day, slot };
  });
  flashNotice($('presenceStatus'), 'Enregistrement…', true);
  const { error } = await supabaseClient.rpc('nvg_volunteer_set_presence', { p_items: items });
  flashNotice($('presenceStatus'), error ? 'Enregistrement impossible : ' + error.message : 'Présences enregistrées.', !!error);
  if (!error && isAdmin) await loadPlanning();
});

$('activityForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  flashNotice($('activityStatus'), 'Enregistrement…', true);
  const { error } = await supabaseClient.rpc('nvg_volunteer_activity_save', {
    p_id: $('activityId').value || null,
    p_sector: $('activitySector').value,
    p_day: $('activityDay').value,
    p_slot: $('activitySlot').value,
    p_title: $('activityTitle').value.trim(),
    p_details: $('activityDetails').value.trim(),
    p_needed: Number($('activityNeeded').value)
  });
  flashNotice($('activityStatus'), error ? 'Enregistrement impossible : ' + error.message : 'Activité enregistrée.', !!error);
  if (!error) {
    resetActivityForm();
    await loadPlanning();
  }
});

$('activityCancel').addEventListener('click', resetActivityForm);
$('planningSector').addEventListener('change', renderPlanning);
$('planningDay').addEventListener('change', renderPlanning);

$('planningBoard').addEventListener('click', async (event) => {
  const article = event.target.closest('[data-activity]');
  if (!article) return;
  const id = article.dataset.activity;
  const item = (planningData.activities || []).find((activity) => activity.id === id);
  if (event.target.closest('[data-edit-activity]') && item) {
    $('activityId').value = item.id;
    $('activitySector').value = item.sector;
    $('activityDay').value = dayText(item.day);
    $('activitySlot').value = item.slot;
    $('activityTitle').value = item.title || '';
    $('activityDetails').value = item.details || '';
    $('activityNeeded').value = item.needed || 1;
    $('activityCancel').classList.remove('hidden');
    $('activityForm').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  if (event.target.closest('[data-delete-activity]')) {
    if (!window.confirm('Supprimer cette activité ?')) return;
    const { error } = await supabaseClient.rpc('nvg_volunteer_activity_delete', { p_id: id });
    flashNotice($('activityStatus'), error ? error.message : 'Activité supprimée.', !!error);
    if (!error) {
      article.remove();
      if (!$('planningBoard').querySelector('[data-activity]')) {
        $('planningBoard').innerHTML = '<p class="text-xs text-gray-500 italic">Aucune activité pour ce filtre.</p>';
      }
      await loadPlanning();
    }
    return;
  }
  if (event.target.closest('[data-save-members]')) {
    const users = [...article.querySelectorAll('[data-member]:checked')].map((input) => input.dataset.member);
    const { error } = await supabaseClient.rpc('nvg_volunteer_activity_set_members', { p_id: id, p_users: users });
    flashNotice($('activityStatus'), error ? error.message : 'Équipe enregistrée.', !!error);
    if (!error) await loadPlanning();
  }
});

$('contactForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  flashNotice($('contactStatus'), 'Envoi…', true);
  const { error } = await supabaseClient.rpc('nvg_volunteer_send_message', {
    p_subject: $('contactSubject').value.trim(),
    p_body: $('contactBody').value.trim()
  });
  if (error) {
    flashNotice($('contactStatus'), 'Envoi impossible : ' + error.message, true);
    return;
  }
  $('contactForm').reset();
  flashNotice($('contactStatus'), 'Message envoyé.');
  await loadVolunteerSpace();
  if (isAdmin) await loadInbox();
});

$('myMessages').addEventListener('click', (event) => {
  const button = event.target.closest('[data-delete-message]');
  if (!button) return;
  const article = button.closest('[data-message]');
  deleteMessage(article, async () => {
    await loadVolunteerSpace();
    if (isAdmin) await loadInbox();
  });
});

$('inboxList').addEventListener('click', async (event) => {
  const article = event.target.closest('[data-message]');
  if (!article) return;
  if (event.target.closest('[data-delete-message]')) {
    await deleteMessage(article, async () => {
      await loadInbox();
      if (isVolunteer) await loadVolunteerSpace();
    });
    return;
  }
  const button = event.target.closest('[data-send-reply]');
  if (!button) return;
  const { error } = await supabaseClient.rpc('nvg_volunteer_reply_message', {
    p_id: article.dataset.message,
    p_reply: article.querySelector('[data-reply]').value.trim()
  });
  if (error) {
    button.insertAdjacentText('afterend', ' ' + error.message);
    return;
  }
  await loadInbox();
});

$('questionTarget').addEventListener('change', () => {
  $('questionSector').classList.toggle('hidden', $('questionTarget').value !== 'sector');
  $('questionUsers').classList.toggle('hidden', $('questionTarget').value !== 'users');
});

$('questionKind').addEventListener('change', () => {
  $('questionChoices').classList.toggle('hidden', !['choice', 'multi'].includes($('questionKind').value));
});

$('questionForm').addEventListener('input', () => flashNotice($('questionStatus'), ''));

$('questionForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const users = [...document.querySelectorAll('[data-question-user]:checked')].map((input) => input.dataset.questionUser);
  const choices = $('questionChoices').value.split(',').map((choice) => choice.trim()).filter(Boolean);
  flashNotice($('questionStatus'), 'Enregistrement…', true);
  const creating = !$('questionId').value;
  const label = $('questionLabel').value.trim();
  const { data: questionId, error } = await supabaseClient.rpc('nvg_volunteer_question_save', {
    p_id: $('questionId').value || null,
    p_label: label,
    p_help: $('questionHelp').value.trim(),
    p_kind: $('questionKind').value,
    p_choices: choices,
    p_target: $('questionTarget').value,
    p_sector: $('questionSector').value,
    p_users: users
  });
  flashNotice($('questionStatus'), error ? 'Enregistrement impossible : ' + error.message : 'Question enregistrée.', !!error);
  if (!error) {
    if (creating && questionId) {
      const { data: ids } = await supabaseClient.rpc('nvg_volunteer_question_recipients', { p_id: questionId });
      if (ids && ids.length) {
        await supabaseClient.functions.invoke('send-push', {
          body: {
            record: {
              title: 'Question bénévole',
              body: label,
              user_ids: ids,
              url: SITE_URL + '/?tab=questions'
            }
          }
        });
      }
    }
    resetQuestionForm();
    await loadQuestionAdmin();
    if (isVolunteer) await loadVolunteerSpace();
  }
});

$('questionCancel').addEventListener('click', resetQuestionForm);
$('enableQuestionPush').addEventListener('click', () => enableQuestionPush(false));

$('questionAdminList').addEventListener('click', async (event) => {
  const article = event.target.closest('[data-admin-question]');
  if (!article) return;
  const item = questionRows.find((question) => question.id === article.dataset.adminQuestion);
  if (event.target.closest('[data-edit-question]') && item) {
    $('questionId').value = item.id;
    $('questionLabel').value = item.label || '';
    $('questionHelp').value = item.help || '';
    $('questionKind').value = item.kind;
    $('questionTarget').value = item.target;
    $('questionChoices').value = (item.choices || []).join(', ');
    $('questionChoices').classList.toggle('hidden', !['choice', 'multi'].includes(item.kind));
    $('questionSector').value = item.sector || $('questionSector').value;
    $('questionSector').classList.toggle('hidden', item.target !== 'sector');
    $('questionUsers').classList.toggle('hidden', item.target !== 'users');
    fillQuestionUsers(item.users || []);
    $('questionCancel').classList.remove('hidden');
    return;
  }
  if (event.target.closest('[data-delete-question]')) {
    if (!window.confirm('Supprimer cette question et ses réponses ?')) return;
    const { error } = await supabaseClient.rpc('nvg_volunteer_question_delete', { p_id: article.dataset.adminQuestion });
    flashNotice($('questionStatus'), error ? error.message : 'Question supprimée.', !!error);
    if (!error) {
      article.remove();
      if (!$('questionAdminList').querySelector('[data-admin-question]')) {
        $('questionAdminList').innerHTML = '<p class="text-xs text-gray-500 italic">Aucune question.</p>';
      }
      await loadQuestionAdmin();
    }
  }
});

$('myQuestions').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-send-answer]');
  if (!button) return;
  const article = button.closest('[data-question]');
  const checked = [...article.querySelectorAll('[data-answer-choice]:checked')].map((input) => input.value);
  const field = article.querySelector('[data-answer]');
  const answer = checked.length ? checked.join(', ') : (field ? field.value.trim() : '');
  const { error } = await supabaseClient.rpc('nvg_volunteer_answer', {
    p_question: article.dataset.question,
    p_answer: answer
  });
  if (error) {
    button.insertAdjacentText('afterend', ' ' + error.message);
    return;
  }
  await loadVolunteerSpace();
});

window.showAuthForm = showAuthForm;

function frDay(value) {
  const day = dayText(value);
  if (!/^\d{4}-\d{2}-\d{2}/.test(day)) return '';
  return new Date(day.slice(0, 10) + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

function frWhen(value) {
  const raw = String(value || '');
  if (raw.includes('T')) {
    const date = new Date(raw);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short' });
    }
  }
  return frDay(raw);
}

function decorateCampaignDays(days) {
  return (days || []).map((item) => ({
    day: dayText(item.day),
    phase: item.phase || '',
    label: frDay(item.day)
  }));
}

function renderCalendar() {
  const list = $('calendarList');
  if (!list) return;
  const visible = calendarRows.filter((row) => row.published !== false);
  if (!visible.length) {
    list.innerHTML = '<p class="text-xs text-gray-500">Aucun tournoi à venir pour le moment.</p>';
    return;
  }
  list.innerHTML = visible.map((row) => {
    const open = Array.isArray(row.days) && row.days.length > 0;
    const status = row.application_status === 'accepted'
      ? 'Bénévole confirmé'
      : row.application_status === 'pending'
        ? 'Candidature envoyée'
        : row.application_status === 'refused'
          ? 'Candidature refusée'
          : '';
    const action = !isVolunteer || !open
      ? ''
      : row.application_status === 'accepted'
        ? ''
        : `<button type="button" data-apply="${escapeHtml(row.id)}" class="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs rounded-lg">${row.application_status ? 'Modifier ma candidature' : 'Postuler en tant que bénévole'}</button>`;
    return `
      <article class="rounded-2xl border border-[#1f293d] bg-[#121722] p-4 space-y-2">
        <h3 class="text-sm font-black text-white">${escapeHtml(row.name)}</h3>
        <p class="text-[11px] text-gray-400">Du ${escapeHtml(frWhen(row.starts_at))} au ${escapeHtml(frWhen(row.ends_at || row.starts_at))}</p>
        <p class="text-xs text-gray-300">${open ? 'Candidatures ouvertes.' : 'L\'organisation n\'a pas encore indiqué les jours de préparation et de démontage.'}</p>
        ${status ? `<p class="text-[11px] font-bold text-amber-300">${escapeHtml(status)}</p>` : ''}
        ${action}
      </article>`;
  }).join('');
}

async function loadCalendar() {
  const { data, error } = await supabaseClient.rpc('nvg_volunteer_calendar');
  if (error) {
    if ($('calendarList')) $('calendarList').innerHTML = `<p class="text-xs text-red-400">${escapeHtml(error.message)}</p>`;
    return;
  }
  calendarRows = data || [];
  renderCalendar();
  if (isAdmin && $('campaignTournament')) fillCampaignForm();
}

function fillCampaignForm() {
  const select = $('campaignTournament');
  const current = select.value;
  select.innerHTML = '<option value="">Choisir un tournoi</option>' + calendarRows.map((row) => {
    const when = row.starts_at ? frWhen(row.starts_at) : 'sans date';
    const draft = row.published === false ? ' · brouillon' : '';
    return `<option value="${escapeHtml(row.id)}">${escapeHtml(row.name)} · ${escapeHtml(when)}${draft}</option>`;
  }).join('');
  if ([...select.options].some((option) => option.value === current)) select.value = current;
  syncCampaignFields();
}

function syncCampaignFields() {
  const row = calendarRows.find((item) => item.id === $('campaignTournament').value);
  $('prepStart').value = dayText(row?.prep_start);
  $('prepEnd').value = dayText(row?.prep_end);
  $('teardownStart').value = dayText(row?.teardown_start);
  $('teardownEnd').value = dayText(row?.teardown_end);
  eventDays = decorateCampaignDays(row?.days);
  if ($('activityDay')) fillPlanningSelects();
}

function ageFromBirth(value) {
  const day = dayText(value);
  if (!/^\d{4}-\d{2}-\d{2}/.test(day)) return '';
  const birth = new Date(day.slice(0, 10) + 'T12:00:00');
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const month = now.getMonth() - birth.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age >= 10 ? String(age) : '';
}

function sheetIdentity() {
  const identity = {
    last_name: $('sheetLastName').value.trim(),
    first_name: $('sheetFirstName').value.trim(),
    pseudo: $('sheetName').value.trim(),
    age: Number($('sheetAge').value),
    city: $('sheetCity').value.trim(),
    email: $('sheetEmail').value.trim()
  };
  if (!identity.last_name || !identity.first_name || !identity.pseudo || !identity.city || !identity.email || identity.age < 10) return null;
  return identity;
}

function rollApplyCaptcha() {
  const left = 2 + Math.floor(Math.random() * 8);
  const right = 1 + Math.floor(Math.random() * 8);
  applyCaptcha = left + right;
  $('applyCaptchaQuestion').textContent = 'Combien font ' + left + ' + ' + right + ' ?';
  $('applyCaptchaAnswer').value = '';
}

function openApply(id) {
  const row = calendarRows.find((item) => item.id === id);
  if (!row || !row.days?.length) return;
  $('applyForm').classList.remove('hidden');
  $('applyTournament').value = id;
  $('applyTitle').textContent = 'Candidature — ' + (row.name || '');
  const identity = sheetIdentity();
  $('applyIdentity').textContent = identity
    ? personLabel(identity) + ' · ' + identity.age + ' ans · ' + identity.city + ' · ' + identity.email
    : 'Complète d\'abord nom, prénom, pseudo, âge, ville et mail sur ta fiche.';
  $('applyHoney').value = '';
  $('applyNote').value = '';
  $('applyExperienceText').value = '';
  $('applyExperienceText').classList.add('hidden');
  $('applyStatus').textContent = '';
  $('applyHoney').value = '';
  const chosenInterests = new Set();
  $('applyInterests').innerHTML = ROLES.map((role) => `
    <label class="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-[#1f293d] bg-[#07090e] text-xs text-gray-200">
      <input type="checkbox" name="applyInterest" value="${role.id}" ${chosenInterests.has(role.id) ? 'checked' : ''} class="accent-red-600">
      ${escapeHtml(role.label)}
    </label>`).join('');
  syncAllBox('applyInterestAll', '#applyInterests input[name="applyInterest"]');
  document.querySelectorAll('[name="applyExperience"], [name="applyVirtual"], [name="applyLan"]').forEach((input) => { input.checked = false; });
  const days = decorateCampaignDays(row.days);
  $('applyDays').innerHTML = days.map((day) => `
    <div class="rounded-xl border border-[#1f293d] bg-[#07090e] px-3 py-2">
      <p class="text-xs font-black text-white">${escapeHtml(day.label)} <span class="font-bold text-amber-300">${escapeHtml(day.phase)}</span></p>
      <div class="mt-2 flex gap-3 text-xs">
        <label class="inline-flex items-center gap-2"><input type="checkbox" data-apply-slot="${escapeHtml(day.day)}|matin" class="accent-red-600"> Matin</label>
        <label class="inline-flex items-center gap-2"><input type="checkbox" data-apply-slot="${escapeHtml(day.day)}|apresmidi" class="accent-red-600"> Après-midi</label>
      </div>
    </div>`).join('');
  $('applyAll').checked = false;
  rollApplyCaptcha();
  $('applyForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function yesNo(value) {
  return value === true ? 'Oui' : 'Non';
}

function renderApplicants(rows) {
  const list = $('applicantList');
  if (!rows.length) {
    list.innerHTML = '<p class="text-xs text-gray-500">Aucune candidature.</p>';
    return;
  }
  list.innerHTML = rows.map((item) => {
    const slots = (item.slots || []).map((slot) => frDay(slot.day) + ' · ' + (slot.slot === 'matin' ? 'matin' : 'après-midi')).join('<br>');
    const state = item.status === 'accepted' ? 'Bénévole confirmé' : item.status === 'refused' ? 'Refusée' : 'En attente';
    return `
      <details class="rounded-2xl border border-[#1f293d] bg-[#121722] p-4" data-applicant="${escapeHtml(item.id)}">
        <summary class="cursor-pointer text-sm font-black text-white"><img src="${escapeHtml(volunteerPhotoUrl(item.photo_path))}" alt="" class="mr-2 inline-block h-8 w-8 rounded-lg object-cover align-middle bg-black">${escapeHtml(personLabel(item))} · ${escapeHtml(String(item.age || ''))} ans</summary>
        <div class="mt-3 space-y-1 text-xs text-gray-300">
          <img src="${escapeHtml(volunteerPhotoUrl(item.photo_path))}" alt="" class="mb-2 h-28 w-28 rounded-2xl object-cover border border-[#1f293d] bg-black">
          <p class="text-[11px] font-bold text-amber-300">${escapeHtml(item.tournament_name || '')} · ${escapeHtml(state)}</p>
          <p>Nom : ${escapeHtml(item.last_name || '')}</p>
          <p>Mail : ${escapeHtml(item.contact_email || '')}</p>
          <p>Ville : ${escapeHtml(item.city || '')}</p>
          <p>Téléphone : ${escapeHtml(item.phone || '')}</p>
          <p>Intéressé par : ${escapeHtml((item.interests || []).map(sectorLabel).join(', ') || '—')}</p>
          <p>Bénévolat : ${item.experience ? 'Oui — ' + escapeHtml(item.experience_text || '') : 'Non'}</p>
          <p>Virtual Lan : ${yesNo(item.knows_virtual_lan)}</p>
          <p>LAN party : ${yesNo(item.did_lan)}</p>
          <p>Mot : ${escapeHtml(item.note || '')}</p>
          <div class="pt-1">${slots || 'Aucun créneau'}</div>
          <div class="flex gap-2 pt-2">
            <button type="button" data-application-status="accepted" class="px-3 py-2 bg-amber-500 text-black font-black text-[11px] rounded-lg">Valider la présence</button>
            <button type="button" data-application-status="refused" class="px-3 py-2 bg-white/5 border border-[#1f293d] text-gray-200 font-bold text-[11px] rounded-lg">Refuser</button>
          </div>
        </div>
      </details>`;
  }).join('');
}

async function loadApplicants() {
  const { data, error } = await supabaseClient.rpc('nvg_volunteer_applicants');
  if (error) {
    $('applicantList').innerHTML = `<p class="text-xs text-red-400">${escapeHtml(error.message)}</p>`;
    return;
  }
  renderApplicants(data || []);
}

$('calendarList').addEventListener('click', (event) => {
  const button = event.target.closest('[data-apply]');
  if (button) openApply(button.dataset.apply);
});

$('applyAll').addEventListener('change', () => {
  document.querySelectorAll('[data-apply-slot]').forEach((input) => { input.checked = $('applyAll').checked; });
});

$('applyInterestAll').addEventListener('change', () => {
  document.querySelectorAll('#applyInterests input[name="applyInterest"]').forEach((input) => { input.checked = $('applyInterestAll').checked; });
});
$('applyInterests').addEventListener('change', () => syncAllBox('applyInterestAll', '#applyInterests input[name="applyInterest"]'));

$('applyDays').addEventListener('change', () => {
  const boxes = [...document.querySelectorAll('[data-apply-slot]')];
  $('applyAll').checked = boxes.length > 0 && boxes.every((input) => input.checked);
});

document.querySelectorAll('[name="applyExperience"]').forEach((input) => {
  input.addEventListener('change', () => {
    const yes = document.querySelector('[name="applyExperience"]:checked')?.value === 'yes';
    $('applyExperienceText').classList.toggle('hidden', !yes);
    $('applyExperienceText').required = yes;
  });
});

$('applyCaptchaRefresh').addEventListener('click', rollApplyCaptcha);
$('applyCancel').addEventListener('click', () => $('applyForm').classList.add('hidden'));

$('applyForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if ($('applyHoney').value) return;
  if (String($('applyCaptchaAnswer').value).trim() !== String(applyCaptcha)) {
    $('applyStatus').textContent = 'Le calcul ne correspond pas.';
    rollApplyCaptcha();
    return;
  }
  const experience = document.querySelector('[name="applyExperience"]:checked')?.value;
  const virtual = document.querySelector('[name="applyVirtual"]:checked')?.value;
  const lan = document.querySelector('[name="applyLan"]:checked')?.value;
  const slots = [...document.querySelectorAll('[data-apply-slot]:checked')].map((input) => {
    const [day, slot] = input.dataset.applySlot.split('|');
    return { day, slot };
  });
  const interests = [...document.querySelectorAll('#applyInterests input[name="applyInterest"]:checked')].map((input) => input.value);
  const identity = sheetIdentity();
  if (!identity) {
    $('applyStatus').textContent = 'Complète nom, prénom, pseudo, âge, ville et mail sur ta fiche.';
    return;
  }
  if (!interests.length) {
    $('applyStatus').textContent = 'Choisis au moins un secteur.';
    return;
  }
  if (!slots.length) {
    $('applyStatus').textContent = 'Coche au moins un créneau.';
    return;
  }
  $('applyStatus').textContent = 'Envoi…';
  const { error } = await supabaseClient.rpc('nvg_volunteer_apply', {
    p_payload: {
      tournament_id: $('applyTournament').value,
      last_name: identity.last_name,
      pseudo: identity.pseudo,
      first_name: identity.first_name,
      email: identity.email,
      age: identity.age,
      city: identity.city,
      interests,
      slots,
      experience: experience === 'yes',
      experience_text: $('applyExperienceText').value.trim(),
      knows_virtual_lan: virtual === 'yes',
      did_lan: lan === 'yes',
      phone: $('applyPhone').value.trim(),
      note: $('applyNote').value.trim()
    }
  });
  flashNotice($('applyStatus'), error ? error.message : 'Candidature envoyée.', !!error);
  if (!error) {
    $('applyForm').classList.add('hidden');
    await loadCalendar();
  } else {
    rollApplyCaptcha();
  }
});

$('campaignTournament').addEventListener('change', syncCampaignFields);
$('campaignForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!$('campaignTournament').value) {
    $('campaignHint').textContent = 'Choisis un tournoi.';
    return;
  }
  if (!window.confirm('Enregistrer ces jours ? Les présences et activités en dehors de tous les tournois ouverts seront retirées.')) return;
  $('campaignHint').textContent = 'Enregistrement…';
  const { error } = await supabaseClient.rpc('nvg_volunteer_save_campaign', {
    p_tournament: $('campaignTournament').value,
    p_prep_start: $('prepStart').value,
    p_prep_end: $('prepEnd').value,
    p_teardown_start: $('teardownStart').value,
    p_teardown_end: $('teardownEnd').value
  });
  flashNotice($('campaignHint'), error ? error.message : 'Jours enregistrés.', !!error);
  if (!error) await loadCalendar();
});

$('applicantList').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-application-status]');
  if (!button) return;
  const article = button.closest('[data-applicant]');
  const { error } = await supabaseClient.rpc('nvg_volunteer_application_status', {
    p_id: article.dataset.applicant,
    p_status: button.dataset.applicationStatus
  });
  if (error) {
    button.insertAdjacentText('afterend', ' ' + error.message);
    return;
  }
  await loadApplicants();
  if (isAdmin) await loadPlanning();
});

if ($('sheetDepartment')) $('sheetDepartment').innerHTML = departmentOptions('');

loadSession();
