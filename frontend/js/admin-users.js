'use strict';

// Admin: search accounts, suspend and reactivate them (BR-9).
$(function () {
  const ROLE_TEXT = { customer: 'Customer', merchant: 'Restaurant', rider: 'Rider', admin: 'Admin' };
  const STATUS_TEXT = { active: 'Active', suspended: 'Suspended', pending: 'Waiting for review', rejected: 'Rejected' };
  const STATUS_CLASS = { active: 'is-live', suspended: 'is-off', pending: 'is-paused', rejected: 'is-off' };
  const params = new URLSearchParams(window.location.search);
  const $rows = $('#user-rows');
  const $error = $('#admin-error');
  const $ok = $('#admin-ok');
  const dialog = document.getElementById('reason-dialog');
  let users = {};
  let suspending = null;

  $('#f-q').val(params.get('q') || '');
  $('#f-role').val(params.get('role') || '');
  $('#f-status').val(params.get('status') || '');

  function filters() {
    const result = {};
    ['q', 'role', 'status'].forEach(function (key) {
      const value = $('#f-' + key).val().trim();
      if (value) {
        result[key] = value;
      }
    });
    return result;
  }

  function infoText(user) {
    // BR-86: report counts are shown for judgement only; nothing happens automatically.
    const reports = user.reports > 0 ? ' · ' + user.reports + (user.reports === 1 ? ' report' : ' reports') : '';
    if (user.role === 'merchant') {
      return (user.restaurant || '') + reports;
    }
    if (user.role === 'rider') {
      return user.deliveries + (user.deliveries === 1 ? ' delivery' : ' deliveries') + reports;
    }
    if (user.role === 'customer') {
      return user.orders_placed + (user.orders_placed === 1 ? ' order' : ' orders');
    }
    return '';
  }

  function render(data) {
    users = {};
    $rows.empty();
    data.users.forEach(function (user) {
      users[user.id] = user;
      const $row = Gursha.fromTemplate('user-row-template').attr('data-id', user.id);
      $row.find('.user-name').text(user.name);
      $row.find('.user-email').text(user.email + (user.phone ? ' · ' + user.phone : ''));
      $row.find('.user-reason').text(user.status === 'suspended' && user.status_reason ? 'Reason: ' + user.status_reason : '')
        .prop('hidden', !(user.status === 'suspended' && user.status_reason));
      $row.find('.user-role').text(ROLE_TEXT[user.role]);
      $row.find('.user-info').text(infoText(user));
      $row.find('.user-status').append($('<span class="status-badge"></span>').addClass(STATUS_CLASS[user.status]).text(STATUS_TEXT[user.status]));
      const $action = $row.find('.user-action');
      if (user.role !== 'admin' && user.status !== 'suspended') {
        $action.append('<button class="link-btn js-reset" type="button">Reset password</button>');
      }
      if (user.role !== 'admin' && user.status === 'active') {
        $action.append('<button class="link-btn js-suspend" type="button">Suspend</button>');
      } else if (user.status === 'suspended') {
        $action.append('<button class="link-btn js-reactivate" type="button">Reactivate</button>');
      } else if (user.status === 'pending') {
        $action.append($('<a class="link-btn"></a>').attr('href', 'admin-applications.html' + (user.role === 'rider' ? '#riders' : '')).text('Review'));
      }
      $rows.append($row);
    });
    const n = data.users.length;
    $('#list-count').text(n === 0 ? 'No accounts match.' : n + (n === 1 ? ' account' : ' accounts') + (n === data.limit ? ', showing the newest ' + data.limit : '') + '.');
  }

  function load() {
    const current = filters();
    history.replaceState(null, '', $.isEmptyObject(current) ? window.location.pathname : '?' + $.param(current));
    return $.getJSON('/api/admin/users', current)
      .done(function (data) {
        $error.prop('hidden', true);
        render(data);
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  function done(message) {
    $error.prop('hidden', true);
    $ok.text(message).prop('hidden', false);
    load();
  }

  let typing = null;
  $('#f-q').on('input', function () {
    clearTimeout(typing);
    typing = setTimeout(load, 300);
  });
  $('#f-role, #f-status').on('change', load);
  $('#user-filters').on('submit', function (event) {
    event.preventDefault();
    load();
  });

  $rows.on('click', '.js-suspend', function () {
    suspending = users[$(this).closest('.user-row').attr('data-id')];
    $('#reason-title').text('Suspend ' + suspending.name + '?');
    $('#reason-text').text(suspending.role === 'merchant'
      ? 'They are logged out at once and their restaurant disappears from the site.'
      : 'They are logged out at once and cannot log in until you reactivate the account.');
    $('#reason-ok').text('Suspend');
    $('#reason-input').val('');
    $('#reason-error').prop('hidden', true);
    dialog.showModal();
    $('#reason-input').trigger('focus');
  });

  $('#reason-back').on('click', function () {
    dialog.close();
  });

  $('#reason-form').on('submit', function (event) {
    event.preventDefault();
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    Gursha.post('/api/admin/users/' + suspending.id + '/suspend', { reason: $('#reason-input').val() })
      .done(function (data) {
        dialog.close();
        done(suspending.name + ' is suspended.' + (data.notice ? ' ' + data.notice : ''));
      })
      .fail(function (xhr) {
        $('#reason-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  });

  $rows.on('click', '.js-reactivate', function () {
    const user = users[$(this).closest('.user-row').attr('data-id')];
    $(this).prop('disabled', true);
    Gursha.post('/api/admin/users/' + user.id + '/reactivate', {})
      .done(function () {
        done(user.name + ' can log in again.');
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  });

  // BR-92 to BR-94: confirm who is asking first, then show the temporary password once.
  const resetDialog = document.getElementById('reset-dialog');
  let resetting = null;
  $rows.on('click', '.js-reset', function () {
    resetting = users[$(this).closest('.user-row').attr('data-id')];
    $('#reset-title').text('Reset the password of ' + resetting.name + '?');
    $('#reset-phone').text(resetting.phone || 'no phone number on file');
    $('#reset-step-confirm').prop('hidden', false);
    $('#reset-step-done').prop('hidden', true);
    $('#reset-error').prop('hidden', true);
    $('#reset-checked').prop('checked', false);
    resetDialog.showModal();
  });
  $('#reset-back, #reset-close').on('click', function () {
    $('#reset-password').val('');
    resetDialog.close();
  });
  $('#reset-go').on('click', function () {
    if (!$('#reset-checked').prop('checked')) {
      $('#reset-error').text('Confirm that you checked who is asking first.').prop('hidden', false);
      return;
    }
    const $button = $(this).prop('disabled', true);
    Gursha.post('/api/admin/users/' + resetting.id + '/reset-password', {})
      .done(function (data) {
        $('#reset-password').val(data.temporary_password);
        $('#reset-step-confirm').prop('hidden', true);
        $('#reset-step-done').prop('hidden', false);
        $('#reset-password').trigger('focus').trigger('select');
      })
      .fail(function (xhr) {
        $('#reset-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(function () {
        $button.prop('disabled', false);
      });
  });
  $('#reset-copy').on('click', function () {
    const value = $('#reset-password').val();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(value).then(function () {
        $('#reset-copy').text('Copied');
      });
    } else {
      $('#reset-password').trigger('select');
    }
  });
  // The password leaves the page when the dialog closes, however it is closed.
  resetDialog.addEventListener('close', function () {
    $('#reset-password').val('');
    $('#reset-copy').text('Copy');
  });

  load();
});