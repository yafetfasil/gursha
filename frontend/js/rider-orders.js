'use strict';

// Rider orders: the current delivery, or the orders nearby that can be taken (BR-50 to BR-55).
$(function () {
  const POLL_MS = 15000;
  const STATUS_TEXT = {
    preparing: 'Being prepared',
    ready: 'Ready for pickup',
    picked_up: 'On the way'
  };
  const $error = $('#rider-error');
  const $flash = $('#rider-flash');
  const $list = $('#available-list');
  let online = false;
  let active = null;
  let timer = null;
  let map = null;
  let layer = null;

  function showError(message) {
    $flash.prop('hidden', true);
    $error.text(message).prop('hidden', false);
  }

  function showFlash(message) {
    $error.prop('hidden', true);
    $flash.text(message).prop('hidden', false);
  }

  function drawMap(order) {
    if (map === null) {
      map = L.map('delivery-map', { scrollWheelZoom: false });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);
      layer = L.layerGroup().addTo(map);
    }
    map.invalidateSize();
    layer.clearLayers();
    const pickup = [order.restaurant.lat, order.restaurant.lng];
    const dropoff = [order.customer.lat, order.customer.lng];
    L.marker(pickup, { title: 'Pick up: ' + order.restaurant.name }).addTo(layer);
    L.marker(dropoff, { title: 'Deliver to ' + order.customer.first_name }).addTo(layer);
    map.fitBounds([pickup, dropoff], { padding: [32, 32], maxZoom: 16 });
  }

  function renderActive(order) {
    $('#delivery-panel').prop('hidden', false);
    $('#available-panel').prop('hidden', true);
    $('#d-status').text(STATUS_TEXT[order.status]);
    $('#d-restaurant').text(order.restaurant.name);
    $('#d-restaurant-address').text(order.restaurant.address);
    $('#d-customer').text(order.customer.first_name);
    $('#d-address').text(order.customer.address_line + ', ' + order.customer.area);
    $('#d-notes').text(order.customer.notes ? 'Note: ' + order.customer.notes : '').prop('hidden', !order.customer.notes);
    $('#d-summary').text('Order ' + order.ref + ' · ' + order.items + (order.items === 1 ? ' item' : ' items') + ' · ' +
      Gursha.km(order.distance_m) + ' delivery · You earn ' + Gursha.euros(order.earning_cents));

    const $next = $('#d-next');
    if (order.status === 'preparing') {
      $next.text('Waiting for the restaurant').prop('disabled', true).data('action', '');
    } else if (order.status === 'ready') {
      $next.text('Picked up').prop('disabled', false).data('action', 'picked-up');
    } else {
      $next.text('Delivered').prop('disabled', false).data('action', 'delivered');
    }
    $('#d-release').prop('hidden', order.status === 'picked_up');
    drawMap(order);
  }

  function renderAvailable(orders) {
    $('#delivery-panel').prop('hidden', true);
    $('#available-panel').prop('hidden', false);
    $list.empty();
    if (!online) {
      $('#available-hint').text('Go online to see orders near you.');
      return;
    }
    $('#available-hint').text(orders.length === 0
      ? 'No orders to take right now. This list refreshes by itself.'
      : 'Nearest pickup first. You can take one order at a time.');
    orders.forEach(function (order) {
      const $card = Gursha.fromTemplate('available-template');
      $card.attr('data-ref', order.ref);
      $card.find('.available-restaurant').text(order.restaurant);
      $card.find('.available-meta').text('Pickup ' + Gursha.km(order.pickup_m) + ' from you · Drop-off ' +
        Gursha.km(order.distance_m) + ' away in ' + order.dropoff_area);
      $card.find('.available-status').text(STATUS_TEXT[order.status] + ' · ' + order.items + (order.items === 1 ? ' item' : ' items'));
      $card.find('.available-earning').text(Gursha.euros(order.earning_cents));
      $list.append($card);
    });
  }

  function load() {
    return $.getJSON('/api/rider/orders')
      .done(function (data) {
        online = data.is_online;
        active = data.active;
        if (active) {
          renderActive(active);
        } else {
          renderAvailable(data.available);
        }
      });
  }

  function schedule() {
    clearTimeout(timer);
    if (!document.hidden && (online || active)) {
      timer = setTimeout(function () {
        load().always(schedule);
      }, POLL_MS);
    }
  }

  function act(ref, action, $button) {
    $button.prop('disabled', true);
    return Gursha.post('/api/rider/orders/' + encodeURIComponent(ref) + '/' + action, {})
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      })
      .always(function () {
        $button.prop('disabled', false);
        load().always(schedule);
      });
  }

  $(document).on('rider:status', function (event, data) {
    online = data.is_online;
    load().always(schedule);
  });

  $list.on('click', '.js-claim', function () {
    const ref = $(this).closest('.available-card').attr('data-ref');
    act(ref, 'claim', $(this)).done(function () {
      showFlash('Order ' + ref + ' is yours. Head to the restaurant.');
    });
  });

  $('#d-next').on('click', function () {
    const action = $(this).data('action');
    if (!active || !action) {
      return;
    }
    const order = active;
    act(order.ref, action, $(this)).done(function (data) {
      if (action === 'delivered') {
        showFlash('Delivered. You earned ' + Gursha.euros(data.earning_cents) + '.');
      } else {
        $flash.prop('hidden', true);
      }
    });
  });

  $('#d-release').on('click', function () {
    if (!active) {
      return;
    }
    const ref = active.ref;
    act(ref, 'release', $(this)).done(function () {
      showFlash('Order ' + ref + ' released. Another rider can take it.');
    });
  });

  // BR-50: the customer's number is never shown; calls would go through a masked number.
  $('#d-call').on('click', function () {
    if (!active) {
      return;
    }
    $('#call-text').text('In the live service this call goes through a masked number, so you and ' +
      active.customer.first_name + ' never see each other\'s real numbers. This demo does not place calls.');
    document.getElementById('call-dialog').showModal();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      clearTimeout(timer);
    } else {
      load().always(schedule);
    }
  });
});