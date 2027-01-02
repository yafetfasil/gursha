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
      const $row = Gursha.fromTemplate('user-row-template').attr('data-id', user.id)
        .attr('aria-label', user.name + ', ' + ROLE_TEXT[user.role] + ', ' + STATUS_TEXT[user.status] + '. Open details');
      $row.find('.user-name').text(user.name);
      $row.find('.user-email').text(user.email);
      $row.find('.user-role').text(ROLE_TEXT[user.role]);
      $row.find('.user-info').text(infoText(user));
      $row.find('.user-status').append($('<span class="status-badge"></span>').addClass(STATUS_CLASS[user.status]).text(STATUS_TEXT[user.status]));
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

  // Account details, with the actions at the bottom.
  const userDialog = document.getElementById('user-dialog');
  const joined = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  let open = null;

  function openUser(user) {
    open = user;
    const canManage = user.role !== 'admin';
    $('#u-name').text(user.name);
    $('#u-status').text(STATUS_TEXT[user.status]).removeClass('is-live is-off is-paused').addClass(STATUS_CLASS[user.status]);
    $('#u-email').text(user.email);
    $('#u-phone').text(user.phone || 'None on file');
    $('#u-role').text(ROLE_TEXT[user.role]);
    $('#u-joined').text(joined.format(new Date(user.created_at)));
    $('#u-info').text(infoText(user));
    $('#u-info-row').prop('hidden', infoText(user) === '');
    $('#u-reason').text(user.status_reason || '');
    $('#u-reason-label').text(user.status === 'rejected' ? 'Rejected because' : 'Suspended because');
    $('#u-reason-row').prop('hidden', !((user.status === 'suspended' || user.status === 'rejected') && user.status_reason));
    $('#u-reset-box, #u-error, #u-done').prop('hidden', true);
    $('#u-reset').prop('hidden', !canManage || user.status === 'suspended');
    $('#u-suspend').prop('hidden', !canManage || user.status !== 'active');
    $('#u-reactivate').prop('hidden', user.status !== 'suspended');
    $('#u-reopen').prop('hidden', user.status !== 'rejected');
    $('#u-review').prop('hidden', user.status !== 'pending')
      .attr('href', 'admin-applications.html' + (user.role === 'rider' ? '#riders' : ''));
    userDialog.showModal();
  }

  $rows.on('click', '.user-row', function () {
    openUser(users[$(this).attr('data-id')]);
  });

  $('#u-close').on('click', function () {
    userDialog.close();
  });

  $('#u-reset').on('click', function () {
    $('#u-reset-email').text(open.email);
    $('#u-reset-box').prop('hidden', false);
    $('#u-error, #u-done').prop('hidden', true);
    $('#u-send-link').prop('disabled', false);
  });

  $('#u-send-link').on('click', function () {
    const $button = $(this).prop('disabled', true);
    $('#u-error').prop('hidden', true);
    Gursha.post('/api/admin/users/' + open.id + '/reset-link', {})
      .done(function (data) {
        $('#u-done').text('Sent. The link reached ' + data.email + ' and works for ' + data.minutes + ' minutes.').prop('hidden', false);
      })
      .fail(function (xhr) {
        $('#u-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
        $button.prop('disabled', false);
      });
  });

  $('#u-suspend').on('click', function () {
    suspending = open;
    userDialog.close();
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

  $('#u-reopen').on('click', function () {
    const user = open;
    const $button = $(this).prop('disabled', true);
    Gursha.post('/api/admin/users/' + user.id + '/reopen', {})
      .done(function () {
        userDialog.close();
        done(user.name + '’s application is back in Applications.');
      })
      .fail(function (xhr) {
        $('#u-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(function () {
        $button.prop('disabled', false);
      });
  });

  $('#u-reactivate').on('click', function () {
    const user = open;
    const $button = $(this).prop('disabled', true);
    Gursha.post('/api/admin/users/' + user.id + '/reactivate', {})
      .done(function () {
        userDialog.close();
        done(user.name + ' can log in again.');
      })
      .fail(function (xhr) {
        $('#u-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(function () {
        $button.prop('disabled', false);
      });
  });

  // BR-92 to BR-94: confirm who is asking first, then show the temporary password once.
  const resetDialog = document.getElementById('reset-dialog');
  let resetting = null;
  $('#u-temp').on('click', function () {
    resetting = open;
    userDialog.close();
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