// --- INITIALISATION DE L'APPLICATION PWA NVG ---

console.log("⚡ Initialisation de la PWA Normandy Viking Gaming...");

// Objet global partagé pour stocker les données de l'application
window.db = {
  events: [],
  catalog: [],
  games: [],
  notifications: [],
  users: []
};

// Variable globale pour l'utilisateur connecté
window.currentUser = null;

document.addEventListener("DOMContentLoaded", async () => {
  const initialHash = location.hash.replace('#', '');
  const hashEl = document.getElementById(initialHash);
  const startTab = hashEl && hashEl.classList.contains('tab-content') ? initialHash : 'calendar';
  history.replaceState({ tab: startTab }, '', '#' + startTab);

  // Affiche immédiatement les derniers événements connus (cache local), puis
  // la requête Supabase les rafraîchit en arrière-plan.
  try {
    const cachedEvents = JSON.parse(localStorage.getItem('nvg_events_cache_v1') || 'null');
    if (cachedEvents && Array.isArray(cachedEvents.data) && cachedEvents.data.length > 0) {
      db.events = cachedEvents.data;
      if (typeof renderPublicEvents === 'function') renderPublicEvents();
    }
  } catch (e) {
    // Cache illisible : on laisse le message de chargement.
  }

  // Affichage immédiat de l'onglet public : le calendrier ne doit pas attendre
  // les requêtes de profil et de données. Les onglets réservés attendent l'auth.
  const authOnlyTabs = ['admin', 'logistics', 'games'];
  const canShowBeforeAuth = !authOnlyTabs.includes(startTab);
  if (canShowBeforeAuth) showTab(startTab);

  // Vérification de la session Supabase existante au démarrage
  const { data: { session } } = await supabaseClient.auth.getSession();
  if (session && session.user) {
    // Copie locale valable tant que la session l'est : le menu s'affiche tout de suite,
    // le profil est revérifié ensuite.
    const snapshot = readUserSnapshot(session.user.id);
    if (snapshot) {
      currentUser = snapshot;
      applyUserUi();
      const authModal = document.getElementById('authModal');
      if (authModal) authModal.classList.add('hidden');
      document.body.classList.add('nav-ready');
    }
    await handleSuccessfulAuth(session.user);
  } else {
    showAuthModal();
    // Le calendrier est public : sans session, renderAll ne part pas,
    // et la liste resterait sur « Chargement des événements… ».
    if (typeof loadEvents === 'function') loadEvents();
  }

  if (!canShowBeforeAuth) {
    showTab(startTab);
    // Accès refusé (onglet réservé) : on retombe sur le calendrier.
    const target = document.getElementById(startTab);
    if (target && target.classList.contains('hidden')) showTab('calendar');
  }
  // Session connue : le menu s'affiche d'un bloc, selon le grade.
  document.body.classList.add('nav-ready');
  
  // Enregistrement du Service Worker pour les notifications Push
	if ('serviceWorker' in navigator && 'PushManager' in window) {
	navigator.serviceWorker.register('./sw.js')
		.then((reg) => {
		console.log('✅ Service Worker enregistré avec succès :', reg.scope);
		})
		.catch((err) => {
		console.error('❌ Échec d\'enregistrement du Service Worker :', err);
		});
	}

  // Afficher l'onglet par défaut au démarrage
  refreshLiveStatus();
  setInterval(() => { if (!document.hidden) refreshLiveStatus(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshLiveStatus(); });
  if (/iphone|ipad|ipod/i.test(navigator.userAgent) || (/android/i.test(navigator.userAgent) && /firefox/i.test(navigator.userAgent))) showInstallBanner(false);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data && e.data.tab) showTab(e.data.tab);
    });
  }
});

let navDepth = 0;
let suppressHistory = false;

window.addEventListener('popstate', (e) => {
  navDepth = Math.max(0, navDepth - 1);
  if (e.state && e.state.tab) {
    suppressHistory = true;
    showTab(e.state.tab);
    suppressHistory = false;
  }
});

let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  showInstallBanner(true);
});

