'use strict';

// Orders board (BR-39 to BR-41): new, preparing and ready orders, refreshed every 15 seconds.
$(function () {
  const POLL_MS = 15000;
  const LATE_MINUTES = 10;
  const baseTitle = document.title;
  const rejectDialog = document.getElementById('reject-order-dialog');
  const $error = $('#orders-error');
  let rejecting = null;
  let timer = null;

  function age(minutes) {
    return minutes < 1 ? 'Just now' : minutes + ' min ago';
  }

  function actionsFor(order) {
    if (order.status === 'placed') {
      return [
        $('<button class="btn btn-secondary js-reject" type="button">Reject</button>'),
        $('<button class="btn btn-primary js-accept" type="button">Accept</button>')
      ];
    }
    if (order.status === 'preparing') {
      return [$('<button class="btn btn-primary js-ready" type="button">Mark ready</button>')];
    }
    return [$('<p class="order-waiting"></p>').text(order.rider ? 'Waiting for pickup' : 'Waiting for a rider')];
  }

  function render(orders) {
    const counts = { placed: 0, preparing: 0, ready: 0 };
    $('.order-list').empty();
    orders.forEach(function (order) {
      counts[order.status] += 1;
      const $card = Gursha.fromTemplate('order-card-template');
      $card.attr('data-ref', order.ref)
        .toggleClass('is-late', order.status === 'placed' && order.minutes_ago >= LATE_MINUTES);
      $card.find('.order-ref').text(order.ref);
      $card.find('.order-age').text(age(order.minutes_ago));
      $card.find('.order-customer').text('For ' + order.first_name + (order.rider ? ' · Rider: ' + order.rider : ''));
      const $lines = $card.find('.order-lines');
      order.lines.forEach(function (line) {
        $('<li>').text(line.quantity + ' × ' + line.name).appendTo($lines);
      });
      $card.find('.order-total').text(Gursha.euros(order.subtotal_cents));
      $card.find('.order-actions').append(actionsFor(order));
      $('.order-list[data-status="' + order.status + '"]').append($card);
    });
    Object.keys(counts).forEach(function (status) {
      $('[data-count="' + status + '"]').text(counts[status]);
      $('[data-empty="' + status + '"]').prop('hidden', counts[status] > 0);
    });
    $(document).trigger('gursha:new-orders', [counts.placed]);
    document.title = counts.placed > 0 ? '(' + counts.placed + ') New orders · ' + baseTitle : baseTitle;
  }

  function load() {
    return $.getJSON('/api/merchant/orders')
      .done(function (data) {
        $error.prop('hidden', true);
        render(data.orders);
      })
      .fail(function (xhr) {
        if (xhr.status !== 401 && xhr.status !== 403) {
          $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
        }
      });
  }

  function act(ref, action, data) {
    return Gursha.post('/api/merchant/orders/' + ref + '/' + action, data || {})
      .always(load)
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  }

  function refOf(button) {
    return $(button).closest('.order-card').attr('data-ref');
  }

  $('.order-board').on('click', '.js-accept', function () {
    $(this).prop('disabled', true);
    act(refOf(this), 'accept');
  });

  $('.order-board').on('click', '.js-ready', function () {
    $(this).prop('disabled', true);
    act(refOf(this), 'ready');
  });

  $('.order-board').on('click', '.js-reject', function () {
    rejecting = refOf(this);
    $('#reject-order-title').text('Reject order ' + rejecting);
    $('#reject-order-form')[0].reset();
    $('#reject-order-form .form-error').prop('hidden', true);
    rejectDialog.showModal();
  });

  $('#reject-order-dialog .js-cancel').on('click', function () {
    rejectDialog.close();
  });

  $('#reject-order-form').on('submit', function (event) {
    event.preventDefault();
    const reason = $(this).find('input[name="reason"]:checked').val();
    if (!reason) {
      $(this).find('.form-error').text('Choose a reason.').prop('hidden', false);
      return;
    }
    rejectDialog.close();
    act(rejecting, 'reject', { reason: reason });
  });

  // Poll only while the tab is visible; refresh as soon as it comes back.
  function start() {
    if (timer === null) {
      timer = setInterval(load, POLL_MS);
    }
  }
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stop();
    } else {
      load();
      start();
    }
  });

  load();
  start();
});