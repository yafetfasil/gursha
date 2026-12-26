'use strict';

// Admin: applications queue (BR-8). This page is only a view: every action is checked again by
// the API (require_user(['admin'])), so loading admin.html without being an admin shows nothing.
$(function () {
  const $list = $('#app-list');
  const $count = $('#app-count');
  const $error = $('#admin-error');
  const dialog = document.getElementById('reject-dialog');
  const $reason = $('#reject-reason');
  const $rejectError = $('#reject-error');
  const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  let rejecting = null;   // { id, $card } of the application being rejected

  function updateCount() {
    const n = $list.children().length;
    $count.text(n === 0 ? 'No applications waiting. All caught up.' : n + (n === 1 ? ' application' : ' applications') + ' waiting, oldest first.');
  }

  function showError(message) {
    $error.text(message).prop('hidden', false);
  }

  function render(applications) {
    $list.empty();
    applications.forEach(function (app) {
      const $card = Gursha.fromTemplate('app-template');
      $card.attr('data-id', app.id);
      if (app.role === 'merchant') {
        $card.find('.app-role').text('Restaurant');
        $card.find('.app-title').text(app.restaurant);
        $card.find('.app-sub').text(app.cuisine);
        $card.find('.app-description').text(app.description);
        $card.find('.app-address').text(app.address);
        $card.find('.app-map-link').attr('href',
          'https://www.openstreetmap.org/?mlat=' + app.lat + '&mlon=' + app.lng + '#map=18/' + app.lat + '/' + app.lng);
      } else {
        $card.find('.app-role').text('Rider');
        $card.find('.app-title').text(app.name);
        $card.find('.app-sub').text(app.vehicle ? app.vehicle.charAt(0).toUpperCase() + app.vehicle.slice(1) : '');
        $card.find('.app-description, .app-address-row').remove();
      }
      $card.find('.app-owner').text(app.name);
      $card.find('.app-email').text(app.email);
      $card.find('.app-phone').text(app.phone || '—');
      $card.find('.app-date').text(dateFormat.format(new Date(app.submitted_at.replace(' ', 'T'))));
      $list.append($card);
    });
    updateCount();
  }

  function load() {
    $.getJSON('/api/admin/applications')
      .done(function (data) {
        render(data.applications);
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $count.text('');
        showError(Gursha.errorMessage(xhr));
      });
  }

  function removeCard($card) {
    $card.remove();
    updateCount();
  }

  $list.on('click', '.js-approve', function () {
    const $card = $(this).closest('.app-card');
    const $buttons = $card.find('button').prop('disabled', true);
    $error.prop('hidden', true);
    Gursha.post('/api/admin/applications/' + $card.attr('data-id') + '/approve', {})
      .done(function () {
        removeCard($card);
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
        $buttons.prop('disabled', false);
      });
  });

  $list.on('click', '.js-reject', function () {
    const $card = $(this).closest('.app-card');
    rejecting = { id: $card.attr('data-id'), $card: $card };
    $('#reject-who').text($card.find('.app-title').text());
    $reason.val('');
    $rejectError.prop('hidden', true);
    dialog.showModal();
    $reason.trigger('focus');
  });

  $('#reject-cancel').on('click', function () {
    dialog.close();
  });

  $('#reject-form').on('submit', function (event) {
    event.preventDefault();
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    Gursha.post('/api/admin/applications/' + rejecting.id + '/reject', { reason: $reason.val() })
      .done(function () {
        dialog.close();
        removeCard(rejecting.$card);
      })
      .fail(function (xhr) {
        $rejectError.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  });

  load();
});