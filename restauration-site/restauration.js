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

const GROUPS = [
  { id: 'boisson-froide', label: 'Boissons froides', color: '#0ea5e9', ink: '#fff', dot: 'bg-sky-400', dark: 'bg-sky-500/15 text-sky-200 border-sky-400/40', light: 'bg-sky-50 text-sky-800 border-sky-200' },
  { id: 'boisson-chaude', label: 'Boissons chaudes', color: '#f59e0b', ink: '#fff', dot: 'bg-amber-400', dark: 'bg-amber-500/15 text-amber-200 border-amber-400/40', light: 'bg-amber-50 text-amber-800 border-amber-200' },
  { id: 'froid', label: 'Plats froids', color: '#06b6d4', ink: '#fff', dot: 'bg-cyan-400', dark: 'bg-cyan-500/15 text-cyan-200 border-cyan-400/40', light: 'bg-cyan-50 text-cyan-800 border-cyan-200' },
  { id: 'chaud', label: 'Plats chauds', color: '#ef4444', ink: '#fff', dot: 'bg-red-500', dark: 'bg-red-500/15 text-red-200 border-red-400/40', light: 'bg-red-50 text-red-800 border-red-200' },
  { id: 'vege', label: 'Plats végétaux', color: '#166534', ink: '#fff', dot: 'bg-green-800', dark: 'bg-green-800/20 text-green-200 border-green-700/40', light: 'bg-green-50 text-green-900 border-green-300' },
  { id: 'accompagnement', label: 'Accompagnements', color: '#22c55e', ink: '#fff', dot: 'bg-green-500', dark: 'bg-green-500/15 text-green-200 border-green-400/40', light: 'bg-green-50 text-green-800 border-green-200' },
  { id: 'dessert', label: 'Desserts', color: '#ec4899', ink: '#fff', dot: 'bg-pink-400', dark: 'bg-pink-500/15 text-pink-200 border-pink-400/40', light: 'bg-pink-50 text-pink-800 border-pink-200' }
];
function groupLabel(id) {
  return GROUPS.find((g) => g.id === id)?.label || id;
}
function itemCategory(item) {
  if (item?.category === 'boisson') {
    return /caf[eé]|th[eé]|chocolat|cappuccino|expresso|espresso|chicor/i.test(item.name || '')
      ? 'boisson-chaude'
      : 'boisson-froide';
  }
  return item?.category || '';
}
function groupHead(group, light, flow) {
  const tone = light ? group.light : group.dark;
  if (flow) {
    return `
      <h2 class="mb-1">
        <span class="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-black uppercase tracking-wide ${tone}">
          <span class="h-2 w-2 rounded-full ${group.dot}"></span>
          ${esc(group.label)}
        </span>
      </h2>`;
  }
  const line = light ? 'bg-gray-200' : 'bg-white/10';
  return `
    <h2 class="mb-4 flex items-center gap-3">
      <span class="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-2xl border text-lg sm:text-xl font-black uppercase tracking-wide ${tone}">
        <span class="h-3 w-3 rounded-full ${group.dot}"></span>
        ${esc(group.label)}
      </span>
      <span class="flex-1 h-px ${line}"></span>
    </h2>`;
}

let user = null;
let staff = false;
let admin = false;
let displayName = '';
let items = [];
let cart = new Map();
let till = new Map();
const caissePage = document.body.dataset.page === 'caisse';
let view = caissePage ? 'counter' : 'order';
let posCat = 'all';
let posMode = 'caisse';
let queueOrders = [];
const photoVersion = {};

function itemImage(item) {
  if (!item?.image_path) return '';
  const v = photoVersion[item.id] ? '?v=' + photoVersion[item.id] : '';
  return SUPABASE_URL + '/storage/v1/object/public/resto-img/' + encodeURIComponent(item.image_path) + v;
}

function fitImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 800;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d').drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('photo')), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('photo')); };
    img.src = url;
  });
}

