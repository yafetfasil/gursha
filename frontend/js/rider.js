'use strict';

// Rider dashboard: online switch and position (BR-52). Other rider scripts listen for "rider:status".
$(function () {
  const VEHICLES = { bicycle: 'Bicycle', scooter: 'Scooter', car: 'Car' };
  const START_VIEW = { center: [38.1938, 15.5540], zoom: 13 };
  const STREET_ZOOM = 16;
  const $switch = $('#online-switch');
  const $error = $('#rider-error');
  const dialog = document.getElementById('position-dialog');
  const $positionError = $('#position-error');
  const $positionStatus = $('#position-status');
  const $confirm = $('#position-confirm');
  let current = null;
  let map = null;
  let marker = null;

  function render(data) {
    current = data;
    $('#r-name').text(data.name);
    $('#r-status').text(data.is_online ? 'Online' : 'Offline')
      .removeClass('is-live is-off').addClass(data.is_online ? 'is-live' : 'is-off');
    $('#r-hint').text(VEHICLES[data.vehicle] + ' · ' + (data.is_online ? 'You can take orders now.' : 'You are not taking orders.'));
    $('#online-label').text(data.is_online ? 'Online' : 'Offline');
    $('#online-hint').text(data.is_online ? 'Orders are sorted by how far the pickup is from you.' : 'Go online to see orders near you.');
    $('#move-position').prop('hidden', !data.is_online);
    $switch.attr('aria-checked', String(data.is_online));
    $(document).trigger('rider:status', [data]);
  }

  function showError(message) {
    $error.text(message).prop('hidden', false);
  }

  function pinPlaced(message) {
    $confirm.prop('disabled', false);
    $positionStatus.text(message);
  }

  function createMap() {
    map = L.map('position-map').setView(START_VIEW.center, START_VIEW.zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    marker = L.marker(START_VIEW.center, { draggable: true, title: 'You' }).addTo(map);
    marker.on('dragend', function () {
      pinPlaced('Pin placed.');
    });
    map.on('click', function (event) {
      marker.setLatLng(event.latlng);
      pinPlaced('Pin placed.');
    });
  }

  function moveTo(lat, lng) {
    marker.setLatLng([lat, lng]);
    map.setView([lat, lng], STREET_ZOOM);
  }

  function openPosition() {
    $positionError.prop('hidden', true);
    $error.prop('hidden', true);
    dialog.showModal();
    if (map === null) {
      createMap();
    }
    map.invalidateSize();
    if (current && current.lat !== null) {
      moveTo(current.lat, current.lng);
      pinPlaced('This is your current position. Move the pin if you are somewhere else.');
    }
    $confirm.text(current && current.is_online ? 'Update my position' : 'Go online here');
  }

  $switch.on('click', function () {
    if ($switch.attr('aria-checked') !== 'true') {
      openPosition();
      return;
    }
    $error.prop('hidden', true);
    $switch.prop('disabled', true);
    Gursha.post('/api/rider/status', { online: '0' })
      .done(render)
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      })
      .always(function () {
        $switch.prop('disabled', false);
      });
  });

  $('#move-position').on('click', openPosition);
  $('#position-cancel').on('click', function () {
    dialog.close();
  });

  $('#use-location').on('click', function () {
    $positionError.prop('hidden', true);
    if (!navigator.geolocation) {
      $positionError.text('Your browser cannot share your location. Search or drag the pin instead.').prop('hidden', false);
      return;
    }
    $positionStatus.text('Finding you…');
    navigator.geolocation.getCurrentPosition(function (position) {
      moveTo(position.coords.latitude, position.coords.longitude);
      pinPlaced('Found you. Move the pin if it is not quite right.');
    }, function () {
      $positionStatus.text('');
      $positionError.text('We could not get your location. Search or drag the pin instead.').prop('hidden', false);
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  });

  $('#position-lookup').on('submit', function (event) {
    event.preventDefault();
    $positionError.prop('hidden', true);
    Gursha.post('/api/geocode', { address: $('#position-input').val(), purpose: 'rider' })
      .done(function (place) {
        moveTo(place.lat, place.lng);
        pinPlaced(place.label);
      })
      .fail(function (xhr) {
        $positionError.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  });

  $confirm.on('click', function () {
    const pin = marker.getLatLng();
    const label = $confirm.text();
    $confirm.prop('disabled', true).text('Saving…');
    Gursha.post('/api/rider/status', { online: '1', lat: pin.lat, lng: pin.lng })
      .done(function (data) {
        dialog.close();
        render(data);
      })
      .fail(function (xhr) {
        $positionError.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(function () {
        $confirm.prop('disabled', false).text(label);
      });
  });

  $.getJSON('/api/rider/status')
    .done(render)
    .fail(function (xhr) {
      if (xhr.status === 401) {
        window.location.href = 'login.html';
      } else if (xhr.status === 403) {
        window.location.href = 'application-status.html';
      } else {
        $('#r-status').text(Gursha.errorMessage(xhr));
      }
    });
});