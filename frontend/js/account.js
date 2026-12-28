'use strict';

// Account: the user's own name and phone, the saved address (customers) and links to password and privacy.
$(function () {
  const $form = $('#details-form');
  const $error = $('#details-error');
  const $done = $('#details-done');
  const $button = $form.find('button[type=submit]');
  let phoneRequired = false;

  function message($el, text) {
    $el.text(text).prop('hidden', false);
  }

  $.getJSON('/api/account')
    .done(function (data) {
      const account = data.account;
      $('#name').val(account.name);
      $('#email').val(account.email);
      $('#phone').val(account.phone);
      phoneRequired = account.phone_required;
      $('#phone-optional').prop('hidden', phoneRequired);
      $('#phone').prop('required', phoneRequired);
      const since = new Date(account.member_since);
      $('#member-since').text('Member since ' + since.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }));
      // Admins are support themselves: no "contact support" hint, no phone, no data-rights section.
      if (account.role === 'admin') {
        $('#email-hint, #phone-field, #data-section').prop('hidden', true);
        $('#email').removeAttr('aria-describedby');
      }
      if (account.role === 'customer') {
        $('#saved-address').text(data.saved_address || 'No saved address. The next address you enter is saved here.');
        $('#remove-address').prop('hidden', !data.saved_address);
        $('#address-section').prop('hidden', false);
      }
    })
    .fail(function (xhr) {
      if (xhr.status === 401) {
        window.location.href = 'login.html?next=account.html';
        return;
      }
      $form.find('input, button').prop('disabled', true);
      message($('#load-error'), Gursha.errorMessage(xhr));
    });

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    $done.prop('hidden', true);
    const name = $.trim($('#name').val());
    const phone = $.trim($('#phone').val());
    if (!name) {
      message($error, 'Please enter your name.');
      return;
    }
    if (phoneRequired && !phone) {
      message($error, 'Partners and riders need a phone number support can reach.');
      return;
    }
    $button.prop('disabled', true);
    Gursha.post('/api/account', { name: name, phone: phone })
      .done(function (data) {
        message($done, data.changed.length ? 'Saved.' : 'Nothing to change.');
        $('.account-menu-name').text(name);
      })
      .fail(function (xhr) {
        message($error, Gursha.errorMessage(xhr));
      })
      .always(function () {
        $button.prop('disabled', false);
      });
  });

  $('#remove-address').on('click', function () {
    const $remove = $(this).prop('disabled', true);
    Gursha.post('/api/account/address/delete', {})
      .done(function () {
        $('#saved-address').text('No saved address. The next address you enter is saved here.');
        $remove.prop('hidden', true);
        $('#address-done').prop('hidden', false);
      })
      .fail(function (xhr) {
        $remove.prop('disabled', false);
        message($('#address-done'), Gursha.errorMessage(xhr));
      });
  });
});