async function saveItemPhoto(id, file) {
  const blob = await fitImage(file);
  const path = id + '.jpg';
  const { error } = await db.storage.from('resto-img').upload(path, blob, {
    upsert: true,
    contentType: 'image/jpeg',
    cacheControl: '60'
  });
  if (error) throw error;
  const { error: updateError } = await db.from('nvg_resto_items').update({ image_path: path }).eq('id', id);
  if (updateError) throw updateError;
  photoVersion[id] = Date.now();
}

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

function showQueueMsg(text, ok) {
  const el = $('queueMsg');
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('hidden', !text);
  el.classList.toggle('text-emerald-700', !!ok);
  el.classList.toggle('text-red-600', !ok);
  el.classList.toggle('text-gray-500', !text);
}

function showMsg(id, text, ok) {
  const el = $(id);
  if (!el) return;
  el.textContent = text || '';
  el.classList.toggle('hidden', !text);
  el.classList.toggle('text-emerald-400', !!ok);
  el.classList.toggle('text-red-400', !ok);
}

function setView(name) {
  view = name;
  const order = $('view-order');
  if (order) order.classList.toggle('hidden', name !== 'order');
  const pos = $('pos');
  if (!pos) return;
  const open = name === 'counter' && staff;
  pos.classList.toggle('hidden', !open);
  document.body.classList.toggle('pos-open', open);
  if (open) {
    setPosMode(posMode);
    paintPos();
    refreshCounter();
  } else if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}

function setPosMode(mode) {
  posMode = mode;
  ['caisse', 'commandes', 'articles'].forEach((id) => {
    $('pos-' + id).classList.toggle('hidden', id !== mode);
  });
  document.querySelectorAll('.pos-mode').forEach((b) => b.classList.toggle('on', b.dataset.pos === mode));
  if (mode === 'commandes') requestAnimationFrame(fitQueues);
  if (mode === 'caisse') requestAnimationFrame(fitPos);
}

function fitQueue(el) {
  if (!el) return;
  el.style.zoom = '1';
  const host = el.parentElement;
  if (!host || !el.querySelector('article')) return;
  const style = getComputedStyle(host);
  const available = host.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const needed = el.scrollHeight;
  if (available > 0 && needed > available + 1) {
    el.style.zoom = String(Math.max(0.5, available / needed));
  }
}

function fitQueues() {
  fitQueue($('queueOpen'));
  fitQueue($('queueDone'));
}

function fitPos() {
  const host = $('posGrid');
  const box = $('posScale');
  if (!host || !box) return;
  box.style.zoom = '1';
  const style = getComputedStyle(host);
  const availableW = host.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const availableH = host.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  const neededW = box.scrollWidth;
  const neededH = box.scrollHeight;
  if (availableW <= 0 || availableH <= 0 || neededW <= 0 || neededH <= 0) return;
  const scale = Math.min(1, availableW / neededW, availableH / neededH);
  if (scale < 0.999) box.style.zoom = String(scale);
}

