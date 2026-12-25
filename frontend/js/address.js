'use strict';

// Address panel: search box, map and confirm button are all visible from the start.
// The map opens on the city; a lookup flies to the address and drops a draggable pin.
$(function () {
  const dialog = document.getElementById('address-dialog');
  if (!dialog) {
    return;
  }

  const MAX_PIN_DISTANCE_M = 300;
  // Where the map starts before any lookup: the centre of the launch city (Messina).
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
  let lookedUp = null;

  function showError(message) {
    $error.text(message).prop('hidden', false);
  }

  function createMap() {
    map = L.map('address-map').setView(START_VIEW.center, START_VIEW.zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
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
    if (marker === null) {
      marker = L.marker([lat, lng], { draggable: true, title: 'Your door' }).addTo(map);
    } else {
      marker.setLatLng([lat, lng]);
    }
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
        lookedUp = place;
        $status.text(place.label + ' · Drag the pin to your exact door.');
        goTo(place.lat, place.lng);
        $confirm.prop('disabled', false);
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      });
  });

  $confirm.on('click', function () {
    if (marker === null || lookedUp === null) {
      return;
    }
    const pin = marker.getLatLng();
    if (pin.distanceTo([lookedUp.lat, lookedUp.lng]) > MAX_PIN_DISTANCE_M) {
      showError('Your pin is more than 300 m from the address. Move it closer, or change the address.');
      return;
    }

    Gursha.post('/api/location', { lat: pin.lat, lng: pin.lng })
      .done(function () {
        dialog.close();
        $(document).trigger('gursha:location-changed');
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      });
  });

  $('.address-pill, .js-open-address').on('click', openDialog);
  $('#address-cancel').on('click', function () {
    dialog.close();
  });
});