function showInstallBanner(canInstall) {
  if (document.getElementById('installBanner')) return;
  if (window.innerWidth >= 768) return;
  if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) return;
  const reportee = localStorage.getItem('nvg_install_reporte');
  if (reportee && Date.now() - Number(reportee) < 7 * 24 * 3600 * 1000) return;

  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const isFirefoxAndroid = /android/i.test(navigator.userAgent) && /firefox/i.test(navigator.userAgent);
  if (!canInstall && !isIOS && !isFirefoxAndroid) return;

  const manualSteps = isIOS
    ? 'Touche le bouton Partager <span class="font-bold">⬆️</span> de Safari, puis « Sur l\'écran d\'accueil ».'
    : 'Ouvre le menu <span class="font-bold">⋮</span> de Firefox, puis « Installer ».';

  const banner = document.createElement('div');
  banner.id = 'installBanner';
  banner.className = 'fixed top-3 left-3 right-3 z-40 bg-[#121722] border border-red-600/50 rounded-2xl p-4 shadow-2xl flex flex-col gap-3';
  banner.innerHTML = `
    <div class="flex items-start gap-3">
      <img src="./Logos/icon-192.png" alt="" class="w-10 h-10 rounded-lg shrink-0">
      <div class="text-xs text-gray-300">
        <p class="font-bold text-white">Installer NVG Companion</p>
        ${canInstall
          ? '<p>Accède à l\'application directement depuis ton écran d\'accueil.</p>'
          : `<p>${manualSteps}</p>`}
      </div>
    </div>
    <div class="flex justify-end gap-2">
      <button id="installLater" class="px-3 py-2 text-xs text-gray-400 hover:text-white transition">Plus tard</button>
      ${canInstall ? '<button id="installYes" class="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition">Installer</button>' : ''}
    </div>
  `;
  document.body.appendChild(banner);

  document.getElementById('installLater').onclick = () => {
    localStorage.setItem('nvg_install_reporte', String(Date.now()));
    banner.remove();
  };
  const yes = document.getElementById('installYes');
  if (yes) {
    yes.onclick = async () => {
      banner.remove();
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
      }
    };
  }
}

function toggleMobileMenu() {
  document.getElementById('mainNav').classList.toggle('hidden');
}

function goBack() {
  if (navDepth > 0) {
    history.back();
  } else {
    showTab('calendar');
  }
}

// Fonction globale pour basculer d'un onglet à un autre
// En quittant un onglet (le lecteur Twitch flottant n'est pas concerné), son état local
// est remis à zéro : à la prochaine ouverture, il repart de l'état par défaut.
let previousAppTab = null;

// Formulaires d'édition (catalogue, événement, jeu, membre) remis à vide en quittant l'onglet.
function resetEditingForms() {
  if (typeof resetCatalogForm === 'function') resetCatalogForm();
  if (typeof resetEventForm === 'function') resetEventForm();
  if (typeof resetGameForm === 'function') resetGameForm();
  if (typeof closeAdminUserModal === 'function') closeAdminUserModal();
}

function leaveAppTab(tab) {
  resetEditingForms();
  if (tab === 'admin') {
    try { localStorage.removeItem('nvg_admin_panel'); } catch (e) { /* stockage indisponible */ }
  }
  if (tab === 'tournoi9' && typeof t9Reset === 'function') t9Reset();
}

