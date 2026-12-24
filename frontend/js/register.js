'use strict';

$(function () {
  const $form = $('#register-form');
  const $error = $('.form-error');
  const $button = $form.find('button[type="submit"]');

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    $button.prop('disabled', true);

    Gursha.post('/api/register', $form.serialize())
      .then(function () {
        return Gursha.post('/api/login', {
          email: $form.find('[name="email"]').val(),
          password: $form.find('[name="password"]').val()
        });
      })
      .done(function () {
        window.location.href = 'index.html';
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        $button.prop('disabled', false);
      });
  });
});