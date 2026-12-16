// Suppression du compte partagé (application, bot Discord, tournoi).
// Validation : mot de passe retapé, mot SUPPRIMER, confirmation, petit calcul.
// La fonction SQL nvg_delete_my_account refuse une inscription active, un billet
// payé, ou un capitanat avec d'autres membres.
(function () {
  let expected = '';

  function roll() {
    const left = Math.floor(Math.random() * 8) + 2;
    const right = Math.floor(Math.random() * 8) + 1;
    expected = String(left + right);
    const question = document.getElementById('deleteAccountCaptchaQuestion');
    const answer = document.getElementById('deleteAccountCaptchaAnswer');
    if (question) question.textContent = 'Combien font ' + left + ' + ' + right + ' ?';
    if (answer) answer.value = '';
  }

  function say(message, isError) {
    const status = document.getElementById('deleteAccountStatus');
    if (status) {
      status.textContent = message;
      status.classList.toggle('text-red-400', !!isError);
      status.classList.toggle('text-emerald-400', !isError);
      return;
    }
    if (typeof notify === 'function') notify(message, !!isError);
    else alert(message);
  }

  async function deleteMyAccount() {
    if (typeof currentUser === 'undefined' || !currentUser) {
      say('Connecte-toi pour supprimer ton compte.', true);
      return;
    }
    const password = document.getElementById('deleteAccountPassword')?.value || '';
    const word = (document.getElementById('deleteAccountWord')?.value || '').trim();
    const answer = (document.getElementById('deleteAccountCaptchaAnswer')?.value || '').trim();
    if (word !== 'SUPPRIMER') {
      say('Tape SUPPRIMER pour confirmer.', true);
      return;
    }
    if (!password) {
      say('Saisis ton mot de passe.', true);
      return;
    }
    if (!/^\d+$/.test(answer) || answer !== expected) {
      say('La vérification anti-robot est incorrecte.', true);
      roll();
      return;
    }
    if (!window.confirm('Supprimer définitivement ton compte ? Cette action est irréversible. L’application, le bot Discord et le tournoi perdront ce compte.')) return;
    try {
      const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
      if (sessionError) throw sessionError;
      const email = sessionData?.session?.user?.email;
      if (!email) {
        say('Session introuvable. Reconnecte-toi.', true);
        return;
      }
      const { error: authError } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (authError) {
        say('Mot de passe incorrect.', true);
        return;
      }
      const { error } = await supabaseClient.rpc('nvg_delete_my_account');
      if (error) throw error;
      await supabaseClient.auth.signOut();
      say('Ton compte a été supprimé.', false);
      setTimeout(function () { window.location.reload(); }, 1200);
    } catch (err) {
      say('Suppression impossible : ' + (err.message || err), true);
      roll();
    }
  }

  window.refreshDeleteCaptcha = roll;
  window.deleteMyAccount = deleteMyAccount;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', roll);
  } else {
    roll();
  }
})();
