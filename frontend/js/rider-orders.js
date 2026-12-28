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
  // One map for the whole page: the rider (red), the orders nearby, or the current pickup and drop-off.
  const START_VIEW = { center: [38.1938, 15.5540], zoom: 13 };
  const map = L.map('rider-map', { zoomControl: false }).setView(START_VIEW.center, START_VIEW.zoom);
  L.control.zoom({ position: 'bottomleft' }).addTo(map);
  map.attributionControl.setPosition('bottomleft');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);
  const layer = L.layerGroup().addTo(map);
  // The side panel and fonts can settle after the map starts; measure it again once they have.
  $(window).on('load', function () { map.invalidateSize(); });
  let me = null;
  let meMarker = null;
  let shownKey = '';
  const pins = {};
  const MESSAGE_MS = 6000;
  let messageTimer = null;

  // One message at a time on the sheet; it clears itself after a few seconds.
  function showMessage($shown, text) {
    clearTimeout(messageTimer);
    $error.add($flash).prop('hidden', true);
    $shown.text(text).prop('hidden', false);
    messageTimer = setTimeout(clearMessage, MESSAGE_MS);
  }

  function clearMessage() {
    clearTimeout(messageTimer);
    $error.add($flash).prop('hidden', true);
  }

  function showError(text) {
    showMessage($error, text);
  }

  function showFlash(text) {
    showMessage($flash, text);
  }

  $(document).on('rider:message', function (event, type, text) {
    showMessage(type === 'error' ? $error : $flash, text);
  });

  // Pins are drawn from fixed text and prices only; names go in the title attribute.
  function pin(html, className, title, latlng) {
    return L.marker(latlng, {
      title: title,
      icon: L.divIcon({ className: 'map-pin ' + className, html: html, iconSize: [0, 0], iconAnchor: [0, 0] })
    });
  }

  function drawMe() {
    if (meMarker) {
      meMarker.remove();
      meMarker = null;
    }
    if (me) {
      meMarker = pin('<span class="map-me"></span><span class="map-me-label">You are here</span>', 'is-me', 'You are here', me)
        .setZIndexOffset(1000).addTo(map);
    }
  }

  // Room taken by the floating cards, so pins never end up hidden underneath them.
  function clearArea() {
    const box = document.getElementById('rider-map').getBoundingClientRect();
    const status = document.querySelector('.rider-controls').getBoundingClientRect();
    const sheet = document.getElementById('rider-sheet').getBoundingClientRect();
    const sheetBelow = sheet.left - box.left < 10;
    return {
      paddingTopLeft: [40, status.bottom - box.top + 40],
      paddingBottomRight: sheetBelow ? [40, box.bottom - sheet.top + 60] : [box.right - sheet.left + 40, 40],
      maxZoom: 16
    };
  }

  // Frame the points once per change, so the 15-second refresh never moves the map under the rider's finger.
  function frame(points, key) {
    if (key === shownKey) {
      return;
    }
    shownKey = key;
    const all = me ? points.concat([me]) : points;
    if (all.length > 0) {
      map.fitBounds(all, clearArea());
    } else {
      map.setView(START_VIEW.center, START_VIEW.zoom);
    }
  }

  // On phones the cards sit side by side and are swiped; on computers they are a list.
  function swiping() {
    return getComputedStyle($list[0]).overflowX === 'auto';
  }

  function select(ref, scrollCard) {
    $list.find('.available-card').each(function () {
      $(this).toggleClass('is-selected', $(this).attr('data-ref') === ref);
    });
    Object.keys(pins).forEach(function (key) {
      $(pins[key].getElement()).toggleClass('is-selected', key === ref);
    });
    const $card = $list.find('.available-card[data-ref="' + ref + '"]');
    if ($card.length && scrollCard !== false) {
      $card[0].scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }
  }

  // Swiping to a card selects it and brings its pin into view.
  let settle = null;
  $list.on('scroll', function () {
    if (!swiping()) {
      return;
    }
    clearTimeout(settle);
    settle = setTimeout(function () {
      const middle = $list[0].getBoundingClientRect().left + $list[0].clientWidth / 2;
      let best = null;
      let bestGap = Infinity;
      $list.find('.available-card').each(function () {
        const box = this.getBoundingClientRect();
        const gap = Math.abs(box.left + box.width / 2 - middle);
        if (gap < bestGap) {
          bestGap = gap;
          best = $(this).attr('data-ref');
        }
      });
      if (best && pins[best]) {
        select(best, false);
        map.panInside(pins[best].getLatLng(), clearArea());
      }
    }, 120);
  });

  function renderActive(order) {
    $('#delivery-panel').prop('hidden', false);
    $('#available-panel').prop('hidden', true);
    // One stop at a time: the pickup until the food is collected, then only the customer.
    const collected = order.status === 'picked_up';
    const items = order.items + (order.items === 1 ? ' item' : ' items');
    $('#d-status').text(STATUS_TEXT[order.status]);
    $('#d-step').text(collected ? 'Deliver to' : 'Pick up at');
    $('#delivery-title').text(collected ? order.customer.first_name : order.restaurant.name);
    $('#d-where').text(collected ? order.customer.address_line + ', ' + order.customer.area : order.restaurant.address);
    $('#d-notes').text(collected && order.customer.notes ? 'Note: ' + order.customer.notes : '')
      .prop('hidden', !(collected && order.customer.notes));
    $('#d-summary').text(collected
      ? 'Order ' + order.ref + ' · ' + items + ' · You earn ' + Gursha.euros(order.earning_cents)
      : Gursha.km(order.distance_m) + ' delivery · You earn ' + Gursha.euros(order.earning_cents) + ' · ' + items);
    $('#d-call').prop('hidden', !collected);

    const $next = $('#d-next');
    if (order.status === 'preparing') {
      $next.text('Not ready yet').prop('disabled', true).data('action', '');
    } else if (order.status === 'ready') {
      $next.text('Picked up').prop('disabled', false).data('action', 'picked-up');
    } else {
      $next.text('Delivered').prop('disabled', false).data('action', 'delivered');
    }
    $('#d-release').prop('hidden', collected);

    layer.clearLayers();
    const pickup = [order.restaurant.lat, order.restaurant.lng];
    const dropoff = [order.customer.lat, order.customer.lng];
    pin('<span class="map-tag is-pickup">Pick up</span>', '', 'Pick up: ' + order.restaurant.name, pickup).addTo(layer);
    pin('<span class="map-tag is-dropoff">Drop-off</span>', '', 'Deliver to ' + order.customer.first_name, dropoff).addTo(layer);
    frame([pickup, dropoff], 'active:' + order.ref + ':' + order.status);
  }

  function renderAvailable(orders) {
    $('#delivery-panel').prop('hidden', true);
    $('#available-panel').prop('hidden', false);
    // The list is redrawn on every refresh; keep the rider's place in it.
    const keep = { ref: $list.find('.is-selected').attr('data-ref'), left: $list.scrollLeft() };
    $list.empty();
    layer.clearLayers();
    Object.keys(pins).forEach(function (key) { delete pins[key]; });
    if (!online) {
      $('#available-hint').text('Go online to see orders near you.');
      frame([], 'offline');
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
      pins[order.ref] = pin('<span class="map-tag">' + Gursha.euros(order.earning_cents) + '</span>', '', order.restaurant, [order.lat, order.lng])
        .on('click', function () { select(order.ref); })
        .addTo(layer);
    });
    frame(orders.map(function (order) { return [order.lat, order.lng]; }),
      'list:' + orders.map(function (order) { return order.ref; }).join(','));
    $list.scrollLeft(keep.left);
    if (keep.ref && pins[keep.ref]) {
      select(keep.ref, false);
    } else if (swiping() && orders.length > 0) {
      select(orders[0].ref, false);
    }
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
    clearMessage();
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
    me = data.is_online && data.lat !== null ? [data.lat, data.lng] : null;
    shownKey = '';
    drawMe();
    load().always(schedule);
  });

  $list.on('click', '.available-card', function (event) {
    if ($(event.target).closest('.js-claim').length) {
      return;
    }
    const ref = $(this).attr('data-ref');
    select(ref);
    if (pins[ref]) {
      map.panInside(pins[ref].getLatLng(), clearArea());
    }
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