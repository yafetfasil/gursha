'use strict';

// Admin dashboard: today's numbers and orders waiting too long for the restaurant (BR-40).
$(function () {
  const REFRESH_MS = 30000;
  const STATUS_LABELS = [
    ['placed', 'Waiting for the restaurant'],
    ['preparing', 'Preparing'],
    ['ready', 'Ready for pickup'],
    ['picked_up', 'On the way'],
    ['delivered', 'Delivered'],
    ['rejected', 'Declined'],
    ['cancelled', 'Cancelled']
  ];
  const timeFormat = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
  const $error = $('#admin-error');
  let timer = null;

  function plural(n, one, many) {
    return n + ' ' + (n === 1 ? one : many);
  }

  function render(data) {
    const active = data.orders.placed + data.orders.preparing + data.orders.ready + data.orders.picked_up;
    $('#d-orders').text(data.orders_total);
    $('#d-orders-note').text(active + ' active · ' + data.orders.delivered + ' delivered');
    $('#d-sales').text(Gursha.euros(data.sales_cents));
    $('#d-problems').text(data.open_problems);
    $('#d-commission').text(Gursha.euros(data.commission_cents));
    const apps = data.applications.merchant + data.applications.rider;
    $('#d-apps').text(apps);
    $('#d-apps-note').text(plural(data.applications.merchant, 'restaurant', 'restaurants') + ' · ' + plural(data.applications.rider, 'rider', 'riders'));

    const late = data.late_orders;
    $('#late-badge').text(late.length === 0 ? 'All clear' : plural(late.length, 'order', 'orders'))
      .toggleClass('is-live', late.length === 0).toggleClass('is-paused', late.length > 0);
    $('#late-hint').text(late.length === 0
      ? 'Every new order was accepted within ' + data.late_after + ' minutes.'
      : 'Placed orders the restaurant has not accepted yet. Call the restaurant, or cancel and refund from Orders.');
    const $late = $('#late-list').empty();
    late.forEach(function (order) {
      const $row = Gursha.fromTemplate('late-template');
      $row.find('.late-link').attr('href', 'admin-order.html?ref=' + encodeURIComponent(order.ref));
      $row.find('.day-name').text(order.ref + ' · ' + order.restaurant);
      $row.find('.day-count').text('waiting');
      $row.find('.day-amount').text(order.minutes + ' min');
      $late.append($row);
    });

    const $status = $('#status-list').empty();
    STATUS_LABELS.forEach(function (pair) {
      const n = data.orders[pair[0]];
      $('<li class="day-row"></li>').toggleClass('is-empty', n === 0)
        .append($('<span class="day-name"></span>').text(pair[1]))
        .append('<span class="day-count"></span>')
        .append($('<span class="day-amount"></span>').text(n))
        .appendTo($status);
    });

    $('#dash-updated').text('Updated at ' + timeFormat.format(new Date()) + '. Refreshes by itself.');
  }

  function load() {
    return $.getJSON('/api/admin/dashboard')
      .done(function (data) {
        $error.prop('hidden', true);
        render(data);
      })
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        $('#dash-updated').text('');
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  function schedule() {
    clearTimeout(timer);
    if (!document.hidden) {
      timer = setTimeout(function () { load().always(schedule); }, REFRESH_MS);
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      clearTimeout(timer);
    } else {
      load().always(schedule);
    }
  });

  load().always(schedule);
});