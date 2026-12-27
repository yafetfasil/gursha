'use strict';

// Asks for a reset link. The reply never says whether the email has an account.
$(function () {
  const $form = $('#forgot-form');
  const $error = $('.form-error');
  const $button = $form.find('button[type=submit]');
  const label = $button.text();

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    const email = $.trim($('#email').val());
    if (!email || !$form[0].checkValidity()) {
      $error.text('Please enter a valid email address.').prop('hidden', false);
      return;
    }
    $button.prop('disabled', true).text('Sending…');
    Gursha.post('/api/password-reset/request', { email: email })
      .done(function () {
        $('#sent-to').text(email);
        $form.prop('hidden', true);
        $('#forgot-sub').prop('hidden', true);
        $('.form-success').prop('hidden', false);
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        $button.prop('disabled', false).text(label);
      });
  });
});