function showTab(tabId) {
  // --- SÉCURITÉ : Bloquer l'accès selon le GRADE VIKING ---
  if (currentUser) {
    const rank = currentUser.rank;
    const role = currentUser.role; // Gardé par sécurité de rétrocompatibilité
    
    // Définition des accès selon le grade
    const isStaffOrAdmin = (rank === 'Viking' || rank === 'Grand Jarl' || rank === 'Divinité' || role === 'admin' || role === 'staff');
    const isAdminOnly = (rank === 'Grand Jarl' || rank === 'Divinité' || role === 'admin');

    // Sécurité pour les onglets Jeux et Bot Discord (Viking / Grand Jarl / Divinité)
    if ((tabId === 'games' || tabId === 'bot') && !isStaffOrAdmin) {
      alert("🛡️ Accès refusé : Cette zone est réservée aux Vikings confirmés (Staff) et Jarls.");
      return; 
    }

    // Sécurité pour l'Admin et Logistique (Grand Jarl / Divinité uniquement)
    if ((tabId === 'admin' || tabId === 'logistics') && !isAdminOnly) {
      alert("🛡️ Accès refusé : Cette zone est strictement réservée aux Grand Jarls et Divinités.");
      return; 
    }

    // Compte bénévole : application NVG oui, Tournoi des 9 Mondes non.
    if (tabId === 'tournoi9' && currentUser.account_kind === 'volunteer') {
      alert("Ce compte bénévole ouvre l'application NVG. Le Tournoi des 9 Mondes n'est pas accessible avec ce compte.");
      return;
    }
	
	// Sécurité pour l'affichage de l'onglet Live
	if (tabId === 'live') {
    loadTwitchLive();
	}
  }

  if (window.innerWidth < 768) {
    document.getElementById('mainNav').classList.add('hidden');
  }

  if (!suppressHistory && history.state?.tab !== tabId) {
    history.pushState({ tab: tabId }, '', '#' + tabId);
    navDepth++;
  }

  // Lecteur Twitch : en quittant l'onglet Streams, il passe en mini-lecteur au lieu
  // d'être masqué (le flux continue). Au retour, il reprend sa place.
  let streamsPipActive = false;
  if (tabId === 'streams') {
    if (typeof exitStreamsPip === 'function') exitStreamsPip();
  } else if (typeof enterStreamsPip === 'function') {
    streamsPipActive = enterStreamsPip();
    // Mini-lecteur impossible (pause, arrêt, lecteur pas prêt) : on coupe le son
    // au lieu de laisser le flux jouer dans un onglet masqué.
    if (!streamsPipActive && typeof pauseStreamsIfNotPip === 'function') pauseStreamsIfNotPip();
  }

  // Lecteur YouTube : même principe, le mini-lecteur ne s'ouvre que si la vidéo joue.
  let videosPipActive = false;
  if (tabId === 'videos') {
    if (typeof exitVideosPip === 'function') exitVideosPip();
  } else if (typeof enterVideosPip === 'function') {
    videosPipActive = enterVideosPip();
    if (!videosPipActive && typeof pauseVideosIfNotPip === 'function') pauseVideosIfNotPip();
  }

  if (previousAppTab && previousAppTab !== tabId) leaveAppTab(previousAppTab);
  previousAppTab = tabId;

  const tabs = document.querySelectorAll('.tab-content');
  tabs.forEach(tab => {
    if (streamsPipActive && tab.id === 'streams') return;
    if (videosPipActive && tab.id === 'videos') return;
    tab.classList.add('hidden');
  });

  const targetTab = document.getElementById(tabId);
  if (targetTab) {
    targetTab.classList.remove('hidden');
  }

  // Mettre en valeur le bouton actif dans la navigation
  const navButtons = document.querySelectorAll('.nav-btn');
  navButtons.forEach(btn => {
    btn.classList.remove('bg-white/10', 'text-white', 'bg-red-600');
    if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(tabId)) {
      btn.classList.add('bg-white/10', 'text-white');
    }
  });

  if (tabId === 'streams' && typeof renderStreams === 'function') {
    renderStreams();
  }

  if (tabId === 'videos' && typeof loadVideos === 'function') {
    loadVideos();
  }

  if (tabId === 'tournoi9' && typeof loadTournoi9 === 'function') {
    loadTournoi9();
  }

  // Rafraîchit les destinations (Nieuwheim / événements à venir) à l'ouverture de l'onglet Jeux.
  if (tabId === 'games' && typeof refreshGamesTab === 'function') {
    refreshGamesTab();
  }

  if (tabId === 'notifications' && typeof loadNotifications === 'function') {
    loadNotifications();
  }

  // Charger dynamiquement les données si l'onglet est sélectionné
  if (tabId === 'account' && typeof loadAccountTab === 'function') {
    loadAccountTab();
  }
  
  // Forcer le chargement de la liste des utilisateurs à l'ouverture de l'onglet admin
  if (tabId === 'admin' && typeof loadUsers === 'function') {
    loadUsers();
  }

  // Retour sur le dernier sous-onglet ouvert de l'espace admin (conservé après actualisation).
  if (tabId === 'admin' && typeof showAdminPanel === 'function') {
    let lastPanel = 'membres';
    try { lastPanel = localStorage.getItem('nvg_admin_panel') || 'membres'; } catch (e) { /* stockage indisponible */ }
    if (document.getElementById('adminPanel-' + lastPanel)) showAdminPanel(lastPanel);
  }

  // Boîte de réception « Contact » (admins uniquement, la RLS protège les données).
  if (tabId === 'admin' && typeof loadContactMessages === 'function') {
    loadContactMessages();
  }
}

