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
  const PAYER_HINT = {
    merchant: 'Missing or wrong items are the restaurant\'s mistake, so the refund comes out of its balance (BR-84).',
    platform: 'Damage or loss after pickup is carried by Gursha; the restaurant and the rider keep their earnings (BR-83).'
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
    $('#o-payment').text({ refunded: 'Refunded', partly_refunded: 'Partly refunded' }[data.payment_status] || 'Paid');
    $('#o-commission').text(Gursha.euros(data.commission_cents));

    const $history = $('#o-history').empty();
    data.history.forEach(function (step) {
      const who = ROLE_TEXT[step.role] + (step.name ? ' · ' + step.name : '');
      $history.append(row(STATUS_TEXT[step.status] + (step.note ? ' · ' + step.note : ''), who, timeFormat.format(new Date(step.at))));
    });

    const $activity = $('#o-activity').empty();
    data.activity.forEach(function (entry) {
      const details = entry.details ? Object.keys(entry.details).map(function (key) {
        return key + ': ' + entry.details[key];
      }).join(', ') : '';
      $activity.append(row(entry.action.replace(/_/g, ' ') + (details ? ' · ' + details : ''),
        (ROLE_TEXT[entry.role] || entry.role || '') + (entry.name ? ' · ' + entry.name : ''), timeFormat.format(new Date(entry.at))));
    });
    if (data.activity.length === 0) {
      $activity.append(row('Nothing logged yet', '', ''));
    }

    renderProblem(data);

    const $ledger = $('#o-ledger').empty();
    data.ledger.forEach(function (entry) {
      $ledger.append(row(KIND_TEXT[entry.kind] || entry.kind, entry.account, Gursha.euros(entry.cents)));
    });
  }

  // BR-82 to BR-85: the report beside the timeline and log, and the decision form while it is open.
  function renderProblem(data) {
    const report = data.report;
    $('#problem').prop('hidden', report === null);
    if (report === null) {
      return;
    }
    const states = { open: ['Open', 'is-paused'], refunded: ['Refunded', 'is-live'], declined: ['Declined', 'is-off'] };
    $('#pr-status').text(states[report.status][0]).removeClass('is-paused is-live is-off').addClass(states[report.status][1]);
    $('#pr-kind').text(report.kind_text + ' · reported ' + timeFormat.format(new Date(report.created_at)));
    $('#pr-description').text('“' + report.description + '”');
    const affected = data.lines.filter(function (line) { return report.affected_items.indexOf(line.id) !== -1; });
    const $photos = $('#pr-photos').empty();
    report.photos.forEach(function (url, i) {
      $('<a target="_blank" rel="noopener"></a>').attr('href', url)
        .append($('<img class="photo-thumb">').attr({ src: url, alt: 'Customer photo ' + (i + 1) + ', opens full size' }))
        .appendTo($photos);
    });
    $('#pr-items').text(affected.length ? 'Items: ' + affected.map(function (line) { return line.quantity + ' × ' + line.name; }).join(', ') : 'The whole order.');

    const open = report.status === 'open';
    $('#decide-form').prop('hidden', !open);
    $('#pr-decision').prop('hidden', open);
    if (!open) {
      $('#pr-decision').text(report.status === 'refunded'
        ? 'Refunded ' + Gursha.euros(report.refund_cents) + ', paid by ' + (report.paid_by === 'merchant' ? 'the restaurant' : 'Gursha') + (report.decision_note ? ' · ' + report.decision_note : '')
        : 'Declined · ' + report.decision_note);
      return;
    }
    $('#pr-full-label').text('Full refund · ' + Gursha.euros(data.refundable_cents));
    const $lines = $('#pr-lines').empty();
    data.lines.forEach(function (line) {
      $('<label class="reason"></label>')
        .append($('<input type="checkbox" name="lines">').val(String(line.id)).prop('checked', report.affected_items.indexOf(line.id) !== -1))
        .append(document.createTextNode(' ' + line.quantity + ' × ' + line.name + ' · ' + Gursha.euros(line.line_cents)))
        .appendTo($lines);
    });
    $('#pr-fee-label').text('Delivery fee · ' + Gursha.euros(data.fee_cents));
    $('#pr-payer').val(data.report_payer);
    $('#pr-payer-hint').text(PAYER_HINT[data.report_payer]);
  }

  $('#decide-form').on('change', 'input[name=decision]', function () {
    const value = $('#decide-form input[name=decision]:checked').val();
    $('#pr-partial').prop('hidden', value !== 'partial');
    $('#pr-payer-field').prop('hidden', value === 'decline');
    $('#pr-note-label').text(value === 'decline' ? 'Reason the customer will see' : 'Note for the customer (optional)');
    $('#decide-btn').text(value === 'decline' ? 'Decline report' : 'Refund');
  });
  $('#pr-payer').on('change', function () {
    $('#pr-payer-hint').text(PAYER_HINT[this.value]);
  });

  $('#decide-form').on('submit', function (event) {
    event.preventDefault();
    const $err = $('#decide-error').prop('hidden', true);
    const value = $('#decide-form input[name=decision]:checked').val();
    if (!value) {
      $err.text('Choose a decision.').prop('hidden', false);
      return;
    }
    const data = { note: $('#pr-note').val().trim() };
    if (value === 'decline') {
      if (data.note.length < 5) {
        $err.text('Give the customer a reason for declining.').prop('hidden', false);
        return;
      }
      data.decision = 'decline';
    } else {
      data.decision = 'refund';
      data.mode = value;
      data.paid_by = $('#pr-payer').val();
      if (value === 'partial') {
        data.items = $('#pr-lines input:checked').map(function () { return this.value; }).get().join(',');
        data.include_fee = $('#pr-fee').prop('checked') ? '1' : '0';
        if (!data.items && data.include_fee === '0') {
          $err.text('Choose the items and/or the delivery fee to refund.').prop('hidden', false);
          return;
        }
      }
    }
    $('#decide-btn').prop('disabled', true);
    Gursha.post('/api/admin/orders/' + encodeURIComponent(ref) + '/problem', data)
      .done(function (result) {
        $error.prop('hidden', true);
        $ok.text(data.decision === 'refund' ? 'Refunded ' + Gursha.euros(result.refund_cents) + ' to the customer.' : 'Report declined.').prop('hidden', false);
        load();
      })
      .fail(function (xhr) {
        $err.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      })
      .always(function () {
        $('#decide-btn').prop('disabled', false);
      });
  });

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