function paintPos() {
  if (!$('posGrid')) return;
  const active = items.filter((i) => i.active);
  const tile = (item, group) => {
    const src = itemImage(item);
    const color = group.color || '#6b7280';
    const ink = group.ink || '#fff';
    return `
    <button type="button" data-till="${item.id}" style="width:88px;color:${ink}" class="flex shrink-0 flex-col overflow-hidden rounded-lg text-left shadow-sm active:scale-[0.98]">
      <span class="relative aspect-square overflow-hidden" style="background:${color}">
        ${src ? `<img src="${esc(src)}" alt="" class="absolute inset-0 h-full w-full object-cover">` : ''}
      </span>
      <span class="px-1.5 py-1" style="background:${color}">
        <span class="block text-[11px] font-black leading-tight line-clamp-2">${esc(item.name)}</span>
        <span class="block text-[11px] font-bold">${euros(item.price_cents)}</span>
      </span>
    </button>`;
  };
  const block = (group, list) => `
    <section class="max-w-full">
      ${groupHead(group, true, true)}
      <div class="flex max-w-full flex-wrap gap-1.5">${list.map((item) => tile(item, group)).join('')}</div>
    </section>`;
  const groups = posCat === 'all' ? GROUPS : GROUPS.filter((g) => g.id === posCat);
  let html = groups.map((group) => {
    const list = active.filter((item) => itemCategory(item) === group.id);
    if (!list.length) return '';
    return block(group, list);
  }).join('');
  if (posCat === 'all') {
    const known = new Set(GROUPS.map((g) => g.id));
    const other = active.filter((item) => !known.has(itemCategory(item)));
    if (other.length) {
      html += block({ label: 'À classer', color: '#6b7280', ink: '#fff', dot: 'bg-gray-400', light: 'bg-gray-100 text-gray-700 border-gray-200' }, other);
    }
  }
  $('posGrid').innerHTML = html
    ? `<div id="posScale" class="flex flex-wrap content-start items-start gap-x-4 gap-y-3">${html}</div>`
    : '<p class="text-sm text-gray-500">Aucun article.</p>';
  requestAnimationFrame(fitPos);
  const rows = [];
  let total = 0;
  for (const [id, qty] of till) {
    const item = items.find((it) => it.id === id && it.active);
    if (!item) { till.delete(id); continue; }
    total += item.price_cents * qty;
    rows.push(`
      <div class="flex items-center gap-2 min-h-14">
        <button type="button" data-till-dec="${id}" class="w-12 h-12 rounded-xl bg-gray-100 font-black text-xl">−</button>
        <div class="flex-1 min-w-0">
          <p class="font-bold truncate">${esc(item.name)}</p>
          <p class="text-sm text-gray-500">${esc(groupLabel(itemCategory(item)))} · ${qty} × ${euros(item.price_cents)}</p>
        </div>
        <p class="font-black">${euros(item.price_cents * qty)}</p>
      </div>`);
  }
  $('posTicket').innerHTML = rows.length ? rows.join('') : '<p class="text-gray-400 text-sm">Aucun article. Touche un produit.</p>';
  $('posTotal').textContent = euros(total);
  $('posPay').disabled = rows.length === 0;
}

async function loadProfile() {
  const { data: profile } = await db.from('nvg_users')
    .select('name, rank, role, account_kind')
    .eq('id', user.id)
    .maybeSingle();
  displayName = profile?.name || 'Joueur';
  const { data: staffFlag, error: staffError } = await db.rpc('nvg_resto_is_staff');
  staff = !staffError && staffFlag === true;
  const { data: adminFlag, error: adminError } = await db.rpc('nvg_is_admin');
  admin = !adminError && adminFlag === true;
}

function showCaisseLink() {
  const link = $('caisseLink');
  if (link) link.classList.toggle('hidden', !(user && admin));
}

async function bootOrder() {
  if (!user) {
    admin = false;
    $('gate').classList.remove('hidden');
    $('app').classList.add('hidden');
    $('who').classList.add('hidden');
    $('who').classList.remove('flex');
    showCaisseLink();
    return;
  }
  await loadProfile();
  $('gate').classList.add('hidden');
  $('app').classList.remove('hidden');
  $('who').classList.remove('hidden');
  $('who').classList.add('flex');
  $('whoName').textContent = displayName;
  showCaisseLink();
  await refreshMenu();
  await refreshMine();
}

async function bootCaisse() {
  const gate = $('gate');
  const denied = $('denied');
  const pos = $('pos');
  if (!user) {
    gate.classList.remove('hidden');
    denied.classList.add('hidden');
    pos.classList.add('hidden');
    return;
  }
  await loadProfile();
  gate.classList.add('hidden');
  if (!staff) {
    denied.classList.remove('hidden');
    pos.classList.add('hidden');
    $('deniedName').textContent = displayName;
    return;
  }
  denied.classList.add('hidden');
  pos.classList.remove('hidden');
  setPosMode(posMode);
  await refreshMenu();
  await refreshCounter();
}

async function boot() {
  const { data } = await db.auth.getSession();
  user = data.session?.user || null;
  if (!user) {
    staff = false;
    displayName = '';
  }
  if (caissePage) await bootCaisse();
  else await bootOrder();
}

