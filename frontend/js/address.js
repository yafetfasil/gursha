'use strict';

// Address panel: search, map and confirm, available on every page that loads Leaflet and this script.
// Opens from the address pill, any .js-open-address button, or the "gursha:open-address" event.
$(function () {
  const DIALOG_HTML =
    '<dialog id="address-dialog" class="address-dialog" aria-labelledby="address-dialog-title">' +
      '<h2 id="address-dialog-title">Delivery address</h2>' +
      '<form id="address-lookup" class="address-lookup" action="#" method="post">' +
        '<label class="visually-hidden" for="address-input">Street address</label>' +
        '<input class="text-field" id="address-input" name="address" type="text" placeholder="Street, number and city" autocomplete="street-address" maxlength="200" required>' +
        '<button class="btn btn-primary" type="submit">Look up</button>' +
      '</form>' +
      '<p class="form-error" id="address-dialog-error" role="alert" hidden></p>' +
      '<div class="address-map" id="address-map" role="region" aria-label="Map of your delivery address"></div>' +
      '<p class="field-hint address-status" id="address-status" aria-live="polite">Search for your street, or drag the pin to your door.</p>' +
      '<button class="btn btn-primary btn-lg btn-block" id="address-confirm" type="button" disabled>Use this address</button>' +
      '<button class="address-dialog-close" id="address-cancel" type="button" aria-label="Close">×</button>' +
    '</dialog>';

  if (typeof L === 'undefined') {
    return;
  }
  if (!document.getElementById('address-dialog')) {
    $('body').append(DIALOG_HTML);
  }
  const dialog = document.getElementById('address-dialog');

  // Where the map starts: the centre of the launch city (Messina).
  const START_VIEW = { center: [38.1938, 15.5540], zoom: 13 };
  const STREET_ZOOM = 17;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const $form = $('#address-lookup');
  const $input = $('#address-input');
  const $error = $('#address-dialog-error');
  const $status = $('#address-status');
  const $confirm = $('#address-confirm');
  let map = null;
  let marker = null;

  function showError(message) {
    $error.text(message).prop('hidden', false);
  }

  function pinPlaced(message) {
    $confirm.prop('disabled', false);
    $status.text(message);
  }

  function createMap() {
    map = L.map('address-map').setView(START_VIEW.center, START_VIEW.zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    marker = L.marker(START_VIEW.center, { draggable: true, title: 'Your door' }).addTo(map);
    marker.on('dragend', function () {
      pinPlaced('Pin placed. Zoom in to check it sits on your door.');
    });
    // A tap on the map (not a pan) moves the pin there.
    map.on('click', function (event) {
      marker.setLatLng(event.latlng);
      pinPlaced('Pin placed. Zoom in to check it sits on your door.');
    });
  }

  function openDialog() {
    $error.prop('hidden', true);
    dialog.showModal();
    if (map === null) {
      createMap();
    }
    // The map was measured while the dialog was closed (0 x 0): measure again now.
    map.invalidateSize();
    $input.trigger('focus');
  }

  function goTo(lat, lng) {
    marker.setLatLng([lat, lng]);
    if (reduceMotion) {
      map.setView([lat, lng], STREET_ZOOM);
    } else {
      map.flyTo([lat, lng], STREET_ZOOM, { duration: 1.2 });
    }
  }

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);

    Gursha.post('/api/geocode', { address: $input.val() })
      .done(function (place) {
        goTo(place.lat, place.lng);
        pinPlaced(place.label + ' · Drag the pin to your exact door.');
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      });
  });

  $confirm.on('click', function () {
    const pin = marker.getLatLng();
    $error.prop('hidden', true);
    $confirm.prop('disabled', true).text('Saving…');   // no double submits

    Gursha.post('/api/location', { lat: pin.lat, lng: pin.lng })
      .done(function () {
        dialog.close();
        $(document).trigger('gursha:location-changed');
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      })
      .always(function () {
        $confirm.prop('disabled', false).text('Use this address');
      });
  });

  $(document).on('click', '.address-pill, .js-open-address', openDialog);
  $(document).on('gursha:open-address', openDialog);
  $('#address-cancel').on('click', function () {
    dialog.close();
  });
});