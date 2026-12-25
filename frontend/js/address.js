'use strict';

$(function () {
  const dialog = document.getElementById('address-dialog');
  if (!dialog) {
    return;
  }

  const MAX_PIN_DISTANCE_M = 300;
  const $form = $('#address-lookup');
  const $input = $('#address-input');
  const $error = $('#address-dialog-error');
  const $mapStep = $('#address-map-step');
  let map = null;
  let marker = null;
  let lookedUp = null;

  function showError(message) {
    $error.text(message).prop('hidden', false);
  }

  function openDialog() {
    $error.prop('hidden', true);
    dialog.showModal();
    $input.trigger('focus');
  }

  function showMap(lat, lng) {
    $mapStep.prop('hidden', false);
    if (map === null) {
      map = L.map('address-map');
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(map);
      marker = L.marker([lat, lng], { draggable: true, title: 'Your door' }).addTo(map);
    } else {
      marker.setLatLng([lat, lng]);
    }
    map.setView([lat, lng], 17);
    map.invalidateSize();
  }

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);

    Gursha.post('/api/geocode', { address: $input.val() })
      .done(function (place) {
        lookedUp = place;
        $('#address-found').text(place.label);
        showMap(place.lat, place.lng);
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      });
  });

  $('#address-confirm').on('click', function () {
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