async function refreshMenu() {
  const query = staff
    ? db.from('nvg_resto_items').select('*').order('sort_order').order('name')
    : db.from('nvg_resto_items').select('*').eq('active', true).order('sort_order').order('name');
  const { data, error } = await query;
  if (error) return;
  items = data || [];
  paintMenu();
  if (staff && caissePage) {
    paintMenuAdmin();
    paintPos();
  }
}

function paintMenu() {
  if (!$('menuGroups')) return;
  const active = items.filter((i) => i.active);
  const card = (item) => {
    const src = itemImage(item);
    return `
    <article class="bg-card border border-line rounded-2xl p-4 flex items-center justify-between gap-3">
      ${src ? `<img src="${esc(src)}" alt="" class="h-16 w-16 shrink-0 rounded-xl object-cover">` : ''}
      <div class="min-w-0 flex-1">
        <p class="font-bold text-white truncate">${esc(item.name)}</p>
        <p class="text-xs text-amber-400 font-bold mt-1">${euros(item.price_cents)}</p>
      </div>
      <button type="button" data-add="${item.id}" class="shrink-0 px-3 py-2 bg-white/5 hover:bg-white/10 border border-line rounded-lg text-xs font-black">Ajouter</button>
    </article>`;
  };
  $('menuGroups').innerHTML = GROUPS.map((group) => {
    const list = active.filter((i) => itemCategory(i) === group.id);
    if (!list.length) return '';
    return `
      <div>
        ${groupHead(group, false)}
        <div class="grid sm:grid-cols-2 gap-3">${list.map(card).join('')}</div>
      </div>`;
  }).join('') || '<p class="text-xs text-gray-500">Rien pour le moment.</p>';
  paintCart();
}

