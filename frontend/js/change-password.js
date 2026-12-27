'use strict';

// Change password: any logged-in user, and the required first step after a reset (BR-94).
$(function () {
  const $form = $('#password-form');
  const $error = $form.closest('.auth').find('.form-error');
  const $button = $form.find('button[type=submit]');

  Gursha.me().done(function (user) {
    if (!user) {
      window.location.href = 'login.html';
      return;
    }
    if (user.must_change_password) {
      $('#password-title').text('Choose a new password');
      $('#password-sub').text('Support gave you a temporary password. Replace it with one only you know to continue.');
      $('#current-label').text('Temporary password');
    }
  });

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    const current = $('#current').val();
    const fresh = $('#new').val();
    let problem = '';
    if (!current) {
      problem = 'Enter your current password.';
    } else if (fresh.length < 10) {
      problem = 'Your new password needs at least 10 characters.';
    } else if (fresh !== $('#repeat').val()) {
      problem = 'The two new passwords are not the same.';
    }
    if (problem) {
      $error.text(problem).prop('hidden', false);
      return;
    }
    $button.prop('disabled', true);
    Gursha.post('/api/account/password', { current: current, new: fresh })
      .done(function (data) {
        window.location.href = Gursha.safePage(data.redirect);
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        $button.prop('disabled', false);
      });
  });
});