// Gestion de l'authentification réussie
// Connexion : charge le profil, applique le grade admin réservé à asterz et crée le profil s'il manque. Voir NOTES.md section 5.
// Copie locale de l'utilisateur connecté, seulement si elle correspond à la session.
function readUserSnapshot(userId) {
  try {
    const snapshot = JSON.parse(localStorage.getItem('nvg_user_snapshot') || 'null');
    return snapshot && snapshot.id === userId && snapshot.user ? snapshot.user : null;
  } catch (e) {
    return null;
  }
}

function saveUserSnapshot() {
  if (!currentUser) return;
  try {
    const user = { ...currentUser, email: undefined };
    if (typeof user.avatar_url === 'string' && user.avatar_url.startsWith('data:')) user.avatar_url = '';
    localStorage.setItem('nvg_user_snapshot', JSON.stringify({ id: currentUser.id, user }));
  } catch (e) {
    // Quota dépassée : Twitch et le pseudo restent en mémoire, l'avatar revient de la base.
  }
}

async function handleSuccessfulAuth(authUser) {
  const email = authUser.email ? authUser.email.toLowerCase() : '';
  
  const isEmailConfirmed = !!authUser.email_confirmed_at;
  
  let { data: userProfile, error } = await supabaseClient
    .from('nvg_users')
    .select('*')
    .eq('id', authUser.id)
    .single();

  let pseudo = userProfile ? userProfile.name : (authUser.user_metadata?.pseudo || email.split('@')[0] || 'Viking');
  let role = userProfile ? userProfile.role : 'Membre';
  let rank = userProfile ? userProfile.rank : 'Petit Viking';
  let avatarUrl = userProfile ? userProfile.avatar_url : '';
  
  let isVerifiedInDb = userProfile ? (userProfile.verified ?? false) : false;

  // SYNCHRONISATION AUTOMATIQUE
  if (isEmailConfirmed && !isVerifiedInDb) {
    isVerifiedInDb = true; 
    if (userProfile) {
      await supabaseClient.from('nvg_users').update({ verified: true }).eq('id', authUser.id);
    }
  }

  const pseudoLower = pseudo.toLowerCase();

  // Attribution automatique des privilèges Divinité pour l'admin principal
  if (pseudoLower === 'asterz' || email === 'asterz@virtual-lan.fr') {
    role = 'admin';
    rank = 'Divinité';
    isVerifiedInDb = true;
  }

  currentUser = {
    id: authUser.id,
    name: pseudo,
    email: authUser.email,
    role: role,
    rank: rank,
    verified: isVerifiedInDb,
    avatar_url: avatarUrl,
    notif_baseline: userProfile ? userProfile.notif_baseline : null,
    twitch_channel: userProfile ? userProfile.twitch_channel : '',
    account_kind: userProfile && userProfile.account_kind ? userProfile.account_kind : 'member'
  };

  // L'avatar fichier est une image encodée, trop lourde pour le stockage local.
  // Si l'écriture échoue, le profil en mémoire doit quand même remplir le formulaire.
  saveUserSnapshot();

  if (!userProfile) {
    await supabaseClient.from('nvg_users').upsert([{
      id: currentUser.id,
      name: currentUser.name,
      email: currentUser.email,
      rank: currentUser.rank,
      role: currentUser.role,
      verified: currentUser.verified,
      avatar_url: currentUser.avatar_url
    }]);
  }

  showNotifPrompt();

  const authModal = document.getElementById('authModal');
  if (authModal) authModal.classList.add('hidden');

  applyUserUi();
  await renderAll();
}

