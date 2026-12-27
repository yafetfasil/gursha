'use strict';

// The token comes in the URL fragment (#token=…), which browsers never send to a server or in a
// Referer header. It is read once and removed from the address bar and the history.
$(function () {
  const match = /^#token=([a-f0-9]{64})$/.exec(window.location.hash);
  const token = match ? match[1] : '';
  if (window.location.hash) {
    history.replaceState(null, '', window.location.pathname);
  }

  const $form = $('#reset-form');
  const $error = $('.form-error');
  const $button = $form.find('button[type=submit]');

  function linkDead(message) {
    $error.text(message).prop('hidden', false);
    $form.prop('hidden', true);
    $('#reset-sub').prop('hidden', true);
    $('#new-link').prop('hidden', false);
  }

  if (!token) {
    linkDead('This link is not complete. Open it again from the email, or ask for a new one.');
    return;
  }

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    const fresh = $('#new').val();
    if (fresh.length < 10) {
      $error.text('Your new password needs at least 10 characters.').prop('hidden', false);
      return;
    }
    if (fresh !== $('#repeat').val()) {
      $error.text('The two passwords are not the same.').prop('hidden', false);
      return;
    }
    $button.prop('disabled', true);
    Gursha.post('/api/password-reset/confirm', { token: token, password: fresh })
      .done(function () {
        $('h1').text('Password changed');
        $form.prop('hidden', true);
        $('#reset-sub').prop('hidden', true);
        $('.form-success').prop('hidden', false);
      })
      .fail(function (xhr) {
        if (xhr.status === 400) {
          linkDead(Gursha.errorMessage(xhr));
          return;
        }
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        $button.prop('disabled', false);
      });
  });
});