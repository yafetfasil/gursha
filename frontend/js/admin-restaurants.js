'use strict';

// Admin: every restaurant, with search and a status filter.
$(function () {
  const params = new URLSearchParams(window.location.search);
  const $rows = $('#restaurant-rows');
  const $error = $('#admin-error');

  $('#f-q').val(params.get('q') || '');
  $('#f-status').val(params.get('status') || '');

  // What customers see: the restaurant's own status, its owner's account and the pause switch.
  function visibility(restaurant) {
    if (restaurant.status === 'pending') {
      return ['Waiting for review', 'is-paused'];
    }
    if (restaurant.status === 'suspended') {
      return ['Suspended', 'is-off'];
    }
    if (restaurant.owner_status !== 'active') {
      return ['Hidden: owner suspended', 'is-off'];
    }
    if (restaurant.dishes === 0) {
      return ['Hidden: no dishes', 'is-hidden'];
    }
    return restaurant.is_paused ? ['Paused', 'is-paused'] : ['Live', 'is-live'];
  }

  function filters() {
    const result = {};
    if ($('#f-q').val().trim()) {
      result.q = $('#f-q').val().trim();
    }
    if ($('#f-status').val()) {
      result.status = $('#f-status').val();
    }
    return result;
  }

  function load() {
    const current = filters();
    history.replaceState(null, '', $.isEmptyObject(current) ? window.location.pathname : '?' + $.param(current));
    return $.getJSON('/api/admin/restaurants', current)
      .done(function (data) {
        $error.prop('hidden', true);
        $rows.empty();
        data.restaurants.forEach(function (restaurant) {
          const state = visibility(restaurant);
          const $row = Gursha.fromTemplate('restaurant-row-template')
            .attr('href', 'admin-restaurant.html?id=' + restaurant.id);
          $row.find('.user-name').text(restaurant.name);
          $row.find('.user-email').text('Owner: ' + restaurant.owner);
          $row.find('.user-role').text(restaurant.cuisine);
          $row.find('.user-info').text(restaurant.open_orders > 0
            ? restaurant.open_orders + ' open ' + (restaurant.open_orders === 1 ? 'order' : 'orders')
            : restaurant.dishes + (restaurant.dishes === 1 ? ' dish' : ' dishes'));
          $row.find('.user-status').append($('<span class="status-badge"></span>').addClass(state[1]).text(state[0]));
          $rows.append($row);
        });
        const n = data.restaurants.length;
        $('#list-count').text(n === 0 ? 'No restaurants match.' : n + (n === 1 ? ' restaurant.' : ' restaurants.'));
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  let typing = null;
  $('#f-q').on('input', function () {
    clearTimeout(typing);
    typing = setTimeout(load, 300);
  });
  $('#f-status').on('change', load);
  $('#restaurant-filters').on('submit', function (event) {
    event.preventDefault();
    load();
  });

  load();
});