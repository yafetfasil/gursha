'use strict';

$(function () {
  const $form = $('#rider-form');
  const $error = $form.find('.form-error');
  const $submit = $form.find('button[type="submit"]');

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    $submit.prop('disabled', true).text('Sending…');

    Gursha.post('/api/applications/rider', $form.serialize())
      .then(function () {
        return Gursha.post('/api/login', { email: $('#email').val(), password: $('#password').val() });
      })
      .done(function (login) {
        window.location.href = Gursha.safePage(login.redirect);
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        $submit.prop('disabled', false).text('Send application');
      });
  });
});