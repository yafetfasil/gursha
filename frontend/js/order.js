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
  const reportDialog = document.getElementById('report-dialog');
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
    $('#report-btn').prop('hidden', !order.can_report);
    // Arriving from "Report a problem" in the order list opens the form straight away, once.
    if (order.can_report && window.location.hash === '#report' && !reportDialog.open) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
      $('#report-btn').trigger('click');
    }
    renderReport(order.report);

    $('#order-loading').prop('hidden', true);
    $('#order-view').prop('hidden', false);

    clearTimeout(timer);
    timer = active && !document.hidden ? setTimeout(load, POLL_MS) : null;
  }

  // BR-81/82: the customer sees their report and the decision, never who carried the cost.
  function renderReport(report) {
    $('#report-box').prop('hidden', report === null);
    if (report === null) {
      return;
    }
    if (report.status === 'open') {
      $('#report-label').text('Problem reported: ' + report.kind_text);
      $('#report-text').text('Support is looking at it. Check back here for the answer.');
    } else if (report.status === 'refunded') {
      $('#report-label').text('Problem solved: ' + report.kind_text);
      $('#report-text').text(Gursha.euros(report.refund_cents) + ' was refunded to your card.' + (report.decision_note ? ' ' + report.decision_note : ''));
    } else {
      $('#report-label').text('Report declined: ' + report.kind_text);
      $('#report-text').text(report.decision_note || '');
    }
    const $photos = $('#report-photos-view').empty();
    report.photos.forEach(function (url, i) {
      $('<img class="photo-thumb">').attr({ src: url, alt: 'Your photo ' + (i + 1) }).appendTo($photos);
    });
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

  $('#report-btn').on('click', function () {
    const $kinds = $('#report-kinds');
    $kinds.find('label').remove();
    $.each(current.problem_kinds, function (value, text) {
      $('<label class="reason"></label>')
        .append($('<input type="radio" name="kind" required>').val(value))
        .append(document.createTextNode(' ' + text))
        .appendTo($kinds);
    });
    const $items = $('#report-items').empty();
    current.lines.forEach(function (line) {
      $('<label class="reason"></label>')
        .append($('<input type="checkbox" name="items">').val(String(line.id)))
        .append(document.createTextNode(' ' + line.quantity + ' × ' + line.name))
        .appendTo($items);
    });
    $('#report-items-box').prop('hidden', true);
    $('#report-description').val('');
    $('#report-photos').val('');
    $('#report-previews').empty();
    $('#report-form .form-error').prop('hidden', true);
    reportDialog.showModal();
  });

  // "Never arrived" concerns the whole order, so no items are asked for.
  $('#report-kinds').on('change', 'input', function () {
    $('#report-items-box').prop('hidden', this.value === 'not_arrived');
  });

  $('#report-photos').on('change', function () {
    const $previews = $('#report-previews').empty();
    const problem = Gursha.photoProblem(this.files, 3);
    $('#report-form .form-error').text(problem).prop('hidden', !problem);
    if (problem) {
      return;
    }
    Array.prototype.forEach.call(this.files, function (file, i) {
      Gursha.previewPhoto(file, $previews, 'Photo ' + (i + 1) + ' to send');
    });
  });

  $('#report-dialog .js-cancel').on('click', function () {
    reportDialog.close();
  });

  $('#report-form').on('submit', function (event) {
    event.preventDefault();
    const $error = $(this).find('.form-error');
    const kind = $('#report-kinds input:checked').val();
    const items = $('#report-items input:checked').map(function () { return this.value; }).get();
    const description = $('#report-description').val().trim();
    let problem = '';
    const photos = $('#report-photos')[0].files;
    if (!kind) {
      problem = 'Choose what went wrong.';
    } else if (kind !== 'not_arrived' && items.length === 0) {
      problem = 'Choose the items that had a problem.';
    } else if (description.length < 10) {
      problem = 'Tell us what happened in at least 10 characters.';
    } else {
      problem = Gursha.photoProblem(photos, 3);
    }
    if (problem) {
      $error.text(problem).prop('hidden', false);
      return;
    }
    const form = new FormData();
    form.append('kind', kind);
    form.append('items', items.join(','));
    form.append('description', description);
    Array.prototype.forEach.call(photos, function (file) {
      form.append('photos[]', file);
    });
    const $send = $(this).find('button[type=submit]').prop('disabled', true).text(photos.length ? 'Sending photos…' : 'Sending…');
    Gursha.upload('/api/orders/' + ref + '/report', form)
      .always(function () {
        $send.prop('disabled', false).text('Send report');
      })
      .done(function () {
        reportDialog.close();
        load();
      })
      .fail(function (xhr) {
        $error.text(Gursha.errorMessage(xhr)).prop('hidden', false);
      });
  });

  load();
  Gursha.cart.refresh();
});