function paintCart() {
  if (!$('cart')) return;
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

const CHECK_KEY = 'nvg-resto-line-checks';
function checkedLines() {
  try { return new Set(JSON.parse(localStorage.getItem(CHECK_KEY) || '[]')); }
  catch { return new Set(); }
}
function setLineChecked(id, on) {
  const set = checkedLines();
  if (on) set.add(id);
  else set.delete(id);
  localStorage.setItem(CHECK_KEY, JSON.stringify([...set]));
}
const PAY_KEY = 'nvg-resto-payments';
function payments() {
  try { return JSON.parse(localStorage.getItem(PAY_KEY) || '{}'); }
  catch { return {}; }
}
function paymentOf(orderId) {
  return payments()[orderId] || '';
}
function setPayment(orderId, mode) {
  const all = payments();
  all[orderId] = mode;
  localStorage.setItem(PAY_KEY, JSON.stringify(all));
}
function paymentLabel(mode) {
  if (mode === 'carte') return 'Carte';
  if (mode === 'especes') return 'Espèces';
  return '';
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
  if (!user || !$('mine')) return;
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
    .select('id,ticket,display_name,status,total_cents,created_at,nvg_resto_order_lines(id,name,qty,price_cents)')
    .gte('created_at', since.toISOString())
    .order('created_at', { ascending: true });
  if (error) {
    showQueueMsg('File inaccessible.', false);
    $('queueOpen').innerHTML = '';
    $('queueDone').innerHTML = '';
    return;
  }
  queueOrders = data || [];
  const open = queueOrders.filter((o) => o.status !== 'servie');
  const done = queueOrders.filter((o) => o.status === 'servie');
  const card = (order) => {
    const next = NEXT[order.status];
    const served = order.status === 'servie';
    const lines = order.nvg_resto_order_lines || [];
    const preparing = order.status === 'preparation';
    const ready = order.status === 'prete';
    const pay = paymentOf(order.id);
    const doneLines = checkedLines();
    const badge = served
      ? 'bg-emerald-100 text-emerald-800'
      : 'bg-amber-100 text-amber-800';
    return `
      <article class="shrink-0 bg-white rounded-xl px-3 py-2 shadow-sm border ${served ? 'border-emerald-200' : 'border-gray-200'} flex flex-col gap-1">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-base font-black leading-tight">${ticket(order.ticket)} <span class="font-bold text-gray-700">${esc(order.display_name)}</span></p>
          </div>
          <span class="shrink-0 text-[10px] font-black uppercase tracking-wider px-2 py-1 rounded-full ${badge}">${esc(STATUS[order.status] || order.status)}</span>
        </div>
        <ul class="text-xs text-gray-700 leading-tight space-y-1">${lines.map((l) => {
          const on = !!(l.id && doneLines.has(l.id));
          const strike = on && (preparing || ready);
          return `<li class="flex items-center gap-2 min-h-6">
            ${preparing && l.id ? `<input type="checkbox" data-check-line="${l.id}" ${on ? 'checked' : ''} class="w-6 h-6 shrink-0 accent-red-600">` : ''}
            <span data-line-label class="${strike ? 'line-through text-gray-400' : ''}">${esc(l.qty)} × ${esc(l.name)}</span>
          </li>`;
        }).join('')}</ul>
        ${ready ? `<div class="flex gap-2">
          <button type="button" data-pay="especes" data-pay-order="${order.id}" class="flex-1 min-h-9 rounded-lg font-black text-xs ${pay === 'especes' ? 'bg-gray-900 text-white' : 'bg-white border border-gray-300'}">Espèces</button>
          <button type="button" data-pay="carte" data-pay-order="${order.id}" class="flex-1 min-h-9 rounded-lg font-black text-xs ${pay === 'carte' ? 'bg-gray-900 text-white' : 'bg-white border border-gray-300'}">Carte</button>
        </div>` : ''}
        <div class="flex items-center gap-2">
          <p class="text-sm font-black">${euros(order.total_cents)}</p>
          ${served && pay ? `<p class="text-[11px] font-black uppercase tracking-wide text-emerald-700">${esc(paymentLabel(pay))}</p>` : ''}
          ${next ? `<button type="button" data-status="${order.id}" data-next="${next}" ${next === 'servie' && !pay ? 'disabled' : ''} class="flex-1 min-h-9 rounded-lg bg-red-600 text-white font-black text-xs disabled:opacity-40">${esc(STATUS[next])}</button>` : ''}
          <button type="button" data-drop="${order.id}" class="${next ? '' : 'flex-1 '}min-h-9 px-3 rounded-lg border border-red-200 text-red-600 font-black text-xs">Supprimer</button>
        </div>
      </article>`;
  };
  $('queueOpen').innerHTML = open.length
    ? open.map(card).join('')
    : '<p class="text-gray-500">Aucune commande en cours.</p>';
  $('queueDone').innerHTML = done.length
    ? done.slice().reverse().map(card).join('')
    : '<p class="text-emerald-800/70">Aucune commande servie.</p>';
  requestAnimationFrame(fitQueues);
}

window.addEventListener('resize', () => { fitQueues(); fitPos(); });
if (window.ResizeObserver && $('posGrid')) new ResizeObserver(() => fitPos()).observe($('posGrid'));

function paintMenuAdmin() {
  if (!$('menuAdmin')) return;
  $('menuAdmin').innerHTML = items.map((item) => {
    const src = itemImage(item);
    return `
    <div class="flex items-center justify-between gap-2 bg-white border border-gray-200 rounded-2xl px-4 py-3 min-h-16">
      ${src ? `<img src="${esc(src)}" alt="" class="h-16 w-16 shrink-0 rounded-xl object-cover">` : '<div class="h-16 w-16 shrink-0 rounded-xl bg-gray-100"></div>'}
      <div class="min-w-0 flex-1">
        <p class="font-black truncate ${item.active ? '' : 'line-through text-gray-400'}">${esc(item.name)}</p>
        <p class="text-sm text-gray-500">${esc(groupLabel(itemCategory(item)))} · ${euros(item.price_cents)}</p>
        <select data-set-cat="${item.id}" class="mt-2 min-h-10 rounded-lg border border-gray-300 px-2 text-sm">
          ${GROUPS.map((g) => `<option value="${g.id}" ${itemCategory(item) === g.id ? 'selected' : ''}>${esc(g.label)}</option>`).join('')}
        </select>
      </div>
      <div class="flex gap-2 shrink-0">
        <label class="min-h-12 px-4 rounded-xl border border-gray-300 font-black text-sm flex items-center cursor-pointer">
          Photo
          <input type="file" accept="image/jpeg,image/png,image/webp" data-photo="${item.id}" class="hidden">
        </label>
        <button type="button" data-toggle="${item.id}" class="min-h-12 px-4 rounded-xl border border-gray-300 font-black text-sm">${item.active ? 'Masquer' : 'Afficher'}</button>
        <button type="button" data-del="${item.id}" class="min-h-12 px-4 rounded-xl border border-red-200 text-red-600 font-black text-sm">Suppr.</button>
      </div>
    </div>`;
  }).join('');
}

function bind(id, type, fn) {
  const el = $(id);
  if (el) el.addEventListener(type, fn);
}

bind('loginForm', 'submit', async (event) => {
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

document.querySelectorAll('[data-logout]').forEach((btn) => {
  btn.addEventListener('click', async () => {
    cart.clear();
    till.clear();
    await db.auth.signOut();
    user = null;
    staff = false;
    await boot();
  });
});

document.querySelectorAll('.view-tab').forEach((btn) => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

document.querySelectorAll('.pos-mode').forEach((btn) => {
  btn.addEventListener('click', () => setPosMode(btn.dataset.pos));
});

document.querySelectorAll('.pos-cat').forEach((btn) => {
  btn.addEventListener('click', () => {
    posCat = btn.dataset.cat;
    document.querySelectorAll('.pos-cat').forEach((b) => b.classList.toggle('on', b === btn));
    paintPos();
  });
});

bind('clearServed', 'click', async () => {
  if (!staff) return;
  if (!confirm('Effacer toutes les commandes servies, y compris celles des jours précédents ?')) return;
  const { error, data } = await db.rpc('nvg_resto_clear_served');
  if (error) {
    showQueueMsg('Suppression refusée. Lance le SQL de suppression des commandes si ce n’est pas déjà fait.', false);
    return;
  }
  const n = Number(data) || 0;
  showQueueMsg(n + (n > 1 ? ' commandes servies effacées.' : ' commande servie effacée.'), true);
  await refreshCounter();
  await refreshMine();
});
bind('posClear', 'click', () => { till.clear(); paintPos(); });
bind('posFull', 'click', () => {
  if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
  else document.exitFullscreen().catch(() => {});
});
bind('posPay', 'click', async () => {
  const lines = [...till.entries()].map(([id, qty]) => ({ id, qty }));
  if (!lines.length) return;
  $('posPay').disabled = true;
  const { data, error } = await db.rpc('nvg_resto_place_order', { p_lines: lines });
  if (error) {
    $('posPay').disabled = false;
    showMsg('posMsg', error.message || 'Ticket refusé.', false);
    return;
  }
  await db.rpc('nvg_resto_set_status', { p_order_id: data.id, p_status: 'servie' });
  till.clear();
  paintPos();
  showMsg('posMsg', 'Encaissé ' + ticket(data.ticket) + ' · ' + euros(data.total_cents), true);
  $('posPay').disabled = false;
  await refreshCounter();
});

document.body.addEventListener('click', async (event) => {
  const add = event.target.closest('[data-add]');
  const tillAdd = event.target.closest('[data-till]');
  const tillDec = event.target.closest('[data-till-dec]');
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
  if (tillAdd) {
    const id = tillAdd.dataset.till;
    till.set(id, Math.min(20, (till.get(id) || 0) + 1));
    paintPos();
  }
  if (tillDec) {
    const id = tillDec.dataset.tillDec;
    const n = (till.get(id) || 0) - 1;
    if (n < 1) till.delete(id); else till.set(id, n);
    paintPos();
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
  const payBtn = event.target.closest('[data-pay]');
  if (payBtn && staff) {
    setPayment(payBtn.dataset.payOrder, payBtn.dataset.pay);
    await refreshCounter();
  }
  if (status && staff) {
    if (status.dataset.next === 'servie' && !paymentOf(status.dataset.status)) return;
    const { error } = await db.rpc('nvg_resto_set_status', {
      p_order_id: status.dataset.status,
      p_status: status.dataset.next
    });
    if (!error) await refreshCounter();
  }
  const drop = event.target.closest('[data-drop]');
  if (drop && staff) {
    const order = queueOrders.find((o) => o.id === drop.dataset.drop);
    if (!order || !confirm('Supprimer le ticket ' + ticket(order.ticket) + ' ?')) return;
    const { error } = await db.rpc('nvg_resto_delete_order', { p_order_id: order.id });
    if (error) showQueueMsg('Suppression refusée. Lance le SQL de suppression des commandes si ce n’est pas déjà fait.', false);
    else {
      showQueueMsg('Ticket ' + ticket(order.ticket) + ' supprimé.', true);
      await refreshCounter();
      await refreshMine();
    }
  }
  if (toggle && staff) {
    const item = items.find((i) => i.id === toggle.dataset.toggle);
    if (!item) return;
    await db.from('nvg_resto_items').update({ active: !item.active }).eq('id', item.id);
    await refreshMenu();
  }
  if (del && staff) {
    const gone = items.find((i) => i.id === del.dataset.del);
    await db.from('nvg_resto_items').delete().eq('id', del.dataset.del);
    if (gone?.image_path) await db.storage.from('resto-img').remove([gone.image_path]);
    cart.delete(del.dataset.del);
    till.delete(del.dataset.del);
    await refreshMenu();
  }
});

document.body.addEventListener('change', async (event) => {
  const box = event.target.closest('[data-check-line]');
  if (box) {
    setLineChecked(box.dataset.checkLine, box.checked);
    const label = box.closest('li')?.querySelector('[data-line-label]');
    if (label) {
      label.classList.toggle('line-through', box.checked);
      label.classList.toggle('text-gray-400', box.checked);
    }
    return;
  }
  const cat = event.target.closest('[data-set-cat]');
  if (cat && staff) {
    const { error } = await db.from('nvg_resto_items').update({ category: cat.value }).eq('id', cat.dataset.setCat);
    if (error) showMsg('itemMsg', 'Groupe refusé. Lance le SQL des accompagnements si ce n’est pas déjà fait.', false);
    else await refreshMenu();
    return;
  }
  const input = event.target.closest('[data-photo]');
  if (!input || !staff || !input.files?.[0]) return;
  const id = input.dataset.photo;
  try {
    await saveItemPhoto(id, input.files[0]);
    showMsg('itemMsg', 'Photo enregistrée.', true);
    await refreshMenu();
  } catch (err) {
    showMsg('itemMsg', 'Photo refusée. Lance le SQL des photos si ce n’est pas déjà fait.', false);
  }
  input.value = '';
});

bind('sendOrder', 'click', async () => {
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

bind('itemForm', 'submit', async (event) => {
  event.preventDefault();
  if (!staff) return;
  const cents = parseEuros($('itemPrice').value);
  if (cents == null) {
    showMsg('itemMsg', 'Prix invalide.', false);
    return;
  }
  const { data: created, error } = await db.from('nvg_resto_items').insert({
    name: $('itemName').value.trim(),
    category: $('itemCat').value,
    price_cents: cents,
    sort_order: 100 + items.length
  }).select('id').single();
  if (error || !created) {
    showMsg('itemMsg', 'Ajout impossible.', false);
    return;
  }
  const photo = $('itemPhoto').files?.[0];
  if (photo) {
    try {
      await saveItemPhoto(created.id, photo);
    } catch (_err) {
      showMsg('itemMsg', 'Article ajouté, photo refusée.', false);
      $('itemForm').reset();
      await refreshMenu();
      return;
    }
  }
  $('itemForm').reset();
  showMsg('itemMsg', 'Article ajouté.', true);
  await refreshMenu();
});

setInterval(() => {
  if (!user) return;
  if (!caissePage) refreshMine();
  if (caissePage && staff) refreshCounter();
}, 4000);

db.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') boot();
});
boot();
