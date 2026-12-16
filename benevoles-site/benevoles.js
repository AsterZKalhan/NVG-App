// Espace bénévoles (benevoles.nvg-tv.com).
// Le compte est un compte NVG (même Auth) marqué account_kind = volunteer.
// Il ouvre l'application. Les RPC du tournoi refusent ce marqueur.

const SUPABASE_URL = 'https://fxewefwwpowhnacrxfdp.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ4ZXdlZnd3cG93aG5hY3J4ZmRwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMxOTQ5NTksImV4cCI6MjEwODc3MDk1OX0.nDlHFbpzBipH3Po61OkzNdAfPnCRaCNOwa1aN6ap8qk';
const SITE_URL = 'https://benevoles.nvg-tv.com';

const ROLES = [
  { id: 'accueil', label: 'Accueil' },
  { id: 'technique', label: 'Technique' },
  { id: 'arbitrage', label: 'Arbitrage' },
  { id: 'restauration', label: 'Restauration' },
  { id: 'logistique', label: 'Logistique' },
  { id: 'streaming', label: 'Streaming' }
];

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
let adminRows = [];
let justConfirmed = false;

const $ = (id) => document.getElementById(id);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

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
    show('volunteerSection', false);
    show('adminSection', false);
    show('wrongAccount', false);
    show('account', false);
    const pending = sessionStorage.getItem(PENDING_EMAIL_KEY);
    showAuthForm(pending ? 'confirm' : 'login');
    if (returnError) {
      const errorEl = pending ? $('confirmError') : $('loginError');
      errorEl.textContent = 'Validation impossible : ' + friendlyAuthError(returnError);
      errorEl.classList.remove('hidden');
    }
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
  $('accountName').textContent = profile?.name || currentUser.email || '';
  $('accountRank').textContent = isAdmin ? 'Organisation' : (isVolunteer ? 'Bénévole' : (profile?.rank || ''));

  show('wrongAccount', !isVolunteer && !isAdmin);
  show('volunteerSection', isVolunteer);
  show('adminSection', isAdmin);

  if (isVolunteer) {
    await loadSheet(profile);
    if (justConfirmed) $('welcomeConfirmed')?.classList.remove('hidden');
  }
  if (isAdmin) await loadAdmin();
  justConfirmed = false;
}

async function loadSheet(profile) {
  paintRoles([]);
  if (profile) {
    $('sheetName').value = profile.name || '';
    $('sheetFirstName').value = profile.first_name || '';
    $('sheetLastName').value = profile.last_name || '';
    $('sheetBirth').value = profile.birth_date || '';
  }
  const { data, error } = await supabaseClient.from('nvg_volunteers')
    .select('phone, city, roles, availability, comment, emergency_name, emergency_phone, status, admin_note')
    .eq('user_id', currentUser.id)
    .maybeSingle();
  if (error) {
    $('sheetStatus').textContent = 'Fiche illisible pour le moment. Réessaie dans un instant.';
    return;
  }
  if (!data) return;
  $('sheetPhone').value = data.phone || '';
  $('sheetCity').value = data.city || '';
  $('sheetAvailability').value = data.availability || '';
  $('sheetComment').value = data.comment || '';
  $('sheetEmergencyName').value = data.emergency_name || '';
  $('sheetEmergencyPhone').value = data.emergency_phone || '';
  paintRoles(data.roles || []);
  $('myStatus').textContent = statusLabel(data.status);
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
    const roles = (row.roles || []).map((id) => ROLES.find((role) => role.id === id)?.label || id).join(', ');
    const birth = row.birth_date ? new Date(row.birth_date + 'T12:00:00').toLocaleDateString('fr-FR') : '—';
    return `
      <article class="bg-[#121722] border border-[#1f293d] rounded-2xl p-5 space-y-3" data-user="${escapeHtml(row.user_id)}">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 class="text-sm font-black text-white">${escapeHtml(row.name || 'Sans pseudo')}</h3>
            <p class="text-[11px] text-gray-400">${escapeHtml(row.first_name || '')} ${escapeHtml(row.last_name || '')} · ${escapeHtml(row.email || '')}</p>
          </div>
          <span class="text-[10px] font-black uppercase tracking-wider text-amber-300">${escapeHtml(statusLabel(row.status))}</span>
        </div>
        <dl class="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-gray-300">
          <div><span class="text-gray-500">Téléphone</span> · ${escapeHtml(row.phone || '—')}</div>
          <div><span class="text-gray-500">Ville</span> · ${escapeHtml(row.city || '—')}</div>
          <div><span class="text-gray-500">Naissance</span> · ${escapeHtml(birth)}</div>
          <div><span class="text-gray-500">Urgence</span> · ${escapeHtml(row.emergency_name || '—')} ${escapeHtml(row.emergency_phone || '')}</div>
          <div class="sm:col-span-2"><span class="text-gray-500">Postes</span> · ${escapeHtml(roles || '—')}</div>
        </dl>
        ${row.availability ? `<p class="text-xs text-gray-300"><span class="text-gray-500">Disponibilités.</span> ${escapeHtml(row.availability)}</p>` : ''}
        ${row.comment ? `<p class="text-xs text-gray-300"><span class="text-gray-500">Commentaire.</span> ${escapeHtml(row.comment)}</p>` : ''}
        <div class="flex flex-col sm:flex-row gap-2">
          <select data-status class="bg-[#07090e] border border-[#1f293d] rounded-lg px-3 py-2 text-xs text-white">
            ${Object.keys(STATUS_LABELS).map((key) => `<option value="${key}" ${row.status === key ? 'selected' : ''}>${STATUS_LABELS[key]}</option>`).join('')}
          </select>
          <input data-note type="text" maxlength="2000" value="${escapeHtml(row.admin_note || '')}" placeholder="Note interne ou message au bénévole" class="flex-1 bg-[#07090e] border border-[#1f293d] rounded-lg px-3 py-2 text-xs text-white">
          <button type="button" data-save class="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-black font-black text-xs rounded-lg">Enregistrer</button>
        </div>
      </article>`;
  }).join('');

  $('adminList').querySelectorAll('[data-save]').forEach((button) => {
    button.addEventListener('click', () => saveAdminRow(button.closest('article')));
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
  const status = article.querySelector('[data-status]').value;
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
  const row = adminRows.find((item) => item.user_id === userId);
  if (row) {
    row.status = status;
    row.admin_note = note.trim() || null;
  }
  renderAdmin();
  $('adminStatus').textContent = 'Statut enregistré. ' + $('adminStatus').textContent;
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
  const { error } = await supabaseClient.rpc('nvg_volunteer_save', {
    p_name: $('sheetName').value.trim(),
    p_first_name: $('sheetFirstName').value.trim(),
    p_last_name: $('sheetLastName').value.trim(),
    p_birth_date: $('sheetBirth').value,
    p_phone: $('sheetPhone').value.trim(),
    p_city: $('sheetCity').value.trim(),
    p_roles: selectedRoles(),
    p_availability: $('sheetAvailability').value.trim(),
    p_comment: $('sheetComment').value.trim(),
    p_emergency_name: $('sheetEmergencyName').value.trim(),
    p_emergency_phone: $('sheetEmergencyPhone').value.trim()
  });
  if (error) {
    status.textContent = 'Enregistrement impossible : ' + (error.message || error);
    return;
  }
  status.textContent = 'Fiche enregistrée.';
  $('accountName').textContent = $('sheetName').value.trim();
  if (isAdmin) await loadAdmin();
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
window.showAuthForm = showAuthForm;
paintRoles([]);
loadSession();
