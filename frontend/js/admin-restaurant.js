'use strict';

// Admin: one restaurant. Edit the profile (same rules as the merchant), suspend or reactivate it,
// and moderate the menu (hide or restore a dish, mark it sold out or available).
$(function () {
  const id = new URLSearchParams(window.location.search).get('id') || '';
  const $error = $('#admin-error');
  const $ok = $('#admin-ok');
  const dialog = document.getElementById('reason-dialog');
  let restaurant = null;

  if (document.referrer.indexOf('admin-restaurants.html') !== -1) {
    $('#back-link').attr('href', document.referrer);
  }

  function showError(message) {
    $ok.prop('hidden', true);
    $error.text(message).prop('hidden', false);
  }

  function showOk(message) {
    $error.prop('hidden', true);
    $ok.text(message).prop('hidden', false);
  }

  function renderStatus(r) {
    let text;
    let state;
    let visibility;
    if (r.status === 'pending') {
      [text, state, visibility] = ['Waiting for review', 'is-paused', 'Not on the site yet. Approve or reject it in Applications.'];
    } else if (r.status === 'suspended') {
      [text, state, visibility] = ['Suspended', 'is-off', 'Hidden from customers. The owner can still log in and sees that the restaurant is not live.'];
    } else if (r.owner.status !== 'active') {
      [text, state, visibility] = ['Hidden', 'is-off', 'Hidden because the owner\'s account is suspended. Reactivate the account in Users to show it again.'];
    } else if (r.is_paused) {
      [text, state, visibility] = ['Paused', 'is-paused', 'Customers can see the menu but cannot order until the merchant switches orders back on.'];
    } else {
      [text, state, visibility] = ['Live', 'is-live', 'Customers can see the restaurant and order (when it is open and has available dishes).'];
    }
    $('#r-status').text(text).removeClass('is-live is-paused is-off is-hidden').addClass(state);
    $('#r-visibility').text(visibility);
    $('#r-suspend').prop('hidden', r.status !== 'live');
    $('#r-reactivate').prop('hidden', r.status !== 'suspended');
  }

  function render(data) {
    restaurant = data.restaurant;
    const r = restaurant;
    document.title = r.name + ' · Gursha admin';
    $('#r-title').text(r.name);
    $('#r-sub').text(r.address + ' · Owner: ' + r.owner.name + ' (' + r.owner.email + ')');
    $('#r-owner-link').attr('href', 'admin-users.html?q=' + encodeURIComponent(r.owner.email));
    $('#r-orders-link').attr('href', 'admin-orders.html?status=all&restaurant=' + r.id);
    renderStatus(r);

    const $cuisine = $('#p-cuisine').empty();
    data.cuisines.forEach(function (cuisine) {
      $('<option></option>').val(cuisine).text(cuisine).appendTo($cuisine);
    });
    $('#p-name').val(r.name);
    $cuisine.val(r.cuisine);
    $('#p-description').val(r.description);
    $('#p-phone').val(r.phone);
    $('#p-min').val((r.min_order_cents / 100).toFixed(2));
    $('#p-prep').val(r.prep_minutes);

    const $menu = $('#r-menu').empty();
    if (data.categories.length === 0) {
      $menu.append('<p class="muted">No menu yet.</p>');
    }
    data.categories.forEach(function (category) {
      $('<h3 class="menu-admin-section"></h3>').text(category.name).appendTo($menu);
      const $list = $('<ul class="day-list"></ul>').appendTo($menu);
      if (category.items.length === 0) {
        $('<li class="day-row is-empty"><span class="day-name">No dishes</span><span></span><span></span></li>').appendTo($list);
      }
      category.items.forEach(function (item) {
        const state = item.is_archived ? 'Hidden' : (item.is_available ? '' : 'Sold out');
        const $actions = $('<span class="day-amount menu-admin-actions"></span>');
        if (item.is_archived) {
          $actions.append('<button class="link-btn js-item" type="button" data-action="restore">Restore</button>');
        } else {
          $actions.append($('<button class="link-btn js-item" type="button"></button>')
            .attr('data-action', item.is_available ? 'sold-out' : 'available')
            .text(item.is_available ? 'Mark sold out' : 'Mark available'));
          $actions.append('<button class="link-btn js-item" type="button" data-action="hide">Hide</button>');
        }
        $('<li class="day-row"></li>').attr('data-item', item.id).toggleClass('is-empty', item.is_archived)
          .append($('<span class="day-name"></span>').text(item.name + ' · ' + Gursha.euros(item.price_cents)))
          .append($('<span class="day-count"></span>').text(state))
          .append($actions)
          .appendTo($list);
      });
    });
  }

  function load() {
    return $.getJSON('/api/admin/restaurants/' + encodeURIComponent(id))
      .done(render)
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        showError(Gursha.errorMessage(xhr));
      });
  }

  $('#profile-form').on('submit', function (event) {
    event.preventDefault();
    const $button = $(this).find('button[type=submit]').prop('disabled', true);
    Gursha.post('/api/admin/restaurants/' + restaurant.id, {
      name: $('#p-name').val(),
      cuisine: $('#p-cuisine').val(),
      description: $('#p-description').val(),
      phone: $('#p-phone').val(),
      min_order: $('#p-min').val(),
      prep_minutes: $('#p-prep').val()
    })
      .done(function (data) {
        showOk(data.changed.length === 0 ? 'Nothing changed.' : 'Saved. The changes are live.');
        load();
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      })
      .always(function () {
        $button.prop('disabled', false);
      });
  });

  $('#r-suspend').on('click', function () {
    $('#reason-title').text('Suspend ' + restaurant.name + '?');
    $('#reason-text').text('It disappears from the site at once. Orders already placed stay open; handle them in Orders.');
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
    Gursha.post('/api/admin/restaurants/' + restaurant.id + '/suspend', { reason: $('#reason-input').val() })
      .done(function () {
        dialog.close();
        showOk(restaurant.name + ' is suspended and hidden from customers.');
        load();
      })
      .fail(function (xhr) {
        $('#reason-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  });

  $('#r-reactivate').on('click', function () {
    Gursha.post('/api/admin/restaurants/' + restaurant.id + '/reactivate', {})
      .done(function () {
        showOk(restaurant.name + ' is live again.');
        load();
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      });
  });

  $('#r-menu').on('click', '.js-item', function () {
    const itemId = $(this).closest('[data-item]').attr('data-item');
    $(this).prop('disabled', true);
    Gursha.post('/api/admin/restaurants/' + restaurant.id + '/items/' + itemId + '/' + $(this).attr('data-action'), {})
      .done(function () {
        $error.prop('hidden', true);
        load();
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      });
  });

  if (!/^[0-9]+$/.test(id)) {
    showError('This link has no valid restaurant.');
    return;
  }
  load();
});