'use strict';

// Admin: one order with its timeline and money, and the support actions (BR-42 to BR-44).
$(function () {
  const STATUS_TEXT = {
    placed: 'Waiting for the restaurant',
    preparing: 'Preparing',
    ready: 'Ready for pickup',
    picked_up: 'On the way',
    delivered: 'Delivered',
    rejected: 'Declined',
    cancelled: 'Cancelled'
  };
  const NEXT_BUTTON = {
    preparing: 'Accept for the restaurant',
    ready: 'Mark as ready',
    picked_up: 'Mark as picked up',
    delivered: 'Mark as delivered'
  };
  const NEXT_CONFIRM = {
    preparing: 'The order moves to Preparing, as if the restaurant had accepted it.',
    ready: 'The order moves to Ready, and riders can pick it up.',
    picked_up: 'The order moves to On the way, as if the rider had picked it up.',
    delivered: 'The order is completed and the money is split: the restaurant gets its share and the rider the delivery fee.'
  };
  const KIND_TEXT = {
    payment_held: 'Payment held',
    merchant_share: 'Restaurant share',
    rider_fee: 'Delivery fee',
    refund: 'Refund',
    payout: 'Payout'
  };
  const ROLE_TEXT = { customer: 'customer', merchant: 'restaurant', rider: 'rider', admin: 'support', system: 'system' };
  const timeFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const ref = (new URLSearchParams(window.location.search).get('ref') || '').toUpperCase();
  const $error = $('#admin-error');
  const $ok = $('#admin-ok');
  const confirmDialog = document.getElementById('confirm-dialog');
  const cancelDialog = document.getElementById('cancel-dialog');
  let order = null;
  let pending = null;   // { action, data } waiting for confirmation

  if (document.referrer.indexOf('admin-orders.html') !== -1) {
    $('#back-link').attr('href', document.referrer);
  }

  function showError(message) {
    $ok.prop('hidden', true);
    $error.text(message).prop('hidden', false);
  }

  function row(name, middle, amount, extraClass) {
    return $('<li class="day-row"></li>').addClass(extraClass || '')
      .append($('<span class="day-name"></span>').text(name))
      .append($('<span class="day-count"></span>').text(middle))
      .append($('<span class="day-amount"></span>').text(amount));
  }

  function render(data) {
    order = data;
    document.title = 'Order ' + data.ref + ' · Gursha admin';
    $('#o-title').text('Order ' + data.ref);
    const ended = ['delivered', 'rejected', 'cancelled'].indexOf(data.status) !== -1;
    $('#o-status').text(STATUS_TEXT[data.status]).removeClass('is-live is-paused is-off')
      .addClass(data.status === 'delivered' ? 'is-live' : (ended ? 'is-off' : 'is-paused'));
    let placed = 'Placed ' + timeFormat.format(new Date(data.created_at));
    if (data.reject_reason || data.cancel_reason) {
      placed += ' · ' + (data.reject_reason || data.cancel_reason);
    }
    $('#o-placed').text(placed);

    const actions = data.actions;
    $('#o-advance').prop('hidden', !actions.next).text(actions.next ? NEXT_BUTTON[actions.next] : '');
    $('#o-release').prop('hidden', !actions.can_release);
    $('#o-cancel').prop('hidden', !actions.can_cancel);
    $('#o-actions').prop('hidden', !actions.next && !actions.can_release && !actions.can_cancel);
    $('#o-actions-hint').text(actions.needs_rider
      ? 'Ready, but no rider has claimed it yet. It is on every online rider\'s list.'
      : 'Use these only when the restaurant or rider cannot. Every action is recorded in the activity log.');

    $('#o-customer').text(data.customer.name);
    $('#o-customer-email').text(data.customer.email);
    $('#o-customer-phone').text(data.customer.phone || '—');
    $('#o-restaurant').text(data.restaurant.name);
    $('#o-restaurant-phone').text(data.restaurant.phone || '—');
    $('#o-rider').text(data.rider || 'None yet');
    $('#o-address').text(data.address_line);
    $('#o-notes').text(data.rider_notes || '—');

    const $lines = $('#o-lines').empty();
    data.lines.forEach(function (line) {
      $lines.append(row(line.quantity + ' × ' + line.name, '', Gursha.euros(line.line_cents)));
    });
    $('#o-subtotal').text(Gursha.euros(data.subtotal_cents));
    $('#o-fee').text(Gursha.euros(data.fee_cents));
    $('#o-total').text(Gursha.euros(data.total_cents));
    $('#o-payment').text(data.payment_status === 'refunded' ? 'Refunded' : 'Paid');
    $('#o-commission').text(Gursha.euros(data.commission_cents));

    const $history = $('#o-history').empty();
    data.history.forEach(function (step) {
      const who = ROLE_TEXT[step.role] + (step.name ? ' · ' + step.name : '');
      $history.append(row(STATUS_TEXT[step.status] + (step.note ? ' · ' + step.note : ''), who, timeFormat.format(new Date(step.at))));
    });

    const $ledger = $('#o-ledger').empty();
    data.ledger.forEach(function (entry) {
      $ledger.append(row(KIND_TEXT[entry.kind] || entry.kind, entry.account, Gursha.euros(entry.cents)));
    });
  }

  function load() {
    return $.getJSON('/api/admin/orders/' + encodeURIComponent(ref))
      .done(render)
      .fail(function (xhr) {
        if (xhr.status === 401) {
          window.location.href = 'login.html';
          return;
        }
        showError(Gursha.errorMessage(xhr));
      });
  }

  function act(action, data, message) {
    $error.prop('hidden', true);
    $('#o-actions button').prop('disabled', true);
    return Gursha.post('/api/admin/orders/' + encodeURIComponent(ref) + '/' + action, data)
      .done(function () {
        $ok.text(message).prop('hidden', false);
      })
      .fail(function (xhr) {
        showError(Gursha.errorMessage(xhr));
      })
      .always(function () {
        $('#o-actions button').prop('disabled', false);
        load();
      });
  }

  function askConfirm(title, text, button, action, data, message) {
    pending = { action: action, data: data, message: message };
    $('#confirm-title').text(title);
    $('#confirm-text').text(text);
    $('#confirm-ok').text(button);
    confirmDialog.showModal();
  }

  $('#o-advance').on('click', function () {
    const next = order.actions.next;
    askConfirm(NEXT_BUTTON[next] + '?', NEXT_CONFIRM[next], NEXT_BUTTON[next], 'advance', { from: order.status },
      'Done. The order is now ' + STATUS_TEXT[next].toLowerCase() + '.');
  });

  $('#o-release').on('click', function () {
    askConfirm('Release ' + order.rider + '?', 'The order goes back on the list for every online rider.', 'Release the rider', 'release', {},
      'The rider was released. Another rider can claim the order now.');
  });

  $('#confirm-cancel').on('click', function () {
    confirmDialog.close();
  });
  $('#confirm-form').on('submit', function (event) {
    event.preventDefault();
    confirmDialog.close();
    act(pending.action, pending.data, pending.message);
  });

  $('#o-cancel').on('click', function () {
    $('#cancel-reason').val('');
    $('#cancel-error').prop('hidden', true);
    cancelDialog.showModal();
    $('#cancel-reason').trigger('focus');
  });
  $('#cancel-back').on('click', function () {
    cancelDialog.close();
  });
  $('#cancel-form').on('submit', function (event) {
    event.preventDefault();
    if (!this.checkValidity()) {
      this.reportValidity();
      return;
    }
    Gursha.post('/api/admin/orders/' + encodeURIComponent(ref) + '/cancel', { reason: $('#cancel-reason').val() })
      .done(function () {
        cancelDialog.close();
        $error.prop('hidden', true);
        $ok.text('Cancelled. The customer was refunded ' + Gursha.euros(order.total_cents) + '.').prop('hidden', false);
        load();
      })
      .fail(function (xhr) {
        $('#cancel-error').text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  });

  if (!/^[A-Z0-9]{5}$/.test(ref)) {
    showError('This link has no valid order reference.');
    return;
  }
  load();
});