'use strict';

// Order tracking (BR-46, BR-47): plain-words status, checked every 10 seconds while the order is active.
$(function () {
  const POLL_MS = 10000;
  const ACTIVE = ['placed', 'preparing', 'ready', 'picked_up'];
  const STEPS = [
    ['placed', 'Order placed'],
    ['preparing', 'Being prepared'],
    ['ready', 'Ready for pickup'],
    ['picked_up', 'On the way'],
    ['delivered', 'Delivered']
  ];
  const ref = new URLSearchParams(window.location.search).get('ref');
  const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
  const cancelDialog = document.getElementById('cancel-dialog');
  let timer = null;
  let current = null;

  function showError(message) {
    $('#order-loading').prop('hidden', true);
    $('#order-error').text(message).prop('hidden', false);
  }

  if (!/^[A-Z0-9]{5}$/.test(ref || '')) {
    showError('Order not found.');
    return;
  }

  function sentence(order) {
    switch (order.status) {
      case 'placed': return 'Waiting for ' + order.restaurant.name + ' to accept your order.';
      case 'preparing': return order.restaurant.name + ' is preparing your order.';
      case 'ready': return 'Your order is ready and waiting for a rider.';
      case 'picked_up': return (order.rider || 'Your rider') + ' is on the way with your order.';
      case 'delivered': return 'Delivered. Enjoy your meal!';
      default: return '';
    }
  }

  function timeEl(iso) {
    return $('<time>').attr('datetime', iso).text(clock.format(new Date(iso)));
  }

  function render(order) {
    current = order;
    const active = ACTIVE.indexOf(order.status) !== -1;
    const ended = order.status === 'rejected' || order.status === 'cancelled';

    $('#order-title').text('Order ' + order.ref);
    document.title = 'Order ' + order.ref + ' · Gursha';

    if (active) {
      const arrival = new Date(new Date(order.created_at).getTime() + order.eta_minutes * 60000);
      $('#eta-label').text('Arriving around');
      $('#eta').empty().append(timeEl(arrival.toISOString()));
    } else if (order.status === 'delivered' && order.steps.delivered) {
      $('#eta-label').text('Delivered at');
      $('#eta').empty().append(timeEl(order.steps.delivered));
    }
    $('#eta-label, #eta').prop('hidden', ended);
    $('#status-line').text(sentence(order)).prop('hidden', ended);

    $('#order-ended').prop('hidden', !ended);
    if (ended) {
      $('#ended-label').text(order.status === 'rejected' ? 'Declined by the restaurant' : 'Cancelled');
      $('#ended-text').text((order.reject_reason || order.cancel_reason || '') + '. Your payment of '
        + Gursha.euros(order.total_cents) + ' was refunded in full.');
    }

    const $timeline = $('#timeline').empty().prop('hidden', ended);
    const reached = STEPS.findIndex(function (step) { return step[0] === order.status; });
    STEPS.forEach(function (step, index) {
      const $li = $('<li>').append($('<span>').text(step[1]));
      if (index < reached || (index === reached && order.status === 'delivered')) {
        $li.addClass('is-done');
      } else if (index === reached) {
        $li.addClass('is-current').attr('aria-current', 'step');
      } else {
        $li.addClass('is-upcoming');
      }
      if (order.steps[step[0]]) {
        $li.append(timeEl(order.steps[step[0]]));
      }
      $timeline.append($li);
    });

    $('#summary-restaurant').text(order.restaurant.name);
    $('#summary-total').text(Gursha.euros(order.total_cents));
    $('#summary-lines').text(order.lines.map(function (l) { return l.quantity + ' × ' + l.name; }).join(', '));
    $('#summary-address').text('To ' + order.address_line + ' · ' + Gursha.km(order.distance_m));
    $('#cancel-btn').prop('hidden', !order.can_cancel);

    $('#order-loading').prop('hidden', true);
    $('#order-view').prop('hidden', false);

    clearTimeout(timer);
    timer = active && !document.hidden ? setTimeout(load, POLL_MS) : null;
  }

  function load() {
    return $.getJSON('/api/orders/' + ref)
      .done(render)
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        showError(Gursha.errorMessage(xhr));
      });
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && current && ACTIVE.indexOf(current.status) !== -1) {
      load();
    }
  });

  $('#cancel-btn').on('click', function () {
    $('#cancel-form .form-error').prop('hidden', true);
    cancelDialog.showModal();
  });

  $('#cancel-dialog .js-cancel').on('click', function () {
    cancelDialog.close();
  });

  $('#cancel-form').on('submit', function (event) {
    event.preventDefault();
    const $error = $(this).find('.form-error');
    Gursha.post('/api/orders/' + ref + '/cancel', {})
      .done(function () {
        cancelDialog.close();
        load();
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        load();
      });
  });

  load();
  Gursha.cart.refresh();
});