// Profil et boutons selon le grade. Appelé après la vérification du profil, et au
// démarrage à partir de la copie locale (menu affiché tout de suite).
function applyUserUi() {
  const profileBadge = document.getElementById('userProfileBadge');
  const userNameEl = document.getElementById('sidebarUserName');
  const userRankEl = document.getElementById('sidebarUserRank');
  const userAvatarEl = document.getElementById('sidebarUserAvatar');
  
  if (profileBadge && userNameEl && userRankEl && userAvatarEl) {
    userNameEl.textContent = currentUser.name;
    userRankEl.textContent = currentUser.rank;
    
    if (currentUser.avatar_url && currentUser.avatar_url !== 'EMPTY') {
      userAvatarEl.innerHTML = `<img src="${currentUser.avatar_url}" class="w-full h-full object-cover rounded-xl">`;
    } else {
      userAvatarEl.innerHTML = `<span class="text-xs">👤</span>`;
    }
    
    profileBadge.classList.remove('hidden');
  }

  // --- GESTION DES DROITS D'AFFICHAGE DES BOUTONS SELON LE GRADE ---
  const logisticsNavBtn = document.getElementById('navLogisticsBtn');
  const adminNavBtn = document.getElementById('navAdminBtn');
  const gamesNavBtn = document.getElementById('navGamesBtn');
  const botNavBtn = document.getElementById('navBotBtn');

  const currentRank = currentUser.rank;
  const currentRole = currentUser.role;
  const hasAdminRights = (currentRank === 'Grand Jarl' || currentRank === 'Divinité' || currentRole === 'admin');
  const hasStaffRights = (hasAdminRights || currentRank === 'Viking' || currentRole === 'staff');

  if (logisticsNavBtn) {
    if (hasAdminRights) logisticsNavBtn.classList.remove('hidden');
    else logisticsNavBtn.classList.add('hidden');
  }

  if (adminNavBtn) {
    if (hasAdminRights) adminNavBtn.classList.remove('hidden');
    else adminNavBtn.classList.add('hidden');
  }

  if (gamesNavBtn) {
    if (hasStaffRights) gamesNavBtn.classList.remove('hidden');
    else gamesNavBtn.classList.add('hidden');
  }

  if (botNavBtn) {
    if (hasStaffRights) botNavBtn.classList.remove('hidden');
    else botNavBtn.classList.add('hidden');
  }

  const tournoiNavBtn = document.getElementById('navTournoiBtn');
  if (tournoiNavBtn) {
    tournoiNavBtn.classList.toggle('hidden', currentUser.account_kind === 'volunteer');
  }
  if (currentUser.account_kind === 'volunteer') {
    const tournoiPane = document.getElementById('tournoi9');
    if (tournoiPane && !tournoiPane.classList.contains('hidden')) {
      alert("Ce compte bénévole ouvre l'application NVG. Le Tournoi des 9 Mondes n'est pas accessible avec ce compte.");
      showTab('calendar');
    }
  }

  // Bouton « Forcer l'actualisation » du module Vidéos : admins uniquement.
  const videosRefreshBtn = document.getElementById('videosRefreshBtn');
  if (videosRefreshBtn) {
    if (hasAdminRights) videosRefreshBtn.classList.remove('hidden');
    else videosRefreshBtn.classList.add('hidden');
  }

  // L'onglet Mon compte peut déjà être affiché (actualisation sur #account)
  // avant que le profil existe. On le remplit dès que le compte est connu.
  const accountTab = document.getElementById('account');
  if (accountTab && !accountTab.classList.contains('hidden') && typeof loadAccountTab === 'function') {
    loadAccountTab();
  }
}

async function renderAll() {
  // Les chargements sont indépendants : les lancer en parallèle évite d'attendre
  // cinq requêtes successives au démarrage.
  const tasks = [
    ['loadEvents', typeof loadEvents === 'function' ? loadEvents() : null],
    ['loadCatalog', typeof loadCatalog === 'function' ? loadCatalog() : null],
    ['loadGames', typeof loadGames === 'function' ? loadGames() : null],
    ['loadNotifications', typeof loadNotifications === 'function' ? loadNotifications() : null],
    ['loadUsers', typeof loadUsers === 'function' ? loadUsers() : null]
  ].filter(([, promise]) => promise);
  const results = await Promise.allSettled(tasks.map(([, promise]) => promise));
  results.forEach((result, i) => {
    if (result.status === 'rejected') console.error(`Erreur ${tasks[i][0]}`, result.reason);
  });
}

