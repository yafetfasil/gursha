'use strict';

// Partner application: owner details, restaurant details, and the restaurant's map pin.
// The address must be looked up first; the pin can then be moved up to 300 m onto the entrance.
$(function () {
  const START_VIEW = { center: [38.1938, 15.5540], zoom: 13 };
  const MAX_PIN_DISTANCE_M = 300;

  const $form = $('#partner-form');
  const $error = $form.find('.form-error');
  const $submit = $form.find('button[type="submit"]');
  const $address = $('#address');
  const $status = $('#partner-map-status');

  const map = L.map('partner-map').setView(START_VIEW.center, START_VIEW.zoom);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  }).addTo(map);

  let marker = null;
  let found = null;   // the looked-up point the pin must stay near

  function showError(message) {
    $error.text(message).prop('hidden', false);
    $error[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // purpose=restaurant: look up only; don't change this visitor's delivery address.
  $('#partner-lookup').on('click', function () {
    $error.prop('hidden', true);
    Gursha.post('/api/geocode', { address: $address.val(), purpose: 'restaurant' })
      .done(function (place) {
        found = place;
        if (marker === null) {
          marker = L.marker([place.lat, place.lng], { draggable: true, title: 'Your entrance' }).addTo(map);
        } else {
          marker.setLatLng([place.lat, place.lng]);
        }
        map.setView([place.lat, place.lng], 18);
        $status.text(place.label + ' · Drag the pin onto your entrance.');
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      });
  });

  // Enter in the address box looks it up instead of sending the whole form.
  $address.on('keydown', function (event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      $('#partner-lookup').trigger('click');
    }
  });

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);

    if (!$form[0].checkValidity()) {
      $form[0].reportValidity();   // the browser points at the first field that needs fixing
      return;
    }
    if (marker === null) {
      showError("Look up your restaurant's address and place the pin first.");
      return;
    }
    const pin = marker.getLatLng();
    if (pin.distanceTo([found.lat, found.lng]) > MAX_PIN_DISTANCE_M) {
      showError('The pin is more than 300 m from the address. Move it onto your entrance.');
      return;
    }

    const data = $form.serializeArray();
    data.push({ name: 'lat', value: pin.lat }, { name: 'lng', value: pin.lng });
    $submit.prop('disabled', true).text('Sending…');

    Gursha.post('/api/applications/merchant', $.param(data))
      .then(function () {
        return Gursha.post('/api/login', {
          email: $('#email').val(),
          password: $('#password').val()
        });
      })
      .done(function (login) {
        window.location.href = Gursha.safePage(login.redirect);
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
        $submit.prop('disabled', false).text('Send application');
      });
  });
});