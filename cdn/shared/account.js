// SPDX-FileCopyrightText: 2026 Sebastien Rousseau
// SPDX-License-Identifier: Apache-2.0 OR MIT

// The Account page (/content/account): shows who is signed in, signs
// out, and deletes the account once its email address is typed.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const status = $('account-status');
  const message = $('account-message');
  let email = '';

  function show(text) {
    message.textContent = text;
    message.hidden = false;
  }

  function signedOut(text) {
    status.textContent = text;
    $('signed-in').hidden = true;
    $('signed-out').hidden = false;
  }

  async function load() {
    try {
      const res = await fetch('/api/auth/session', { credentials: 'same-origin' });
      const body = await res.json();
      if (!body.authenticated) return signedOut('You are not signed in.');
      email = body.user.email;
      status.textContent = `Signed in as ${email}.`;
      $('delete-email').textContent = email;
      $('signed-in').hidden = false;
    } catch {
      status.textContent = 'Could not check your session. Reload the page to try again.';
    }
  }

  async function signOut() {
    await fetch('/api/auth/session', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
    signedOut('You are signed out.');
  }

  function matches() {
    return $('delete-confirm').value.trim().toLowerCase() === email.toLowerCase();
  }

  async function deleteAccount(event) {
    event.preventDefault();
    if (!matches()) return;
    const button = $('delete-submit');
    button.disabled = true;
    message.hidden = true;
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: $('delete-confirm').value }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) return signedOut('Your account has been deleted.');
      show(body.error?.message || 'The account could not be deleted. Please try again.');
    } catch {
      show('The account could not be deleted. Check your connection and try again.');
    }
    button.disabled = !matches();
  }

  $('sign-out').addEventListener('click', signOut);
  $('delete-confirm').addEventListener('input', () => { $('delete-submit').disabled = !matches(); });
  $('delete-form').addEventListener('submit', deleteAccount);
  load();
})();
