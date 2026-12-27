'use strict';

// Admin: applications queue (BR-8), split into Restaurants and Riders tabs. Every action is
// checked again by the API (require_user(['admin'])).
$(function () {
  const ROLES = ['merchant', 'rider'];
  const NOUNS = { merchant: ['restaurant application', 'restaurant applications'], rider: ['rider application', 'rider applications'] };
  const $error = $('#admin-error');
  const dialog = document.getElementById('reject-dialog');
  const $reason = $('#reject-reason');
  const $rejectError = $('#reject-error');
  const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  let rejecting = null;   // { id, $card } of the application being rejected

  function $panel(role) {
    return $('#panel-' + role);
  }

  function updateCounts() {
    ROLES.forEach(function (role) {
      const n = $panel(role).find('.app-card').length;
      const nouns = NOUNS[role];
      $panel(role).find('.app-count').text(n === 0
        ? 'No ' + nouns[1] + ' waiting. All caught up.'
        : n + ' ' + (n === 1 ? nouns[0] : nouns[1]) + ' waiting, oldest first.');
      $('#tab-' + role).text((role === 'merchant' ? 'Restaurants' : 'Riders') + (n > 0 ? ' (' + n + ')' : ''));
    });
  }

  function showError(message) {
    $error.text(message).prop('hidden', false);
  }

  function render(applications) {
    $('.app-list').empty();
    applications.forEach(function (app) {
      const $card = Gursha.fromTemplate('app-template');
      $card.attr('data-id', app.id);
      if (app.role === 'merchant') {
        $card.find('.app-role').text('Restaurant');
        $card.find('.app-title').text(app.restaurant);
        $card.find('.app-sub').text(app.cuisine);
        $card.find('.app-description').text(app.description);
        if (app.image) {
          $card.find('.app-cover').attr({ src: app.image, alt: 'Cover photo of ' + app.restaurant }).prop('hidden', false);
        }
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
      $panel(app.role).find('.app-list').append($card);
    });
    updateCounts();
  }

  // Tabs (WAI-ARIA tabs pattern); the hash keeps the open tab on reload.
  const $tabs = $('.seg-tab');
  function selectTab(role, focus) {
    ROLES.forEach(function (each) {
      const selected = each === role;
      $('#tab-' + each).attr({ 'aria-selected': String(selected), tabindex: selected ? '0' : '-1' });
      $panel(each).prop('hidden', !selected);
    });
    if (focus) {
      document.getElementById('tab-' + role).focus();
    }
    history.replaceState(null, '', role === 'rider' ? '#riders' : '#restaurants');
  }

  $tabs.on('click', function () {
    selectTab(this.id.replace('tab-', ''), false);
  });
  $tabs.on('keydown', function (event) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      selectTab(this.id === 'tab-merchant' ? 'rider' : 'merchant', true);
    }
  });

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
        $('.app-count').text('');
        showError(Gursha.errorMessage(xhr));
      });
  }

  function removeCard($card) {
    $card.remove();
    updateCounts();
  }

  $('.app-list').on('click', '.js-approve', function () {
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

  $('.app-list').on('click', '.js-reject', function () {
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

  if (window.location.hash === '#riders') {
    selectTab('rider', false);
  }
  load();
});