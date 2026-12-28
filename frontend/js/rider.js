'use strict';

// Rider dashboard: online switch and position (BR-52). The position is the device's location,
// read once when the rider goes online or taps the locate button. Other rider scripts listen
// for "rider:status"; messages go out as "rider:message".
$(function () {
  const VEHICLES = { bicycle: 'Bicycle', scooter: 'Scooter', car: 'Car' };
  const $switch = $('#online-switch');
  const $locate = $('#move-position');
  let current = null;

  function render(data) {
    current = data;
    $('#online-label').text(data.is_online ? 'Online' : 'Go online');
    $('#online-hint').text(VEHICLES[data.vehicle] + ' · ' + (data.is_online
      ? 'The red pin is you. Orders are sorted by how far the pickup is.'
      : 'Go online to see orders near you.'));
    $('.side-status, #brand-online').prop('hidden', !data.is_online);
    $locate.prop('hidden', !data.is_online);
    $switch.attr('aria-checked', String(data.is_online));
    $(document).trigger('rider:status', [data]);
  }

  function message(type, text) {
    $(document).trigger('rider:message', [type, text]);
  }

  function locationError(error) {
    if (error && error.code === 1) {
      return 'Gursha needs your location to show orders near you. Allow location for this site in your browser settings, then try again.';
    }
    return 'We could not find your location. Check that location is turned on, then try again.';
  }

  function busy(on) {
    $switch.prop('disabled', on);
    $locate.prop('disabled', on).attr('aria-busy', String(on));
    $('#online-label').text(on ? 'Finding you…' : (current && current.is_online ? 'Online' : 'Go online'));
  }

  // Goes online, or moves the rider, to where the device says they are.
  function shareLocation() {
    if (!navigator.geolocation) {
      message('error', 'This browser cannot share your location, so you cannot go online with it.');
      return;
    }
    busy(true);
    navigator.geolocation.getCurrentPosition(function (position) {
      Gursha.post('/api/rider/status', {
        online: '1',
        lat: position.coords.latitude,
        lng: position.coords.longitude
      })
        .done(function (data) {
          busy(false);
          render(data);
        })
        .fail(function (xhr) {
          busy(false);
          message('error', Gursha.errorMessage(xhr));
        });
    }, function (error) {
      busy(false);
      message('error', locationError(error));
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  }

  $switch.on('click', function () {
    if ($switch.attr('aria-checked') !== 'true') {
      shareLocation();
      return;
    }
    $switch.prop('disabled', true);
    Gursha.post('/api/rider/status', { online: '0' })
      .done(render)
      .fail(function (xhr) {
        message('error', Gursha.errorMessage(xhr));
      })
      .always(function () {
        $switch.prop('disabled', false);
      });
  });

  $locate.on('click', shareLocation);

  $.getJSON('/api/rider/status')
    .done(render)
    .fail(function (xhr) {
      if (xhr.status === 401) {
        window.location.href = 'login.html';
      } else if (xhr.status === 403) {
        window.location.href = 'application-status.html';
      } else {
        message('error', Gursha.errorMessage(xhr));
      }
    });
});