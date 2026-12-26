'use strict';

// Rider dashboard: online switch (BR-52). Other rider scripts listen for "rider:status".
$(function () {
  const VEHICLES = { bicycle: 'Bicycle', scooter: 'Scooter', car: 'Car' };
  const $switch = $('#online-switch');

  function render(data) {
    $('#r-name').text(data.name);
    $('#r-status').text(data.is_online ? 'Online' : 'Offline')
      .removeClass('is-live is-off').addClass(data.is_online ? 'is-live' : 'is-off');
    $('#r-hint').text(VEHICLES[data.vehicle] + ' · ' + (data.is_online ? 'You can take orders now.' : 'You are not taking orders.'));
    $('#online-label').text(data.is_online ? 'Online' : 'Offline');
    $switch.attr('aria-checked', String(data.is_online));
    $(document).trigger('rider:status', [data]);
  }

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

  $switch.on('click', function () {
    const online = $switch.attr('aria-checked') !== 'true';
    $switch.prop('disabled', true);
    Gursha.post('/api/rider/status', { online: online ? '1' : '0' })
      .done(render)
      .always(function () {
        $switch.prop('disabled', false);
      });
  });
});