'use strict';

// Opening hours editor (BR-17). Gets the hours from merchant.js's "merchant:loaded" event,
// and saves the whole week as one JSON list: [{ weekday: 1, opens: "11:00", closes: "15:00" }, ...].
$(function () {
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const DEFAULT_PERIOD = { opens: '11:00', closes: '22:00' };
  const $grid = $('#hours-grid');
  const $form = $('#hours-form');
  const $error = $form.find('.form-error');
  const $ok = $form.find('.form-ok');
  const $save = $form.find('button[type="submit"]');

  function addPeriod($day, period) {
    const name = $day.find('.hours-name').text();
    const $period = Gursha.fromTemplate('period-template');
    $period.find('.js-opens').val(period.opens).attr('aria-label', name + ' opens');
    $period.find('.js-closes').val(period.closes).attr('aria-label', name + ' closes');
    $day.find('.hours-periods').append($period);
  }

  // Show or hide the parts of one day row to match its state.
  function refresh($day) {
    const open = $day.find('.js-open').prop('checked');
    const count = $day.find('.hours-period').length;
    $day.find('.hours-periods').prop('hidden', !open);
    $day.find('.hours-closed').prop('hidden', open);
    $day.find('.js-add').prop('hidden', !open || count >= 2);
    $day.find('.js-remove').each(function (i) {
      $(this).toggleClass('is-invisible', i === 0);   // the first period is removed by unticking the day
    });
  }

  function render(hours) {
    $grid.empty();
    DAYS.forEach(function (name, index) {
      const weekday = index + 1;
      const $day = Gursha.fromTemplate('day-template');
      $day.attr('data-weekday', weekday);
      $day.find('.hours-name').text(name);
      const periods = hours.filter(function (h) { return h.weekday === weekday; });
      $day.find('.js-open').prop('checked', periods.length > 0);
      periods.forEach(function (p) { addPeriod($day, p); });
      $grid.append($day);
      refresh($day);
    });
  }

  $(document).on('merchant:loaded', function (event, data) {
    render(data.hours);
  });

  $grid.on('change', '.js-open', function () {
    const $day = $(this).closest('.hours-day');
    if (this.checked && $day.find('.hours-period').length === 0) {
      addPeriod($day, DEFAULT_PERIOD);
    }
    refresh($day);
  });

  $grid.on('click', '.js-add', function () {
    const $day = $(this).closest('.hours-day');
    addPeriod($day, { opens: '19:00', closes: '23:00' });
    refresh($day);
  });

  $grid.on('click', '.js-remove', function () {
    const $day = $(this).closest('.hours-day');
    $(this).closest('.hours-period').remove();
    refresh($day);
  });

  function collect() {
    const list = [];
    $grid.find('.hours-day').each(function () {
      const $day = $(this);
      if (!$day.find('.js-open').prop('checked')) {
        return;
      }
      $day.find('.hours-period').each(function () {
        list.push({
          weekday: Number($day.attr('data-weekday')),
          opens: $(this).find('.js-opens').val(),
          closes: $(this).find('.js-closes').val()
        });
      });
    });
    return list;
  }

  $form.on('submit', function (event) {
    event.preventDefault();
    $error.prop('hidden', true);
    $ok.prop('hidden', true);
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    $save.prop('disabled', true);
    Gursha.post('/api/merchant/restaurant/hours', { hours: JSON.stringify(collect()) })
      .done(function (data) {
        $ok.text(data.changed ? 'Saved. Customers see the new hours now.' : 'Nothing to save: no changes.').prop('hidden', false);
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(function () {
        $save.prop('disabled', false);
      });
  });
});