function showAuthModal() {
  const authModal = document.getElementById('authModal');
  if (authModal) authModal.classList.remove('hidden');
}

async function handleLogout() {
  await supabaseClient.auth.signOut();
  window.location.reload();
}

// Remplace 'ton_nom_de_chaine_twitch' par ton vrai nom de chaîne Twitch NVG
const TWITCH_CHANNEL = 'nvgamingtv'; // Ton nom de chaîne Twitch

function loadTwitchLive() {
  const liveContainer = document.getElementById('liveContainer');
  const liveIndicator = document.getElementById('liveIndicator');

  if (!liveContainer) return;

  // Structure de la page Live
  liveContainer.innerHTML = `
    <div class="space-y-4">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#1f293d] pb-3">
        <h2 class="text-xl font-black text-white uppercase flex items-center gap-2">
          <span>Live NVG ⚔️</span>
        </h2>
        <div id="twitchViewerCount" class="text-xs font-bold text-gray-400 bg-[#07090e] border border-[#1f293d] px-3 py-1.5 rounded-xl w-fit flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-gray-500 inline-block"></span> <span>Vérification du direct...</span>
        </div>
      </div>

      <div class="flex flex-col gap-6">
        <!-- Lecteur Vidéo -->
        <div class="space-y-3">
          <div class="aspect-video w-full rounded-xl overflow-hidden border border-[#1f293d]">
            <iframe 
              src="https://player.twitch.tv/?channel=${TWITCH_CHANNEL}&parent=app.nvg-tv.com&parent=localhost" 
              height="100%" 
              width="100%" 
              allow="autoplay; fullscreen"
              allowfullscreen>
            </iframe>
          </div>
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-gray-400 px-1">
            <span>Si le lecteur indique "Hors ligne", le direct n'a pas encore commencé. Si rien ne s'affiche, ton navigateur bloque peut-être les contenus Twitch (Brave, Firefox : désactive la protection renforcée pour ce site).</span>
            <a href="https://twitch.tv/${TWITCH_CHANNEL}" target="_blank" class="text-red-500 hover:underline font-bold whitespace-nowrap">Ouvrir sur Twitch ↗</a>
          </div>
        </div>

        <!-- Chat Twitch -->
        <div class="h-[500px] w-full rounded-xl overflow-hidden border border-[#1f293d] bg-[#07090e]">
          <iframe 
            src="https://www.twitch.tv/embed/${TWITCH_CHANNEL}/chat?parent=app.nvg-tv.com&parent=localhost&darkpopout" 
            height="100%" 
            width="100%">
          </iframe>
        </div>
      </div>
    </div>
  `;

  refreshLiveStatus();
}

// Statut du direct et nombre de spectateurs via la fonction Edge twitch-live (API officielle Twitch). Appelée au chargement, toutes les 30 s quand l'onglet est visible, et au retour sur l'onglet.
async function refreshLiveStatus() {
  const viewerBadge = document.getElementById('twitchViewerCount');
  const navBtn = document.getElementById('navLiveBtn');
  const navDot = document.getElementById('liveIndicator');
  const navViewers = document.getElementById('liveViewers');

  let isLive;
  let viewers = null;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/twitch-live?login=${TWITCH_CHANNEL}`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` }
    });
    if (!res.ok) return;
    const data = await res.json();
    isLive = !!data.live;
    viewers = isLive ? data.viewers : null;
  } catch (err) {
    console.error("Erreur vérification statut Twitch", err);
    return;
  }
  if (navDot) {
    navDot.classList.toggle('bg-emerald-500', isLive);
    navDot.classList.toggle('bg-red-500', !isLive);
  }
  if (navBtn) {
    navBtn.classList.toggle('text-emerald-400', isLive);
    navBtn.classList.toggle('text-red-500', !isLive);
  }
  if (navViewers) {
    navViewers.textContent = isLive && viewers !== null ? `👁 ${viewers}` : '';
  }

  if (viewerBadge) {
    if (!isLive) {
      viewerBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-red-500 inline-block"></span> <span>Chaîne hors ligne</span>`;
    } else {
      const label = viewers !== null ? `${viewers} spectateurs en direct` : 'En direct';
      viewerBadge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span> <span class="text-white font-bold">${label}</span>`;
    }
  }
}
