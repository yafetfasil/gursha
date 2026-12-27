'use strict';

$(function () {
  const $form = $('#login-form');
  const $error = $('.form-error');
  const $button = $form.find('button[type="submit"]');

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    $button.prop('disabled', true);

    Gursha.post('/api/login', $form.serialize())
      .done(function (data) {
        const next = new URLSearchParams(window.location.search).get('next');
        const page = next && data.redirect === 'index.html' && !data.must_change_password ? next : data.redirect;
        window.location.href = Gursha.safePage(page);
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        $button.prop('disabled', false);
      });
  });
});