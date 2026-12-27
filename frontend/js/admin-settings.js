'use strict';

// Admin: delivery fee rules and commission (BR-66). New values apply to new orders only.
$(function () {
  const FIELDS = { base_fee: '#s-base', per_km: '#s-km', road_factor: '#s-road', max_distance_km: '#s-max', commission_percent: '#s-commission' };
  const $form = $('#settings-form');
  const $error = $('#admin-error');
  const $ok = $('#admin-ok');

  function number(selector) {
    return parseFloat(String($(selector).val()).replace(',', '.'));
  }

  // The same formula as the server's delivery_quote(), for a 3 km straight-line trip.
  function showExample() {
    const road = Math.round(3000 * number('#s-road') / 100) * 100;
    const fee = Math.round((number('#s-base') * 100 + number('#s-km') * 100 * road / 1000) / 10) * 10;
    $('#s-example').text(isNaN(fee) ? '' : 'Example: 3 km in a straight line is about ' + (road / 1000).toFixed(1)
      + ' km by road, so the fee is ' + Gursha.euros(fee) + '.');
  }

  function load() {
    return $.getJSON('/api/admin/settings')
      .done(function (data) {
        $.each(FIELDS, function (name, selector) {
          $(selector).val(data.settings[name]);
        });
        showExample();
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  $form.on('input', 'input', showExample);

  $form.on('submit', function (event) {
    event.preventDefault();
    const data = {};
    $.each(FIELDS, function (name, selector) {
      data[name] = $(selector).val();
    });
    const $button = $form.find('button[type=submit]').prop('disabled', true);
    Gursha.post('/api/admin/settings', data)
      .done(function (result) {
        $error.prop('hidden', true);
        $ok.text(result.changed.length === 0 ? 'Nothing changed.' : 'Saved. New orders use these values from now on.').prop('hidden', false);
        load();
      })
      .fail(function (xhr) {
        $ok.prop('hidden', true);
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(function () {
        $button.prop('disabled', false);
      });
  });

  load();
});