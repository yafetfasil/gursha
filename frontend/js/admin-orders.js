'use strict';

// Admin: every order with filters. The filters live in the address, so Back from an order keeps them.
$(function () {
  const REFRESH_MS = 20000;
  const STATUS_TEXT = {
    placed: 'Waiting for the restaurant',
    preparing: 'Preparing',
    ready: 'Ready for pickup',
    picked_up: 'On the way',
    delivered: 'Delivered',
    rejected: 'Declined',
    cancelled: 'Cancelled'
  };
  const LATE_AFTER_MINUTES = 10;
  const $rows = $('#order-rows');
  const $count = $('#orders-count');
  const $error = $('#admin-error');
  const params = new URLSearchParams(window.location.search);
  let timer = null;
  let restaurantsLoaded = false;

  $('#f-status').val(params.get('status') || 'active');
  $('#f-ref').val((params.get('q') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5));

  function age(minutes) {
    if (minutes < 60) {
      return minutes + ' min ago';
    }
    if (minutes < 1440) {
      return Math.floor(minutes / 60) + ' h ago';
    }
    return Math.floor(minutes / 1440) + ' d ago';
  }

  function filters() {
    const result = { status: $('#f-status').val() };
    // Until the restaurant list has arrived, the choice from the address is used as it is.
    const restaurant = restaurantsLoaded ? $('#f-restaurant').val() : params.get('restaurant');
    if (restaurant) {
      result.restaurant = restaurant;
    }
    if ($('#f-ref').val()) {
      result.q = $('#f-ref').val();
    }
    return result;
  }

  function render(data) {
    if (!restaurantsLoaded) {
      const $select = $('#f-restaurant');
      data.restaurants.forEach(function (restaurant) {
        $('<option></option>').val(String(restaurant.id)).text(restaurant.name).appendTo($select);
      });
      $select.val(params.get('restaurant') || '');
      restaurantsLoaded = true;
    }
    $rows.empty();
    data.orders.forEach(function (order) {
      const $row = Gursha.fromTemplate('order-row-template');
      const late = order.status === 'placed' && order.minutes >= LATE_AFTER_MINUTES;
      $row.attr('href', 'admin-order.html?ref=' + encodeURIComponent(order.ref)).toggleClass('is-late', late);
      $row.find('.order-row-ref').text(order.ref);
      $row.find('.order-row-restaurant').text(order.restaurant);
      $row.find('.order-row-customer').text('For ' + order.customer + (order.status === 'ready' && !order.has_rider ? ' · no rider yet' : ''));
      $row.find('.order-row-status').text(STATUS_TEXT[order.status] + (late ? ' · late' : ''));
      $row.find('.order-row-total').text(Gursha.euros(order.total_cents));
      $row.find('.order-row-age').text(age(order.minutes));
      $rows.append($row);
    });
    const n = data.orders.length;
    $count.text(n === 0 ? 'No orders match these filters.'
      : n + (n === 1 ? ' order' : ' orders') + (n === data.limit ? ', showing the newest ' + data.limit : '') + '. Refreshes by itself.');
  }

  function load() {
    const current = filters();
    history.replaceState(null, '', '?' + $.param(current));
    return $.getJSON('/api/admin/orders', current)
      .done(function (data) {
        $error.prop('hidden', true);
        render(data);
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $count.text('');
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  function schedule() {
    clearTimeout(timer);
    if (!document.hidden) {
      timer = setTimeout(function () { load().always(schedule); }, REFRESH_MS);
    }
  }

  $('#f-status, #f-restaurant').on('change', function () {
    load().always(schedule);
  });
  let typing = null;
  $('#f-ref').on('input', function () {
    this.value = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    clearTimeout(typing);
    typing = setTimeout(function () { load().always(schedule); }, 300);
  });
  $('#order-filters').on('submit', function (event) {
    event.preventDefault();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      clearTimeout(timer);
    } else {
      load().always(schedule);
    }
  });

  load().always(schedule);
});