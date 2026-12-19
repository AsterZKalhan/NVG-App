const SUPABASE_URL = 'https://ssnclwfkrvohqfmfyxbt.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNzbmNsd2ZrcnZvaHFmbWZ5eGJ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NDcyNjIsImV4cCI6MjExMzEyMzI2Mn0.z0yFV2x_4d9u_nQo9IrWpjOJmfxqPc32vrIBdWuffy4';

const db = window.NVG_SHARED_AUTH_STORAGE
  ? supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { storage: window.NVG_SHARED_AUTH_STORAGE } })
  : supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = (id) => document.getElementById(id);
const STATUS = {
  recue: 'Reçue',
  preparation: 'En préparation',
  prete: 'Prête',
  servie: 'Servie'
};
const NEXT = { recue: 'preparation', preparation: 'prete', prete: 'servie' };

let user = null;
let staff = false;
let displayName = '';
let items = [];
let cart = new Map();
let view = 'order';

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function euros(cents) {
  return (Number(cents || 0) / 100).toFixed(2).replace('.', ',') + ' €';
}
function ticket(n) {
  return '#' + String(n).padStart(3, '0');
}
function parseEuros(raw) {
  const n = Number(String(raw).replace(',', '.').trim());
  if (!Number.isFinite(n) || n < 0 || n > 500) return null;
  return Math.round(n * 100);
}

function showMsg(id, text, ok) {
  const el = $(id);
  el.textContent = text || '';
  el.classList.toggle('hidden', !text);
  el.classList.toggle('text-emerald-400', !!ok);
  el.classList.toggle('text-red-400', !ok);
}

function setView(name) {
  view = name;
  document.querySelectorAll('.view-tab').forEach((b) => b.classList.toggle('on', b.dataset.view === name));
  $('view-order').classList.toggle('hidden', name !== 'order');
  $('view-counter').classList.toggle('hidden', name !== 'counter');
  if (name === 'counter') refreshCounter();
}

async function boot() {
  const { data } = await db.auth.getSession();
  user = data.session?.user || null;
  if (!user) {
    $('gate').classList.remove('hidden');
    $('app').classList.add('hidden');
    $('who').classList.add('hidden');
    return;
  }
  const { data: profile } = await db.from('nvg_users')
    .select('name, rank, role, account_kind')
    .eq('id', user.id)
    .maybeSingle();
  displayName = profile?.name || 'Joueur';
  const { data: staffFlag, error: staffError } = await db.rpc('nvg_resto_is_staff');
  staff = !staffError && staffFlag === true;
  $('gate').classList.add('hidden');
  $('app').classList.remove('hidden');
  $('who').classList.remove('hidden');
  $('who').classList.add('flex');
  $('whoName').textContent = displayName + (staff ? ' · comptoir' : '');
  $('tabCounter').classList.toggle('hidden', !staff);
  if (!staff && view === 'counter') setView('order');
  await refreshMenu();
  await refreshMine();
  if (staff && view === 'counter') await refreshCounter();
}

async function refreshMenu() {
  const query = staff
    ? db.from('nvg_resto_items').select('*').order('sort_order').order('name')
    : db.from('nvg_resto_items').select('*').eq('active', true).order('sort_order').order('name');
  const { data, error } = await query;
  if (error) return;
  items = data || [];
  paintMenu();
  if (staff) paintMenuAdmin();
}

function paintMenu() {
  const active = items.filter((i) => i.active);
  const card = (item) => `
    <article class="bg-card border border-line rounded-2xl p-4 flex items-center justify-between gap-3">
      <div class="min-w-0">
        <p class="font-bold text-white truncate">${esc(item.name)}</p>
        <p class="text-xs text-amber-400 font-bold mt-1">${euros(item.price_cents)}</p>
      </div>
      <button type="button" data-add="${item.id}" class="shrink-0 px-3 py-2 bg-white/5 hover:bg-white/10 border border-line rounded-lg text-xs font-black">Ajouter</button>
    </article>`;
  const food = active.filter((i) => i.category === 'food');
  const drink = active.filter((i) => i.category === 'drink');
  $('foodList').innerHTML = food.length ? food.map(card).join('') : '<p class="text-xs text-gray-500">Rien pour le moment.</p>';
  $('drinkList').innerHTML = drink.length ? drink.map(card).join('') : '<p class="text-xs text-gray-500">Rien pour le moment.</p>';
  paintCart();
}

function paintCart() {
  const rows = [];
  let total = 0;
  for (const [id, qty] of cart) {
    const item = items.find((i) => i.id === id && i.active);
    if (!item) { cart.delete(id); continue; }
    total += item.price_cents * qty;
    rows.push(`
      <div class="flex items-center justify-between gap-2">
        <span class="min-w-0 truncate">${esc(item.name)} <span class="text-gray-500">×${qty}</span></span>
        <span class="flex items-center gap-1 shrink-0">
          <button type="button" data-dec="${id}" class="w-6 h-6 rounded bg-white/5 border border-line">−</button>
          <button type="button" data-inc="${id}" class="w-6 h-6 rounded bg-white/5 border border-line">+</button>
        </span>
      </div>`);
  }
  $('cart').innerHTML = rows.length ? rows.join('') : '<p class="text-xs text-gray-500">Panier vide.</p>';
  $('cartTotal').textContent = euros(total);
  $('sendOrder').disabled = rows.length === 0;
}

function linesHtml(lines) {
  return (lines || []).map((l) => `<li>${esc(l.qty)} × ${esc(l.name)}</li>`).join('');
}

function orderCard(order, actions) {
  const lines = order.nvg_resto_order_lines || [];
  return `
    <article class="bg-ink border border-line rounded-xl p-3 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <p class="font-black text-white">${ticket(order.ticket)} · ${esc(order.display_name)}</p>
        <span class="text-[10px] font-black uppercase tracking-wider text-amber-400">${esc(STATUS[order.status] || order.status)}</span>
      </div>
      <ul class="text-xs text-gray-300 space-y-0.5">${linesHtml(lines)}</ul>
      <p class="text-xs font-bold text-white">${euros(order.total_cents)} · à payer au stand</p>
      ${actions || ''}
    </article>`;
}

async function refreshMine() {
  if (!user) return;
  const { data, error } = await db.from('nvg_resto_orders')
    .select('id,ticket,display_name,status,total_cents,created_at,nvg_resto_order_lines(name,qty,price_cents)')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(12);
  if (error) {
    $('mine').innerHTML = '<p class="text-xs text-red-400">Impossible de charger tes commandes.</p>';
    return;
  }
  $('mine').innerHTML = (data || []).length
    ? data.map((o) => orderCard(o)).join('')
    : '<p class="text-xs text-gray-500">Aucune commande.</p>';
}

async function refreshCounter() {
  if (!staff) return;
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  const { data, error } = await db.from('nvg_resto_orders')
    .select('id,ticket,display_name,status,total_cents,created_at,nvg_resto_order_lines(name,qty,price_cents)')
    .gte('created_at', since.toISOString())
    .order('created_at', { ascending: true });
  if (error) {
    $('queue').innerHTML = '<p class="text-xs text-red-400">File inaccessible.</p>';
    return;
  }
  const open = (data || []).filter((o) => o.status !== 'servie');
  const done = (data || []).filter((o) => o.status === 'servie');
  const btn = (order) => {
    const next = NEXT[order.status];
    if (!next) return '';
    return `<button type="button" data-status="${order.id}" data-next="${next}" class="px-3 py-2 bg-red-600 hover:bg-red-500 text-white text-[10px] font-black uppercase rounded-lg">${esc(STATUS[next])}</button>`;
  };
  const blocks = [];
  if (!open.length) blocks.push('<p class="text-xs text-gray-500">Aucune commande en cours.</p>');
  else blocks.push(open.map((o) => orderCard(o, `<div class="pt-1">${btn(o)}</div>`)).join(''));
  if (done.length) {
    blocks.push('<h3 class="text-[11px] font-black uppercase tracking-wider text-gray-500 pt-2">Servies aujourd’hui</h3>');
    blocks.push(done.slice(-8).reverse().map((o) => orderCard(o)).join(''));
  }
  $('queue').innerHTML = blocks.join('');
}

function paintMenuAdmin() {
  $('menuAdmin').innerHTML = items.map((item) => `
    <div class="flex items-center justify-between gap-2 text-sm border border-line rounded-xl px-3 py-2">
      <div class="min-w-0">
        <p class="font-bold text-white truncate ${item.active ? '' : 'line-through text-gray-500'}">${esc(item.name)}</p>
        <p class="text-[11px] text-gray-400">${item.category === 'drink' ? 'Boisson' : 'Nourriture'} · ${euros(item.price_cents)}</p>
      </div>
      <div class="flex gap-1 shrink-0">
        <button type="button" data-toggle="${item.id}" class="px-2 py-1 text-[10px] font-bold rounded-lg border border-line">${item.active ? 'Masquer' : 'Afficher'}</button>
        <button type="button" data-del="${item.id}" class="px-2 py-1 text-[10px] font-bold rounded-lg border border-line text-red-400">Suppr.</button>
      </div>
    </div>`).join('');
}

$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  showMsg('loginError', '');
  const { error } = await db.auth.signInWithPassword({
    email: $('email').value.trim(),
    password: $('password').value
  });
  if (error) {
    showMsg('loginError', 'Identifiants refusés.');
    return;
  }
  await boot();
});

$('logout').addEventListener('click', async () => {
  cart.clear();
  await db.auth.signOut();
  user = null;
  staff = false;
  await boot();
});

document.querySelectorAll('.view-tab').forEach((btn) => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

document.body.addEventListener('click', async (event) => {
  const add = event.target.closest('[data-add]');
  const inc = event.target.closest('[data-inc]');
  const dec = event.target.closest('[data-dec]');
  const status = event.target.closest('[data-status]');
  const toggle = event.target.closest('[data-toggle]');
  const del = event.target.closest('[data-del]');
  if (add) {
    const id = add.dataset.add;
    cart.set(id, Math.min(20, (cart.get(id) || 0) + 1));
    paintCart();
  }
  if (inc) {
    const id = inc.dataset.inc;
    cart.set(id, Math.min(20, (cart.get(id) || 0) + 1));
    paintCart();
  }
  if (dec) {
    const id = dec.dataset.dec;
    const n = (cart.get(id) || 0) - 1;
    if (n < 1) cart.delete(id); else cart.set(id, n);
    paintCart();
  }
  if (status && staff) {
    const { error } = await db.rpc('nvg_resto_set_status', {
      p_order_id: status.dataset.status,
      p_status: status.dataset.next
    });
    if (!error) await refreshCounter();
  }
  if (toggle && staff) {
    const item = items.find((i) => i.id === toggle.dataset.toggle);
    if (!item) return;
    await db.from('nvg_resto_items').update({ active: !item.active }).eq('id', item.id);
    await refreshMenu();
  }
  if (del && staff) {
    await db.from('nvg_resto_items').delete().eq('id', del.dataset.del);
    cart.delete(del.dataset.del);
    await refreshMenu();
  }
});

$('sendOrder').addEventListener('click', async () => {
  const lines = [...cart.entries()].map(([id, qty]) => ({ id, qty }));
  if (!lines.length) return;
  $('sendOrder').disabled = true;
  const { data, error } = await db.rpc('nvg_resto_place_order', { p_lines: lines });
  $('sendOrder').disabled = false;
  if (error) {
    showMsg('orderMsg', error.message || 'Commande refusée.', false);
    return;
  }
  cart.clear();
  paintCart();
  showMsg('orderMsg', 'Commande ' + ticket(data.ticket) + ' envoyée. Paie au stand.', true);
  await refreshMine();
});

$('itemForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!staff) return;
  const cents = parseEuros($('itemPrice').value);
  if (cents == null) {
    showMsg('itemMsg', 'Prix invalide.', false);
    return;
  }
  const { error } = await db.from('nvg_resto_items').insert({
    name: $('itemName').value.trim(),
    category: $('itemCat').value,
    price_cents: cents,
    sort_order: 100 + items.length
  });
  if (error) {
    showMsg('itemMsg', 'Ajout impossible.', false);
    return;
  }
  $('itemForm').reset();
  showMsg('itemMsg', 'Article ajouté.', true);
  await refreshMenu();
});

setInterval(() => {
  if (!user) return;
  refreshMine();
  if (staff && view === 'counter') refreshCounter();
}, 4000);

db.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') boot();
});
boot();
